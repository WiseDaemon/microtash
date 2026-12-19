"""
Idempotent Content Completeness & Topic Consolidation Script:
1. Consolidates fragmented singleton topics into the 6 core pillars:
   Mental Models, Productivity, Strategy, Wealth, Psychology, Stoicism.
2. Backfills missing `visual_diagram` (valid Mermaid flowchart), `boundary`,
   and `quote` on all 42 canon cards (and any other incomplete card).
3. Pre-computes fast, realistic `dilemma_cache` JSON for every card missing one
   so Socratic Stress-Tests respond in <10ms without hitting live AI.
"""

import json
import re
import sys
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_DIR))

from app import database

TOPIC_MAP = {
    "behavioral psychology": "Psychology",
    "management & strategy": "Strategy",
    "decision making": "Mental Models",
    "systems": "Mental Models",
}

CANON_EXTRAS = {
    "canon_ah_1_percent": (
        "Don't optimize 1% details on the wrong activity—pick the right lever before compounding it.",
        "Habits are the compound interest of self-improvement.",
    ),
    "canon_ah_systems_goals": (
        "Don't ignore clear deadlines for irreversible milestones—pair systems with a concrete ship date.",
        "You do not rise to the level of your goals. You fall to the level of your systems.",
    ),
    "canon_ah_environment": (
        "Don't try to force environment fixes for a motivation problem—make sure the goal actually matters to you.",
        "Environment is the invisible hand that shapes human behavior.",
    ),
    "canon_ah_never_miss_twice": (
        "Don't push through serious injury or burnout just to keep a streak alive—recover cleanly, then restart.",
        "Missing once is an accident. Missing twice is the start of a new habit.",
    ),
    "canon_pom_enough": (
        "Don't use 'enough' as an excuse to stop learning or building when you still have healthy curiosity.",
        "The hardest financial skill is getting the goalpost to stop moving.",
    ),
    "canon_pom_room_for_error": (
        "Don't hoard excessive cash in hyper-inflationary periods—keep buffers proportional to real risk.",
        "The most important part of every plan is planning on your plan not going according to plan.",
    ),
    "canon_pom_tail_events": (
        "Don't bet the whole company on one long-shot tail event—survive first so you can catch outliers.",
        "You can be wrong half the time and still make a fortune.",
    ),
    "canon_pom_time_freedom": (
        "Don't turn down high-growth learning early in your career solely for slightly more spare hours.",
        "The ability to do what you want, when you want, with who you want, is the highest dividend money pays.",
    ),
    "canon_dw_shallow_trap": (
        "Don't disappear from team communication completely when coordinating urgent cross-functional launches.",
        "Deep work is the superpower of the 21st century.",
    ),
    "canon_dw_embrace_boredom": (
        "Don't isolate from real-world feedback—schedule deliberate browsing blocks instead of total abstinence.",
        "If every moment of boredom is relieved with a quick glance at your smartphone, your brain is rewired for distraction.",
    ),
    "canon_dw_shutdown_ritual": (
        "Don't rigidly clock out mid-crisis when a genuine production outage requires immediate recovery.",
        "When you work, work hard. When you're done, be done.",
    ),
    "canon_tfs_anchoring": (
        "Don't reject a fair offer purely out of ego because it arrived first—check it against independent data.",
        "Any number you are asked to consider as a possible solution to an estimation problem will induce an anchoring effect.",
    ),
    "canon_tfs_planning_fallacy": (
        "Don't rely blindly on historical averages when new tech genuinely changes the underlying production speed.",
        "The planning fallacy is the tendency to make forecasts that are unrealistically close to best-case scenarios.",
    ),
    "canon_tfs_wysiati": (
        "Don't fall into analysis paralysis chasing every missing fact on tiny, reversible decisions.",
        "Confidence is determined by the coherence of the story you manage to construct, not by the quality of the evidence.",
    ),
    "canon_zto_contrarian": (
        "Don't be contrarian just to sound clever—consensus is often right on solved basics like reliability and honesty.",
        "What important truth do very few people agree with you on?",
    ),
    "canon_zto_monopoly": (
        "Don't narrow your niche so tightly that it cannot sustain a viable business or expand naturally.",
        "Competition is for losers.",
    ),
    "canon_zto_distribution": (
        "Don't hype a broken product—strong distribution only accelerates word-of-mouth churn if retention is weak.",
        "Poor distribution—not product—is the number one cause of failure.",
    ),
    "canon_ess_less_better": (
        "Don't cut foundational commitments like customer trust or core reliability in the name of minimalism.",
        "If you don't prioritize your life, someone else will.",
    ),
    "canon_ess_graceful_no": (
        "Don't say no to every small stretch ask from a key teammate when collaboration actually builds long-term trust.",
        "The right 'no' said gracefully preserves both your time and the relationship.",
    ),
    "canon_ess_protect_asset": (
        "Don't use rest as an excuse to avoid uncomfortable effort when a real sprint window matters.",
        "Protect the asset: you are your most valuable instrument.",
    ),
    "canon_med_view_from_above": (
        "Don't use cosmic perspective to dismiss real harm or responsibilities that deserve immediate care.",
        "Look at the whole universe and how small a part of it you occupy.",
    ),
    "canon_med_premeditatio": (
        "Don't let morning rehearsal spiral into anxious rumination—visualize calm response, not helplessness.",
        "Begin each day by telling yourself: Today I shall meet with interference, ingratitude, and selfishness.",
    ),
    "canon_inf_reciprocity": (
        "Don't give performative favors with hidden strings attached—people spot manipulation immediately.",
        "The rule of reciprocity says we should try to repay what another person has provided us.",
    ),
    "canon_inf_social_proof": (
        "Don't copy the crowd in bubbles or panic selloffs—verify fundamentals independently.",
        "We view a behavior as more correct in a given situation to the degree that we see others performing it.",
    ),
    "canon_inf_scarcity": (
        "Don't invent fake countdown timers or artificial limits—dishonest scarcity permanently destroys brand trust.",
        "Opportunities seem more valuable to us when their availability is limited.",
    ),
    "canon_ls_mvp": (
        "Don't ship an unsafe or broken MVP in regulated domains like healthcare, finance, or security.",
        "The minimum viable product is the version that allows a full turn of the Build-Measure-Learn loop with minimal effort.",
    ),
    "canon_ls_validated_learning": (
        "Don't obsess over daily micro-fluctuations on tiny cohorts—wait for statistically meaningful sample sizes.",
        "Vanity metrics make you feel good; actionable metrics force you to improve.",
    ),
    "canon_nav_accountability": (
        "Don't hoard blame or take solo credit for genuine team breakthroughs—be transparent about contributions.",
        "Embrace accountability, and take business risks under your own name.",
    ),
    "canon_nav_judgment": (
        "Don't substitute armchair theorizing for hands-on testing when feedback loops are cheap and fast.",
        "In an age of infinite leverage, judgment is the most important skill.",
    ),
    "canon_48_outshine": (
        "Don't hide behind sycophancy or suppress honest warnings when leadership needs uncomfortable facts.",
        "Always make those above you feel comfortably superior.",
    ),
    "canon_48_actions": (
        "Don't skip alignment entirely when a 5-minute conversation can clarify shared goals before building.",
        "Win through your actions, never through argument.",
    ),
    "canon_syw_process": (
        "Don't share confidential customer data, unverified secrets, or noisy filler just to post daily.",
        "You don't have to be a genius to be a scenius—share what you're learning.",
    ),
    "canon_good_strategy_kernel": (
        "Don't confuse a rigid 5-year plan with real strategy when market assumptions shift rapidly.",
        "The kernel of a strategy contains three elements: a diagnosis, a guiding policy, and coherent action.",
    ),
    "canon_pareto_80_20": (
        "Don't cut the quiet 80% tasks that quietly prevent legal, security, or trust disasters.",
        "A minority of causes, inputs, or effort usually lead to a majority of the results.",
    ),
    "canon_steelmanning": (
        "Don't steelman bad-faith manipulation—reserve it for honest disagreements where truth matters.",
        "Attempt to re-express your target's position so clearly that they say: Thanks, I wish I'd thought of putting it that way.",
    ),
    "canon_map_not_territory": (
        "Don't toss out every useful model just because it simplifies—just know where it breaks down.",
        "A map is not the territory it represents, but, if correct, it has a similar structure.",
    ),
    "canon_lindy_time": (
        "Don't ignore genuine technological step-changes solely because they are young.",
        "For the non-perishable, future life expectancy increases with current age.",
    ),
    "canon_mimetic_desire": (
        "Don't reject every goal just because peers share it—learning from great role models is healthy.",
        "Man is the creature who does not know what to desire, and turns to others to decide.",
    ),
    "canon_inversion_pre_mortem": (
        "Don't run a pre-mortem after a team is already burned out or when the task takes 10 minutes.",
        "Imagine the project has failed utterly, and explain every reason why it happened.",
    ),
    "canon_parkinsons_law": (
        "Don't impose artificially crushing deadlines on deep research or safety-critical engineering.",
        "Work expands so as to fill the time available for its completion.",
    ),
    "canon_compound_writing": (
        "Don't polish a 6-page memo when a quick 2-minute whiteboard sketch settles the question faster.",
        "Writing is nature's way of letting you know how sloppy your thinking is.",
    ),
    "canon_compounding_relationships": (
        "Don't stay locked into a toxic or dishonest partnership simply because of sunk time.",
        "Play iterated games. All the returns in life come from compound interest.",
    ),
}


