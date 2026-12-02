from fastapi import APIRouter, HTTPException, Query, Depends
from typing import List, Dict, Any
from app.models import (
    SubstackNote, NoteCreateRequest, IdeaRestackRequest,
    SubstackComment, CommentCreateRequest, SubscriptionRequest, Subscription
)
from app import database
from app.auth import get_current_user

router = APIRouter(prefix="/api/substack", tags=["Substack"])

@router.get("/notes", response_model=List[SubstackNote])
def list_notes(limit: int = Query(50, description="Max notes to return")):
    return database.get_substack_notes(limit=limit)

@router.post("/notes", response_model=SubstackNote)
def create_note(req: NoteCreateRequest, user: Dict[str, Any] = Depends(get_current_user)):
    data = req.dict()
    data["author_name"] = user.get("full_name") or user["username"]
    data["author_handle"] = user["username"]
    return database.create_substack_note(data)

@router.post("/notes/{note_id}/like", response_model=SubstackNote)
def toggle_like_note(note_id: str):
    updated = database.toggle_like_substack_note(note_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Note not found")
    return updated

@router.post("/ideas/{idea_id}/restack", response_model=SubstackNote)
def restack_idea(idea_id: str, req: IdeaRestackRequest):
    note = database.restack_idea_to_notes(
        idea_id=idea_id,
        comment=req.comment,
        author_name=req.author_name or "Curated Thinker",
        author_handle=req.author_handle or "thinker"
    )
    if not note:
        raise HTTPException(status_code=404, detail="Idea not found to restack")
    return note

@router.get("/ideas/{idea_id}/comments", response_model=List[SubstackComment])
def get_idea_comments(idea_id: str):
    return database.get_comments_for_idea(idea_id)

@router.post("/ideas/{idea_id}/comments", response_model=SubstackComment)
def add_idea_comment(idea_id: str, req: CommentCreateRequest, user: Dict[str, Any] = Depends(get_current_user)):
    user_id = user["id"]
    user_name = user.get("full_name") or user["username"]

    return database.create_substack_comment(
        idea_id=idea_id,
        user_name=user_name,
        comment_text=req.comment_text,
        user_id=user_id,
        parent_id=req.parent_comment_id
    )

@router.post("/subscribe")
def toggle_subscription(req: SubscriptionRequest, user: Dict[str, Any] = Depends(get_current_user)):
    return database.toggle_substack_subscription(
        user_id=user["id"],
        target_name=req.target_name,
        target_type=req.target_type,
        target_handle=req.target_handle
    )

@router.get("/subscriptions", response_model=List[Subscription])
def get_subscriptions(user: Dict[str, Any] = Depends(get_current_user)):
    return database.get_user_substack_subscriptions(user["id"])

@router.get("/publications")
def list_publications():
    return database.get_substack_publications()
