import hmac
import hashlib
import json
from datetime import datetime, timedelta
from typing import Dict, Any, Optional
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status

from app import database
from app.auth import get_current_user, get_optional_user, get_subject_id
from app.config import settings
from app.models import CheckoutRequest, EntitlementsResponse, PlanQuotaItem

router = APIRouter(prefix="/api/billing", tags=["Billing & Freemium Subscriptions"])


@router.get("/plans")
def get_billing_plans():
    """Returns Microstash Free vs Pro tier pricing and feature matrix."""
    return {
        "status": "ok",
        "billing_provider": settings.BILLING_PROVIDER,
        "trial_days": 7,
        "plans": [
            {
                "id": "free",
                "name": "Thinker",
                "monthly_price_usd": 0,
                "yearly_price_usd": 0,
                "features": [
                    "Unlimited curated feed & 3-tab cards",
                    "Unlimited cached Global Book Library",
                    "3 AI Book/Concept scans per month",
                    "3 Socratic Stress-Tests per day",
                    "3 Neural Audio narrations per day",
                    "Up to 3 custom Stashes",
                ],
            },
            {
                "id": "pro",
                "name": "Gym Pro",
                "monthly_price_usd": 9,
                "yearly_price_usd": 79,
                "yearly_savings_pct": 27,
                "features": [
                    "Unlimited AI Book & Concept scans (+ Avid mode)",
                    "Unlimited Socratic Stress-Test dilemmas",
                    "Unlimited Neural Audio narrations",
                    "Unlimited custom Stashes & sharing",
                    "Full Markdown / Obsidian Vault export",
                    "Pro badge & priority AI synthesis",
                ],
            },
        ],
    }


@router.get("/entitlements", response_model=EntitlementsResponse)
def get_entitlements(
    request: Request,
    user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Returns active plan, subscription status, and remaining quotas for the user or guest."""
    subject_id = get_subject_id(request, user)
    ent = database.get_user_entitlements(user, subject_id)
    quotas = {k: PlanQuotaItem(**v) for k, v in ent["quotas"].items()}
    return EntitlementsResponse(
        plan=ent["plan"],
        is_pro=ent["is_pro"],
        subscription_status=ent["subscription_status"],
        billing_cycle=ent["billing_cycle"],
        plan_expires_at=ent["plan_expires_at"],
        billing_provider=settings.BILLING_PROVIDER,
        quotas=quotas,
    )


@router.post("/checkout")
async def create_checkout_session(
    payload: CheckoutRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Starts a Pro upgrade checkout session.
    - In 'stripe' mode (when STRIPE_SECRET_KEY is configured), creates a Stripe Checkout Session.
    - In 'mock' mode (local/sandbox without Stripe keys), activates a 7-day Pro trial immediately.
    """
    cycle = "yearly" if (payload.billing_cycle or "").lower() == "yearly" else "monthly"

    if settings.BILLING_PROVIDER == "stripe" and settings.STRIPE_SECRET_KEY:
        price_id = settings.STRIPE_PRICE_YEARLY if cycle == "yearly" else settings.STRIPE_PRICE_MONTHLY
        if not price_id:
            raise HTTPException(
                status_code=500,
                detail=f"Stripe price ID for '{cycle}' cycle is not configured.",
            )

        form_data = {
            "mode": "subscription",
            "line_items[0][price]": price_id,
            "line_items[0][quantity]": "1",
            "subscription_data[trial_period_days]": "7",
            "client_reference_id": user["id"],
            "customer_email": user["email"],
            "metadata[user_id]": user["id"],
            "metadata[billing_cycle]": cycle,
            "success_url": f"{settings.APP_BASE_URL}/?checkout=success",
            "cancel_url": f"{settings.APP_BASE_URL}/?checkout=canceled",
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.stripe.com/v1/checkout/sessions",
                data=form_data,
                auth=(settings.STRIPE_SECRET_KEY, ""),
            )
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Stripe checkout error: {resp.text}")
        session_data = resp.json()
        return {
            "status": "ok",
            "mode": "stripe",
            "checkout_url": session_data.get("url"),
            "session_id": session_data.get("id"),
        }

    # Mock / Test-mode checkout (no Stripe keys configured)
    days = 365 if cycle == "yearly" else 30
    expires_at = (datetime.utcnow() + timedelta(days=days)).isoformat()
    updated_user = database.update_user_subscription(
        user_id=user["id"],
        plan="pro",
        subscription_status="trialing",
        billing_cycle=cycle,
        provider_customer_id=f"cus_mock_{user['id']}",
        provider_subscription_id=f"sub_mock_{user['id']}",
        plan_expires_at=expires_at,
    )
    return {
        "status": "ok",
        "mode": "mock",
        "upgraded": True,
        "plan": "pro",
        "billing_cycle": cycle,
        "subscription_status": "trialing",
        "plan_expires_at": expires_at,
        "user": updated_user,
    }


@router.post("/cancel")
def cancel_subscription(user: Dict[str, Any] = Depends(get_current_user)):
    """Downgrades a mock/test subscription back to Free (or directs Stripe users to portal)."""
    if settings.BILLING_PROVIDER == "stripe" and settings.STRIPE_SECRET_KEY:
        raise HTTPException(status_code=400, detail="Use /api/billing/portal to manage Stripe subscriptions.")

    database.update_user_subscription(
        user_id=user["id"],
        plan="free",
        subscription_status="canceled",
        billing_cycle=user.get("billing_cycle") or "monthly",
        plan_expires_at=None,
    )
    return {"status": "ok", "plan": "free", "subscription_status": "canceled"}


@router.post("/portal")
async def create_billing_portal(user: Dict[str, Any] = Depends(get_current_user)):
    """Creates a Stripe Customer Portal session for managing or cancelling a subscription."""
    if settings.BILLING_PROVIDER != "stripe" or not settings.STRIPE_SECRET_KEY:
        return {"status": "ok", "mode": "mock", "portal_url": None}

    db_user = database.get_user_by_id(user["id"])
    customer_id = db_user.get("provider_customer_id") if db_user else None
    if not customer_id:
        raise HTTPException(status_code=400, detail="No active Stripe customer found for this account.")

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            "https://api.stripe.com/v1/billing_portal/sessions",
            data={"customer": customer_id, "return_url": f"{settings.APP_BASE_URL}/"},
            auth=(settings.STRIPE_SECRET_KEY, ""),
        )
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail=f"Stripe portal error: {resp.text}")
    return {"status": "ok", "mode": "stripe", "portal_url": resp.json().get("url")}