def _safe_label(text: str, max_len: int = 34) -> str:
    clean = re.sub(r'["\'`\[\]{}()<>|&]', "", (text or "").strip())
    clean = re.sub(r"\s+", " ", clean)
    if len(clean) > max_len:
        clean = clean[: max_len - 1].rstrip() + "…"
    return clean or "Apply Model"


def _build_mermaid(title: str, trigger: str, action: str) -> str:
    t = _safe_label(title, 30)
    tr_part = trigger.split("->")[0].strip() if trigger and "->" in trigger else "Spot the Trigger"
    mv_part = trigger.split("->")[1].strip() if trigger and "->" in trigger else (action or "Apply Framework")
    tr = _safe_label(tr_part, 32)
    mv = _safe_label(mv_part, 32)
    return f'graph TD\n  A["{tr}"] --> B["{t}"]\n  B --> C["{mv}"]\n  C --> D["Better Outcome"]'


def _build_dilemma(row: dict) -> dict:
    title = row.get("title") or "Mental Model"
    one_liner = row.get("one_liner") or ""
    trigger = row.get("if_then_trigger") or f"When facing a {row.get('topic', 'key')} decision -> Apply {title}."
    boundary = row.get("boundary") or "Applying the rule blindly when context shifts."
    action = row.get("action_item") or f"Apply {title} deliberately."
    trigger_cond = trigger.split("->")[0].strip() if "->" in trigger else f"A high-stakes {row.get('topic', 'work')} decision comes up"
    move = trigger.split("->")[1].strip() if "->" in trigger else action

    return {
        "scenario": (
            f"You're leading a time-sensitive initiative and hit a classic crossroads: {trigger_cond.lower()}. "
            f"Your team is split between rushing forward on instinct or pausing to use {title}. "
            f"What is your highest-leverage move?"
        ),
        "options": [
            {
                "label": f"Apply {title}: {move}",
                "is_correct": True,
                "trap_type": "Correct First-Principles Move",
                "explanation": f"Spot on! {one_liner} Applying {title} here protects downside while compounding clarity.",
            },
            {
                "label": "Go with gut instinct and deal with consequences later.",
                "is_correct": False,
                "trap_type": "Default Autopilot Trap",
                "explanation": f"Skipping {title} leaves you exposed to the exact failure mode this model prevents.",
            },
            {
                "label": "Wait until you have 100% certainty before making any move.",
                "is_correct": False,
                "trap_type": "Analysis Paralysis Trap",
                "explanation": f"Remember the boundary condition: {boundary}",
            },
        ],
        "diagnostic_prompt": f"Next time {trigger_cond.lower()}, pause 30 seconds and ask: how does {title} flip my choice?",
        "heuristic": f"{title}: {one_liner}",
    }


