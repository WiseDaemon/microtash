from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Any, Union, Dict
from datetime import datetime

class IdeaBase(BaseModel):
    title: str = Field(..., description="The core thesis or headline concept")
    one_liner: str = Field(..., description="Bold, punchy memorable hook")
    summary: str = Field(..., description="Concise microlearning explanation (1-2 paragraphs)")
    detailed_explanation: Optional[str] = Field(None, description="In-depth conceptual breakdown explaining how and why it works")
    example: Optional[str] = Field(None, description="Concrete real-world case study or story showing the concept in action")
    visual_diagram: Optional[str] = Field(None, description="Mermaid.js diagram syntax or conceptual visual architecture flow")
    boundary: Optional[str] = Field(None, description="When NOT to apply the model / boundary failure conditions")
    quote: Optional[str] = Field(None, description="Inspiring quote or key takeaway statement")
    action_item: Optional[str] = Field(None, description="Practical 'Try it today' action step")
    author: str = Field(..., description="Original thinker, author, or speaker")
    source: str = Field(..., description="Book title, article, or podcast name")
    source_slug: Optional[str] = Field(None, description="Canonical slug of the source book/work")
    publisher: Optional[str] = Field(None, description="Original book publisher or publication venue")
    copyright_notice: Optional[str] = Field(None, description="Transformative educational commentary & author copyright credit notice")
    topic: str = Field("Mental Models", description="Primary category/topic")
    tags: List[str] = Field(default_factory=list, description="Sub-topics or keywords")
    read_time_mins: int = Field(1, description="Estimated microlearning read time in minutes")
    dilemma_cache: Optional[str] = Field(None, description="Pre-computed JSON string of Socratic dilemmas")
    avid_content: Optional[Dict[str, Any]] = Field(None, description="Optional deep/rigorous version for avid readers")
    illustration_url: Optional[str] = Field(None, description="Path or URL to editorial cartoon/illustration for this card")
    illustration_credit: Optional[str] = Field(None, description="Creator attribution for the card illustration")
    card_format: Optional[str] = Field("framework", description="'framework' | 'contrast' | 'playbook' | 'story'")
    if_then_trigger: Optional[str] = Field(None, description="Implementation intention: When [situation] -> [mental model move]")
    related_idea_ids: List[str] = Field(default_factory=list, description="Complementary mental model IDs")
    sequence_order: int = Field(0, description="Narrative sequence order within a book journey")

class IdeaCreate(IdeaBase):
    pass

class Idea(IdeaBase):
    id: str
    created_at: str
    likes: int = 0
    saved_count: int = 0
    is_liked: bool = False
    is_saved: bool = False
    color_theme: Optional[str] = "indigo"  # indigo, emerald, amber, rose, sky, purple, teal
    leitner_box: int = 1
    next_review_date: Optional[str] = None
    last_reviewed_date: Optional[str] = None

class LeitnerReviewRequest(BaseModel):
    grade: Any = Field("good", description="'hard', 'good', 'easy' or 1-5")

class StashBase(BaseModel):
    title: str
    description: str
    icon: str = "sparkles"
    color: str = "indigo"
    is_public: bool = False
    owner_user_id: Optional[str] = "community"
    share_slug: Optional[str] = None
    clone_count: int = 0

class StashCreate(BaseModel):
    title: str
    description: str
    icon: str = "sparkles"
    color: str = "indigo"
    is_public: bool = False

class Stash(StashBase):
    id: str
    created_at: str
    idea_ids: List[str] = Field(default_factory=list)
    ideas_count: int = 0

class SharedStashDetail(Stash):
    ideas: List[Idea] = Field(default_factory=list)
    owner_username: Optional[str] = "community"
    share_url: Optional[str] = None

class Book(BaseModel):
    id: str = Field(..., description="Canonical slug e.g. atomic-habits")
    title: str
    normalized_title: str
    author: str
    publisher: Optional[str] = "Original Publication"
    copyright_notice: Optional[str] = None
    description: Optional[str] = None
    cover_url: Optional[str] = None
    topic: Optional[str] = "Mental Models"
    ideas_count: int = 0
    scanned_by_user: Optional[str] = "community"
    scanned_at: str
    scan_status: str = "completed"

class BookDetail(Book):
    ideas: List[Idea] = Field(default_factory=list)
    stash_id: Optional[str] = None

