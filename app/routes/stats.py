from fastapi import APIRouter, Depends
from typing import Optional, Dict, Any
from app.models import UserProgress
from app.auth import get_optional_user
from app import database

router = APIRouter(prefix="/api/stats", tags=["Stats"])

@router.get("", response_model=UserProgress)
def get_user_stats(user: Optional[Dict[str, Any]] = Depends(get_optional_user)):
    uid = user["id"] if user else None
    return database.get_user_progress(user_id=uid)