def backfill_database(db_path=None):
    database.init_db(db_path=db_path)
    conn = database.get_connection(db_path=db_path)
    cursor = conn.cursor()

    rows = cursor.execute("SELECT * FROM ideas").fetchall()
    updated_topics = 0
    updated_fields = 0
    updated_dilemmas = 0

    for r in rows:
        d = dict(r)
        iid = d["id"]

        # 1. Consolidate topic
        cur_topic = (d.get("topic") or "Mental Models").strip()
        new_topic = TOPIC_MAP.get(cur_topic.lower(), cur_topic)
        if new_topic != cur_topic:
            updated_topics += 1

        # 2. Backfill boundary, quote, visual_diagram
        extra_boundary, extra_quote = CANON_EXTRAS.get(iid, ("", ""))
        boundary = (d.get("boundary") or "").strip() or extra_boundary or f"Don't apply {d['title']} blindly when the core context or stakes completely change."
        quote = (d.get("quote") or "").strip() or extra_quote or d.get("one_liner") or ""
        visual = (d.get("visual_diagram") or "").strip() or _build_mermaid(d["title"], d.get("if_then_trigger") or "", d.get("action_item") or "")

        if not (d.get("boundary") or "").strip() or not (d.get("quote") or "").strip() or not (d.get("visual_diagram") or "").strip():
            updated_fields += 1

        # 3. Pre-populate dilemma_cache
        dilemma_cache = (d.get("dilemma_cache") or "").strip()
        if not dilemma_cache:
            d["boundary"] = boundary
            dilemma_cache = json.dumps(_build_dilemma(d))
            updated_dilemmas += 1

        cursor.execute(
            """
            UPDATE ideas
            SET topic = ?, boundary = ?, quote = ?, visual_diagram = ?, dilemma_cache = ?
            WHERE id = ?
            """,
            (new_topic, boundary, quote, visual, dilemma_cache, iid),
        )

    conn.commit()
    conn.close()
    print(f"[OK] Backfill complete: {updated_topics} topics normalized, {updated_fields} cards filled (diagram/boundary/quote), {updated_dilemmas} dilemma caches populated.")
    return {"topics": updated_topics, "fields": updated_fields, "dilemmas": updated_dilemmas}


if __name__ == "__main__":
    backfill_database()
