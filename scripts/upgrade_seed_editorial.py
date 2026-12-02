"""
Idempotent editorial upgrade for Microstash seeded cards:
1. Preserves existing deep/rigorous prose inside `avid_content` so Avid readers keep full depth.
2. Upgrades `card_format`, `if_then_trigger`, `related_idea_ids`, `sequence_order`, and
   refreshes flagship seeded cards with crisp, scannable Deepstash-grade micro-lessons.
"""

import json
import sys
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_DIR))

from app import database

EDITORIAL_UPGRADES = {
    "idea_inversion": {
        "one_liner": "Avoid stupidity first—brilliance takes care of itself.",
        "card_format": "contrast",
        "if_then_trigger": "When starting a high-stakes project -> List 5 ways it could fail and block each one first.",
        "related_idea_ids": ["idea_second_order", "idea_circle_competence", "idea_regret_minimization"],
        "sequence_order": 1,
        "detailed_explanation": (
            "### 1. How It Works\n"
            "- **Flip the question:** Instead of *'How do I win?'*, ask *'What would guarantee I lose?'*\n"
            "- **Eliminate ruin:** There are endless ways to fail (debt, burnout, bad hires), but only a few paths to lasting success.\n\n"
            "### 2. Common Trap vs. Better Move\n"
            "- **Don't:** Chase clever hacks while ignoring obvious risks.\n"
            "- **Do:** Run a 5-minute *Pre-Mortem*—imagine it's 6 months later and the project crashed, then work backward.\n\n"
            "### 3. When to Skip It\n"
            "- Don't use inversion when brainstorming early creative ideas—it can kill bold experiments too soon."
        ),
    },
    "idea_first_principles": {
        "one_liner": "Break problems down to raw facts, then rebuild from scratch.",
        "card_format": "playbook",
        "if_then_trigger": "When everyone says 'that's just how it's done' -> Strip the problem to physics/cost basics.",
        "related_idea_ids": ["idea_inversion", "idea_occams_razor"],
        "sequence_order": 2,
        "detailed_explanation": (
            "### 1. How It Works\n"
            "- **Step 1 — Question assumptions:** Write down what everyone believes is 'impossible' or 'too expensive'.\n"
            "- **Step 2 — Find the raw parts:** Break the problem into basic materials, time, or human behavior.\n"
            "- **Step 3 — Rebuild:** Design a fresh solution using only those verified facts.\n\n"
            "### 2. Common Trap vs. Better Move\n"
            "- **Don't:** Copy competitors and tweak 10% (reasoning by analogy).\n"
            "- **Do:** Ask *'What is physically true here even if nobody else did it?'*"
        ),
    },
    "idea_second_order": {
        "one_liner": "Ask 'And then what?' before saying yes to an easy win.",
        "card_format": "contrast",
        "if_then_trigger": "When a quick fix looks tempting -> Trace the ripple effects 3 months and 1 year out.",
        "related_idea_ids": ["idea_inversion", "idea_chestertons_fence"],
        "sequence_order": 3,
    },
    "idea_circle_competence": {
        "one_liner": "Know where you actually have an edge—and stay inside it.",
        "card_format": "framework",
        "if_then_trigger": "When tempted by a hyped trend outside your skill set -> Pause and audit what you truly know.",
        "related_idea_ids": ["idea_inversion", "idea_skin_in_the_game"],
        "sequence_order": 4,
    },
    "idea_two_minute_rule": {
        "one_liner": "Scale any new habit down until it takes under two minutes.",
        "card_format": "playbook",
        "if_then_trigger": "When procrastinating on a big habit -> Shrink it to a 2-minute starting ritual.",
        "related_idea_ids": ["idea_identity_habits", "idea_attention_residue"],
        "sequence_order": 1,
    },
    "idea_identity_habits": {
        "one_liner": "Every small action is a vote for the person you're becoming.",
        "card_format": "contrast",
        "if_then_trigger": "When motivation fades -> Focus on casting 1 tiny vote for your target identity today.",
        "related_idea_ids": ["idea_two_minute_rule", "idea_hell_yeah_or_no"],
        "sequence_order": 2,
    },
    "idea_dichotomy_control": {
        "one_liner": "Pour 100% of your energy into effort, 0% into outcomes.",
        "card_format": "contrast",
        "if_then_trigger": "When anxiety spikes over results -> Draw a line: control = effort/attitude; let go of the rest.",
        "related_idea_ids": ["idea_obstacle_is_way", "idea_hanlons_razor"],
        "sequence_order": 1,
    },
    "idea_obstacle_is_way": {
        "one_liner": "The thing blocking your path is the training ground.",
        "card_format": "story",
        "if_then_trigger": "When hit by an unexpected setback -> Ask 'What skill or edge can this force me to build?'",
        "related_idea_ids": ["idea_dichotomy_control", "idea_inversion"],
        "sequence_order": 2,
    },
    "idea_permissionless_leverage": {
        "one_liner": "Code and media work for you 24/7 without asking anyone.",
        "card_format": "framework",
        "if_then_trigger": "When trading hours for dollars -> Ask how to turn your work into repeatable code, writing, or systems.",
        "related_idea_ids": ["idea_specific_knowledge", "idea_rich_vs_wealthy"],
        "sequence_order": 1,
    },
    "idea_specific_knowledge": {
        "one_liner": "Build skills that feel like play to you but look like work to others.",
        "card_format": "framework",
        "if_then_trigger": "When picking a career niche -> Combine 2-3 weird curiosities nobody can copy via a textbook.",
        "related_idea_ids": ["idea_permissionless_leverage", "idea_skin_in_the_game"],
        "sequence_order": 2,
    },
}