class ExtractionRequest(BaseModel):
    input_text: str = Field(..., description="Text, article excerpt, transcript, or topic to summarize")
    source_title: Optional[str] = Field("Unknown Source", description="Title or book name")
    author: Optional[str] = Field("Unknown Author", description="Author or speaker")
    publisher: Optional[str] = Field(None, description="Book publisher or original publication")
    topic: Optional[str] = Field("Mental Models", description="Category tag")
    provider: Optional[str] = Field("nvidia", description="'nvidia' or 'gemini'")
    num_ideas: Optional[int] = Field(0, description="0 for all ideas in book, or specific count")
    reading_level: Optional[str] = Field("casual", description="'casual' or 'avid'")

class UserProgress(BaseModel):
    streak_days: int = 1
    last_active_date: str = ""
    ideas_read_count: int = 0
    doomscroll_mins_saved: int = 0
    stashes_count: int = 0
    favorites_count: int = 0


# --- User Accounts & Session Models ---

class UserRegisterRequest(BaseModel):
    email: str = Field(..., description="Unique email address")
    username: str = Field(..., description="Unique username identifier")
    password: str = Field(..., min_length=6, description="Password (min 6 characters)")
    full_name: Optional[str] = Field("", description="Display name")

class UserLoginRequest(BaseModel):
    login: Optional[str] = Field(None, description="Email address or username")
    username_or_email: Optional[str] = Field(None, description="Alternative key for login")
    password: str = Field(..., description="User password")

class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    full_name: Optional[str] = ""
    created_at: str
    is_active: bool = True
    plan: str = "free"
    subscription_status: str = "inactive"
    billing_cycle: str = "monthly"
    plan_expires_at: Optional[str] = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: str
    user: UserResponse

class UserProfileResponse(BaseModel):
    user: UserResponse
    progress: UserProgress

class CheckoutRequest(BaseModel):
    billing_cycle: str = Field("monthly", description="'monthly' or 'yearly'")

class PlanQuotaItem(BaseModel):
    used: int = 0
    limit: Optional[int] = None  # None means unlimited
    period: str = "day"

class EntitlementsResponse(BaseModel):
    plan: str = "free"
    is_pro: bool = False
    subscription_status: str = "inactive"
    billing_cycle: str = "monthly"
    plan_expires_at: Optional[str] = None
    billing_provider: str = "mock"
    quotas: Dict[str, PlanQuotaItem] = Field(default_factory=dict)


# =========================================================================
# SUBSTACK ECOSYSTEM MODELS (Notes, Subscriptions, Restacks & Discussions)
# =========================================================================

class SubstackNote(BaseModel):
    id: str
    author_name: str
    author_handle: str
    author_avatar: Optional[str] = None
    content: str
    referenced_idea_id: Optional[str] = None
    referenced_idea_title: Optional[str] = None
    referenced_idea_quote: Optional[str] = None
    referenced_idea_author: Optional[str] = None
    restack_comment: Optional[str] = None
    likes_count: int = 0
    restacks_count: int = 0
    is_liked: bool = False
    created_at: str

class NoteCreateRequest(BaseModel):
    content: str = Field(..., description="Text content of the Substack note")
    referenced_idea_id: Optional[str] = Field(None, description="Optional mental model ID to quote/embed")
    restack_comment: Optional[str] = Field(None, description="Accompanying thought if restacking")
    author_name: Optional[str] = Field("Anonymous Thinker", description="Display name")
    author_handle: Optional[str] = Field("thinker", description="User handle")

    @field_validator("content")
    @classmethod
    def validate_content_not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Note content cannot be empty or whitespace only.")
        return v.strip()

class IdeaRestackRequest(BaseModel):
    comment: str = Field("", description="Personal commentary accompanying the restack")
    author_name: Optional[str] = Field("Curated Thinker", description="Display name")
    author_handle: Optional[str] = Field("curator", description="User handle")

class SubstackComment(BaseModel):
    id: str
    idea_id: str
    user_id: Optional[str] = "community"
    user_name: str
    user_avatar: Optional[str] = None
    comment_text: str
    likes_count: int = 0
    created_at: str
    parent_comment_id: Optional[str] = None

class CommentCreateRequest(BaseModel):
    comment_text: str = Field(..., description="High-signal commentary or practical takeaway")
    user_name: Optional[str] = Field("Curated Reader", description="User display name")
    parent_comment_id: Optional[str] = Field(None, description="Parent comment ID for threaded replies")

    @field_validator("comment_text")
    @classmethod
    def validate_comment_not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Comment text cannot be empty or whitespace only.")
        return v.strip()

class SubscriptionRequest(BaseModel):
    target_type: str = Field("author", description="'author' or 'publication'")
    target_name: str = Field(..., description="Name of the thinker or publication")
    target_handle: Optional[str] = Field(None, description="Handle or slug")

class Subscription(BaseModel):
    id: str
    user_id: str
    target_type: str
    target_name: str
    target_handle: Optional[str] = None
    created_at: str