def _verify_stripe_signature(payload_bytes: bytes, sig_header: str, secret: str) -> bool:
    if not sig_header or not secret:
        return False
    parts = {}
    for item in sig_header.split(","):
        if "=" in item:
            k, v = item.split("=", 1)
            parts.setdefault(k.strip(), []).append(v.strip())
    timestamps = parts.get("t", [])
    signatures = parts.get("v1", [])
    if not timestamps or not signatures:
        return False
    signed_payload = f"{timestamps[0]}.".encode("utf-8") + payload_bytes
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, sig) for sig in signatures)


@router.post("/webhook")
async def stripe_webhook(request: Request):
    """Cryptographically verified Stripe webhook handler to sync subscription state."""
    raw_body = await request.body()
    if settings.STRIPE_WEBHOOK_SECRET:
        sig_hdr = request.headers.get("Stripe-Signature", "")
        if not _verify_stripe_signature(raw_body, sig_hdr, settings.STRIPE_WEBHOOK_SECRET):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid Stripe webhook signature.")
    elif settings.ENVIRONMENT == "production":
        raise HTTPException(status_code=500, detail="STRIPE_WEBHOOK_SECRET must be configured in production.")

    try:
        event = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook JSON payload.")

    event_type = event.get("type", "")
    obj = (event.get("data") or {}).get("object") or {}

    if event_type == "checkout.session.completed":
        user_id = obj.get("client_reference_id") or (obj.get("metadata") or {}).get("user_id")
        cycle = (obj.get("metadata") or {}).get("billing_cycle", "monthly")
        if user_id:
            database.update_user_subscription(
                user_id=user_id,
                plan="pro",
                subscription_status="active",
                billing_cycle=cycle,
                provider_customer_id=obj.get("customer"),
                provider_subscription_id=obj.get("subscription"),
                plan_expires_at=(datetime.utcnow() + timedelta(days=365 if cycle == "yearly" else 31)).isoformat(),
            )
    elif event_type in ("customer.subscription.updated", "customer.subscription.deleted"):
        customer_id = obj.get("customer")
        sub_status = obj.get("status", "canceled")
        user_row = database.get_user_by_provider_customer_id(customer_id) if customer_id else None
        if user_row:
            is_active = sub_status in ("active", "trialing") and event_type != "customer.subscription.deleted"
            period_end = obj.get("current_period_end")
            exp_iso = datetime.utcfromtimestamp(int(period_end)).isoformat() if period_end else None
            database.update_user_subscription(
                user_id=user_row["id"],
                plan="pro" if is_active else "free",
                subscription_status="canceled" if event_type == "customer.subscription.deleted" else sub_status,
                billing_cycle=user_row.get("billing_cycle") or "monthly",
                provider_customer_id=customer_id,
                provider_subscription_id=obj.get("id"),
                plan_expires_at=exp_iso,
            )

    return {"received": True, "event_type": event_type}