def upgrade_database(db_path=None):
    database.init_db(db_path=db_path)
    conn = database.get_connection(db_path=db_path)
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM ideas")
    rows = cursor.fetchall()
    updated = 0

    for idx, row in enumerate(rows):
        r = dict(row)
        iid = r["id"]
        spec = EDITORIAL_UPGRADES.get(iid, {})

        # Preserve deep academic prose inside avid_content if not already stored
        avid = None
        if r.get("avid_content"):
            try:
                avid = json.loads(r["avid_content"])
            except Exception:
                avid = None
        if not avid and r.get("detailed_explanation"):
            avid = {
                "summary": r.get("summary", ""),
                "detailed_explanation": r.get("detailed_explanation", ""),
                "example": r.get("example", ""),
            }

        card_format = spec.get("card_format") or r.get("card_format") or "framework"
        if_then = spec.get("if_then_trigger") or r.get("if_then_trigger")
        if not if_then:
            action = (r.get("action_item") or "Apply this model to one decision today.").strip()
            if_then = f"When facing a {r.get('topic', 'key')} decision -> {action}"

        related = spec.get("related_idea_ids")
        if related is None and r.get("related_idea_ids"):
            try:
                related = json.loads(r["related_idea_ids"])
            except Exception:
                related = []
        if not related:
            # Link 2 peer cards in the same topic
            peers = [dict(x)["id"] for x in rows if dict(x)["topic"] == r["topic"] and dict(x)["id"] != iid][:2]
            related = peers

        seq = spec.get("sequence_order") or r.get("sequence_order") or (idx + 1)

        cursor.execute(
            """
            UPDATE ideas
            SET one_liner = ?,
                detailed_explanation = ?,
                avid_content = ?,
                card_format = ?,
                if_then_trigger = ?,
                related_idea_ids = ?,
                sequence_order = ?
            WHERE id = ?
            """,
            (
                spec.get("one_liner") or r["one_liner"],
                spec.get("detailed_explanation") or r.get("detailed_explanation") or "",
                json.dumps(avid) if avid else None,
                card_format,
                if_then,
                json.dumps(related),
                int(seq),
                iid,
            ),
        )
        updated += 1

    conn.commit()
    conn.close()
    print(f"[OK] Upgraded {updated} idea cards with editorial formatting, If-Then triggers, and Knowledge Graph links.")
    return updated


if __name__ == "__main__":
    upgrade_database()
