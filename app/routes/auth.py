from fastapi import APIRouter, HTTPException, Depends, Response, Request, status
from pydantic import BaseModel, Field
from typing import Dict, Any
from app.models import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    UserResponse,
    UserProfileResponse
)
from app import database
from app.config import settings
from app.rate_limit import auth_rate_limiter
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user
)

router = APIRouter(prefix="/api/auth", tags=["User Authentication & Sessions"])


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6)


def _serialize_user(user: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": user["id"],
        "email": user["email"],
        "username": user["username"],
        "full_name": user.get("full_name", ""),
        "created_at": user["created_at"],
        "is_active": bool(user.get("is_active", 1)),
        "plan": user.get("plan") or "free",
        "subscription_status": user.get("subscription_status") or "inactive",
        "billing_cycle": user.get("billing_cycle") or "monthly",
        "plan_expires_at": user.get("plan_expires_at"),
    }


def _extract_client_meta(request: Request) -> tuple[str, str]:
    ua = request.headers.get("User-Agent", "Web Browser").strip()
    forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
    ip = forwarded or (request.client.host if request.client else "")
    return ua[:120] or "Web Browser", ip[:64]


def _set_session_cookie(response: Response, token: str, expires_at) -> None:
    response.set_cookie(
        key="microstash_session",
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        expires=int(expires_at.timestamp())
    )


@router.post("/register", response_model=TokenResponse, dependencies=[Depends(auth_rate_limiter)])
def register_user(payload: UserRegisterRequest, request: Request, response: Response):
    """
    Registers a new user account, creates a secure session, and returns an access token.
    """
    email = payload.email.strip().lower()
    username = payload.username.strip().lower()

    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="A valid email address is required.")
    if len(username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters.")
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    try:
        user = database.create_user(
            email=email,
            username=username,
            password=payload.password,
            full_name=payload.full_name or ""
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    database.cleanup_expired_sessions()
    device_label, ip_address = _extract_client_meta(request)
    token, expires_at = create_access_token(user["id"], user["username"], user["email"])
    database.create_user_session(user["id"], token, expires_at, device_label=device_label, ip_address=ip_address)

    _set_session_cookie(response, token, expires_at)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_at=expires_at.isoformat(),
        user=UserResponse(**user)
    )

@router.post("/login", response_model=TokenResponse, dependencies=[Depends(auth_rate_limiter)])
def login_user(payload: UserLoginRequest, request: Request, response: Response):
    """
    Authenticates user with username or email, issues a JWT token, and registers an active session.
    """
    login_id = (payload.login or payload.username_or_email or "").strip().lower()
    if not login_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username or email is required."
        )
    user = database.get_user_by_email_or_username(login_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password."
        )

    if not verify_password(payload.password, user["password_hash"], user["salt"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password."
        )

    database.cleanup_expired_sessions()
    device_label, ip_address = _extract_client_meta(request)
    token, expires_at = create_access_token(user["id"], user["username"], user["email"])
    database.create_user_session(user["id"], token, expires_at, device_label=device_label, ip_address=ip_address)

    _set_session_cookie(response, token, expires_at)

    clean_user = _serialize_user(user)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_at=expires_at.isoformat(),
        user=UserResponse(**clean_user)
    )

@router.get("/me", response_model=UserProfileResponse)
def get_current_user_profile(user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns current authenticated user profile, active streak, and progress metrics.
    """
    clean_user = _serialize_user(user)
    progress = database.get_user_progress()
    return UserProfileResponse(
        user=UserResponse(**clean_user),
        progress=progress
    )

@router.post("/logout")
def logout_user(response: Response, user: Dict[str, Any] = Depends(get_current_user)):
    """
    Terminates current session token in database and clears session cookies.
    """
    token = user.get("token")
    if token:
        database.delete_user_session(token)

    response.delete_cookie(key="microstash_session")
    return {"status": "ok", "message": "Successfully logged out."}

@router.post("/refresh", response_model=TokenResponse)
def refresh_session_token(request: Request, response: Response, user: Dict[str, Any] = Depends(get_current_user)):
    """
    Refreshes session token with a renewed 30-day expiration window.
    """
    old_token = user.get("token")
    if old_token:
        database.delete_user_session(old_token)

    device_label, ip_address = _extract_client_meta(request)
    token, expires_at = create_access_token(user["id"], user["username"], user["email"])
    database.create_user_session(user["id"], token, expires_at, device_label=device_label, ip_address=ip_address)

    _set_session_cookie(response, token, expires_at)

    clean_user = _serialize_user(user)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_at=expires_at.isoformat(),
        user=UserResponse(**clean_user)
    )


@router.get("/sessions")
def get_active_sessions(user: Dict[str, Any] = Depends(get_current_user)):
    """Lists all active non-expired sessions for the authenticated user."""
    sessions = database.list_user_sessions(user["id"], current_token=user.get("token"))
    return {"status": "ok", "sessions": sessions}


@router.delete("/sessions/{session_id}")
def revoke_session(session_id: str, user: Dict[str, Any] = Depends(get_current_user)):
    """Revokes a specific session belonging to the authenticated user."""
    revoked = database.revoke_session_by_id(user["id"], session_id)
    if not revoked:
        raise HTTPException(status_code=404, detail="Active session not found.")
    return {"status": "ok", "message": "Session revoked."}


@router.post("/logout-all")
def logout_all_devices(response: Response, user: Dict[str, Any] = Depends(get_current_user)):
    """Terminates all active sessions across all devices for the authenticated user."""
    database.delete_all_user_sessions(user["id"])
    response.delete_cookie(key="microstash_session")
    return {"status": "ok", "message": "Signed out from all devices."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Updates password after verifying current credentials and rotates all active sessions."""
    db_user = database.get_user_by_id(user["id"])
    if not db_user or not verify_password(payload.current_password, db_user["password_hash"], db_user["salt"]):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")

    new_hash, new_salt = hash_password(payload.new_password)
    database.update_user_password(user["id"], new_hash, new_salt)
    database.delete_all_user_sessions(user["id"])

    device_label, ip_address = _extract_client_meta(request)
    token, expires_at = create_access_token(user["id"], user["username"], user["email"])
    database.create_user_session(user["id"], token, expires_at, device_label=device_label, ip_address=ip_address)
    _set_session_cookie(response, token, expires_at)

    return {
        "status": "ok",
        "message": "Password updated and all other sessions signed out.",
        "access_token": token,
        "expires_at": expires_at.isoformat(),
    }


class UserPreferencesRequest(BaseModel):
    user_group: str = Field("free", description="'free' | 'paid' | 'founder'")
    user_sublevel: str = Field("Casual", description="Sublevel within user group")


@router.post("/preferences")
def update_user_preferences(
    payload: UserPreferencesRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Persists the user's onboarding group and sublevel server-side."""
    grp = payload.user_group.strip().lower()
    if grp not in ("free", "paid", "founder"):
        grp = "free"
    saved = database.save_user_preferences(user["id"], user_group=grp, user_sublevel=payload.user_sublevel.strip() or "Casual")
    return {"status": "ok", **saved}
