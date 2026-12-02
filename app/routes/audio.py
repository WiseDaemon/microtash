from fastapi import APIRouter, HTTPException, Depends, Request
from fastapi.responses import FileResponse
from typing import Optional, Dict, Any
from app import database
from app.auth import get_optional_user, enforce_quota
from app.tts_service import generate_audio_for_idea, get_fallback_audio

router = APIRouter(prefix="/api/audio", tags=["Audio"])

@router.get("/{idea_id}")
async def get_audio_narration(
    idea_id: str,
    request: Request,
    user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    idea = database.get_idea_by_id(idea_id)
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")

    enforce_quota(
        request,
        user,
        feature_key="audio_plays",
        free_limit=3,
        period="day",
        upgrade_message="You've reached your 3 free Neural Audio plays today. Upgrade to Microstash Pro for unlimited listening.",
    )

    # Construct conversational 45-second spoken briefing
    parts = [
        f"Mental Model Briefing: {idea.title}.",
        f"{idea.one_liner}",
        f"Here is the shift: {idea.summary}",
    ]
    if getattr(idea, "if_then_trigger", None):
        parts.append(f"When to use it: {idea.if_then_trigger.replace('->', 'then')}.")
    elif idea.action_item:
        parts.append(f"Try this today: {idea.action_item}.")
    if idea.author:
        parts.append(f"From {idea.author}.")
    text_to_speak = " ".join(p.strip() for p in parts if p and p.strip())

    try:
        audio_file = await generate_audio_for_idea(idea_id, text_to_speak)
        if audio_file and audio_file.exists() and audio_file.stat().st_size > 100:
            return FileResponse(path=str(audio_file), media_type="audio/wav", filename=f"{idea_id}.wav")
        fallback_file = get_fallback_audio(idea_id)
        return FileResponse(path=str(fallback_file), media_type="audio/wav", filename=f"{idea_id}.wav")
    except Exception:
        fallback_file = get_fallback_audio(idea_id)
        return FileResponse(path=str(fallback_file), media_type="audio/wav", filename=f"{idea_id}.wav")
