"""
Editorial Quality Gate for Microstash.
Validates, polishes, and scores microlearning cards so both AI-extracted
and curated cards meet Deepstash-grade clarity, scannability, and actionability.
"""

import re
from typing import Dict, Any, List, Optional

VALID_FORMATS = {"framework", "contrast", "playbook", "story"}

BANNED_JARGON_REPLACEMENTS = {
    r"\bepistemological\b": "knowledge-based",
    r"\bteleological\b": "goal-driven",
    r"\bstochastic\b": "unpredictable",
    r"\bparadigm\b": "mindset",
    r"\bsynergy\b": "combined edge",
    r"\butilize\b": "use",
    r"\bfacilitate\b": "enable",
    r"\bameliorate\b": "improve",
}

TOPIC_ILLUSTRATION_FALLBACKS = {
    "Mental Models": "/static/images/cards/idea_inversion.jpg",
    "Productivity": "/static/images/cards/idea_two_minute_rule.jpg",
    "Stoicism": "/static/images/cards/idea_dichotomy_control.jpg",
    "Wealth": "/static/images/cards/idea_permissionless_leverage.jpg",
    "Strategy": "/static/images/cards/idea_second_order.jpg",
    "Psychology": "/static/images/cards/idea_system1_system2.jpg",
}
DEFAULT_ILLUSTRATION = "/static/images/cards/idea_first_principles.jpg"


def clean_jargon(text: str) -> str:
    if not text:
        return ""
    out = text
    for pattern, repl in BANNED_JARGON_REPLACEMENTS.items():
        out = re.sub(pattern, repl, out, flags=re.IGNORECASE)
    return out


def get_illustration_fallback(topic: str) -> str:
    return TOPIC_ILLUSTRATION_FALLBACKS.get(topic, DEFAULT_ILLUSTRATION)


def validate_and_polish_card(card: Dict[str, Any], reading_level: str = "casual") -> Dict[str, Any]:
    """Normalizes, polishes, and fills missing editorial fields on a card dict."""
    polished = dict(card)
    level = (reading_level or "casual").lower()

    if level != "avid":
        for field in ("one_liner", "summary", "detailed_explanation", "action_item"):
            if polished.get(field):
                polished[field] = clean_jargon(polished[field])

    # Keep one_liner punchy
    hook = (polished.get("one_liner") or "").strip()
    words = hook.split()
    if len(words) > 18:
        hook = " ".join(words[:16]).rstrip(",;:") + "."
    polished["one_liner"] = hook

    # Normalize card_format
    fmt = (polished.get("card_format") or "framework").strip().lower()
    polished["card_format"] = fmt if fmt in VALID_FORMATS else "framework"

    # Ensure if_then_trigger
    trigger = (polished.get("if_then_trigger") or "").strip()
    if not trigger:
        topic = polished.get("topic") or "key"
        action = (polished.get("action_item") or "Apply this model to one decision today.").strip()
        trigger = f"When facing a {topic.lower()} decision -> {action}"
    polished["if_then_trigger"] = trigger

    # Ensure illustration fallback
    if not (polished.get("illustration_url") or "").strip():
        polished["illustration_url"] = get_illustration_fallback(polished.get("topic", "Mental Models"))

    # Ensure sequence_order is int
    try:
        polished["sequence_order"] = int(polished.get("sequence_order") or 0)
    except Exception:
        polished["sequence_order"] = 0

    return polished


def score_card_quality(card: Dict[str, Any]) -> Dict[str, Any]:
    """Scores a card 0-100 against Microstash's Deepstash-grade editorial rubric."""
    issues: List[str] = []
    score = 100

    hook = (card.get("one_liner") or "").strip()
    if not hook or len(hook.split()) > 16:
        score -= 15
        issues.append("one_liner should be 1-16 words")

    summary = (card.get("summary") or "").strip()
    if len(summary) < 60:
        score -= 20
        issues.append("summary too short (<60 chars)")

    example = (card.get("example") or "").strip()
    if len(example) < 50 or example.startswith("In operational practice across high-output"):
        score -= 25
        issues.append("example is missing or generic")

    if not (card.get("if_then_trigger") or "").strip():
        score -= 15
        issues.append("missing if_then_trigger")

    if not (card.get("action_item") or "").strip():
        score -= 10
        issues.append("missing action_item")

    for pat in BANNED_JARGON_REPLACEMENTS:
        if re.search(pat, summary + " " + (card.get("detailed_explanation") or ""), re.IGNORECASE):
            score -= 10
            issues.append(f"contains jargon matching {pat}")
            break

    return {"passed": score >= 75, "score": max(0, score), "issues": issues}
