"""
Assigns a 100% distinct editorial illustration to every canon card:
- Uses bespoke AI-generated .jpg when present in app/static/images/cards/<id>.jpg
- Generates a distinct, concept-matched minimalist editorial SVG (<id>.svg)
  for any card without a .jpg, and updates data/microstash.db.
"""

import sqlite3
import sys
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
CARDS_DIR = PROJECT_DIR / "app" / "static" / "images" / "cards"
DB_PATH = PROJECT_DIR / "data" / "microstash.db"

# Distinct visual motifs per card ID (ink-line & warm watercolor SVG palette on #FAF8F5)
CARD_MOTIFS = {
    "canon_ah_systems_goals": ("#2563EB", "#F59E0B", """
        <circle cx="190" cy="145" r="46" fill="none" stroke="#1E293B" stroke-width="3" stroke-dasharray="8 6"/>
        <circle cx="190" cy="145" r="24" fill="#F59E0B" fill-opacity="0.25" stroke="#F59E0B" stroke-width="2.5"/>
        <circle cx="270" cy="115" r="30" fill="none" stroke="#2563EB" stroke-width="3" stroke-dasharray="6 5"/>
        <path d="M120 215 L360 215" stroke="#1E293B" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M320 120 L355 75 L380 92 L345 137 Z" fill="#10B981" fill-opacity="0.25" stroke="#10B981" stroke-width="2.5"/>
    """),
    "canon_compound_writing": ("#4F46E5", "#F59E0B", """
        <path d="M135 90 Q165 55 205 85 Q240 60 265 95 Q235 125 180 118 Q140 122 135 90 Z" fill="#6366F1" fill-opacity="0.15" stroke="#1E293B" stroke-width="2.5"/>
        <path d="M200 120 L200 165" stroke="#4F46E5" stroke-width="3" stroke-dasharray="4 4"/>
        <rect x="130" y="165" width="220" height="75" rx="8" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <line x1="150" y1="185" x2="325" y2="185" stroke="#4F46E5" stroke-width="3" stroke-linecap="round"/>
        <line x1="150" y1="203" x2="295" y2="203" stroke="#1E293B" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="150" y1="221" x2="260" y2="221" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>
    """),
    "canon_ess_less_better": ("#D97706", "#1E293B", """
        <circle cx="330" cy="140" r="68" fill="#FEF3C7" stroke="#1E293B" stroke-width="2.5"/>
        <circle cx="330" cy="140" r="42" fill="#FFFFFF" stroke="#1E293B" stroke-width="2"/>
        <circle cx="330" cy="140" r="16" fill="#D97706" stroke="#1E293B" stroke-width="2"/>
        <line x1="90" y1="140" x2="326" y2="140" stroke="#D97706" stroke-width="4" stroke-linecap="round"/>
        <polygon points="330,140 314,132 314,148" fill="#D97706"/>
        <line x1="110" y1="95" x2="210" y2="108" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4 4"/>
        <line x1="110" y1="185" x2="210" y2="172" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4 4"/>
    """),
    "canon_ess_protect_asset": ("#059669", "#F59E0B", """
        <path d="M180 70 L300 70 L240 140 L300 210 L180 210 L240 140 Z" fill="#F59E0B" fill-opacity="0.18" stroke="#1E293B" stroke-width="3" stroke-linejoin="round"/>
        <path d="M335 88 A34 34 0 1 0 365 135 A26 26 0 1 1 335 88 Z" fill="#059669" fill-opacity="0.3" stroke="#059669" stroke-width="2.5"/>
        <circle cx="240" cy="140" r="10" fill="#F59E0B"/>
    """),
    "canon_good_strategy_kernel": ("#2563EB", "#10B981", """
        <polygon points="240,60 355,215 125,215" fill="#2563EB" fill-opacity="0.1" stroke="#1E293B" stroke-width="3" stroke-linejoin="round"/>
        <line x1="163" y1="165" x2="317" y2="165" stroke="#1E293B" stroke-width="2"/>
        <line x1="201" y1="114" x2="279" y2="114" stroke="#1E293B" stroke-width="2"/>
        <circle cx="240" cy="95" r="9" fill="#10B981"/>
    """),
    "canon_inf_reciprocity": ("#E11D48", "#F59E0B", """
        <path d="M130 140 C170 90, 310 90, 350 140" fill="none" stroke="#E11D48" stroke-width="3.5" stroke-linecap="round"/>
        <polygon points="354,142 338,130 344,148" fill="#E11D48"/>
        <path d="M350 155 C310 205, 170 205, 130 155" fill="none" stroke="#F59E0B" stroke-width="3.5" stroke-linecap="round"/>
        <polygon points="126,153 142,165 136,147" fill="#F59E0B"/>
        <rect x="222" y="128" width="36" height="36" rx="6" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
    """),
    "canon_inf_scarcity": ("#DC2626", "#F59E0B", """
        <circle cx="150" cy="145" r="24" fill="#CBD5E1" fill-opacity="0.5" stroke="#64748B" stroke-width="2"/>
        <circle cx="195" cy="145" r="24" fill="#CBD5E1" fill-opacity="0.5" stroke="#64748B" stroke-width="2"/>
        <circle cx="240" cy="145" r="24" fill="#CBD5E1" fill-opacity="0.5" stroke="#64748B" stroke-width="2"/>
        <polygon points="335,98 375,145 335,192 295,145" fill="#DC2626" fill-opacity="0.22" stroke="#DC2626" stroke-width="3"/>
    """),
    "canon_inf_social_proof": ("#2563EB", "#10B981", """
        <circle cx="170" cy="135" r="18" fill="#2563EB" fill-opacity="0.2" stroke="#1E293B" stroke-width="2.5"/>
        <circle cx="240" cy="120" r="22" fill="#10B981" fill-opacity="0.25" stroke="#1E293B" stroke-width="2.5"/>
        <circle cx="310" cy="135" r="18" fill="#2563EB" fill-opacity="0.2" stroke="#1E293B" stroke-width="2.5"/>
        <path d="M135 200 Q170 165 205 200 M200 200 Q240 155 280 200 M275 200 Q310 165 345 200" fill="none" stroke="#1E293B" stroke-width="2.5" stroke-linecap="round"/>
    """),
    "canon_inversion_pre_mortem": ("#DC2626", "#1E293B", """
        <path d="M120 190 L220 95 L260 135 L350 75" fill="none" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>
        <line x1="210" y1="85" x2="230" y2="105" stroke="#DC2626" stroke-width="3.5"/>
        <line x1="230" y1="85" x2="210" y2="105" stroke="#DC2626" stroke-width="3.5"/>
        <circle cx="350" cy="75" r="12" fill="#10B981" fill-opacity="0.3" stroke="#10B981" stroke-width="2.5"/>
    """),
    "canon_lindy_time": ("#B45309", "#1E293B", """
        <rect x="145" y="185" width="190" height="22" rx="4" fill="#F59E0B" fill-opacity="0.2" stroke="#1E293B" stroke-width="2.5"/>
        <rect x="165" y="95" width="24" height="90" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <rect x="228" y="95" width="24" height="90" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <rect x="291" y="95" width="24" height="90" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <polygon points="135,95 240,55 345,95" fill="#F59E0B" fill-opacity="0.25" stroke="#1E293B" stroke-width="2.5"/>
    """),
    "canon_ls_mvp": ("#0D9488", "#F59E0B", """
        <path d="M240 62 C275 95 280 145 262 185 L218 185 C200 145 205 95 240 62 Z" fill="#0D9488" fill-opacity="0.2" stroke="#1E293B" stroke-width="3"/>
        <circle cx="240" cy="118" r="14" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <path d="M225 185 L240 220 L255 185" fill="#F59E0B" fill-opacity="0.5" stroke="#F59E0B" stroke-width="2"/>
    """),
    "canon_ls_validated_learning": ("#2563EB", "#10B981", """
        <rect x="125" y="160" width="38" height="55" rx="4" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <rect x="190" y="130" width="38" height="85" rx="4" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <rect x="255" y="100" width="38" height="115" rx="4" fill="#10B981" fill-opacity="0.35" stroke="#059669" stroke-width="2.5"/>
        <rect x="320" y="70" width="38" height="145" rx="4" fill="#2563EB" fill-opacity="0.3" stroke="#2563EB" stroke-width="2.5"/>
    """),
    "canon_map_not_territory": ("#059669", "#2563EB", """
        <polygon points="120,90 210,70 280,95 360,75 360,195 280,215 210,190 120,210" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <line x1="210" y1="70" x2="210" y2="190" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4 4"/>
        <line x1="280" y1="95" x2="280" y2="215" stroke="#94A3B8" stroke-width="2" stroke-dasharray="4 4"/>
        <path d="M145 165 Q210 110 275 150 T335 125" fill="none" stroke="#059669" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="335" cy="125" r="7" fill="#DC2626"/>
    """),
    "canon_med_premeditatio": ("#475569", "#F59E0B", """
        <path d="M240 65 L325 100 L325 155 C325 195 240 225 240 225 C240 225 155 195 155 155 L155 100 Z" fill="#475569" fill-opacity="0.12" stroke="#1E293B" stroke-width="3"/>
        <path d="M205 145 L230 170 L280 118" fill="none" stroke="#F59E0B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    """),
    "canon_med_view_from_above": ("#1D4ED8", "#F59E0B", """
        <circle cx="240" cy="145" r="70" fill="#1D4ED8" fill-opacity="0.08" stroke="#1E293B" stroke-width="2" stroke-dasharray="6 5"/>
        <circle cx="240" cy="145" r="44" fill="#1D4ED8" fill-opacity="0.14" stroke="#1D4ED8" stroke-width="2"/>
        <circle cx="240" cy="145" r="18" fill="#F59E0B" fill-opacity="0.45" stroke="#1E293B" stroke-width="2.5"/>
    """),
    "canon_mimetic_desire": ("#9333EA", "#F59E0B", """
        <circle cx="170" cy="120" r="24" fill="#9333EA" fill-opacity="0.2" stroke="#1E293B" stroke-width="2.5"/>
        <circle cx="310" cy="120" r="24" fill="#F59E0B" fill-opacity="0.25" stroke="#1E293B" stroke-width="2.5"/>
        <path d="M205 120 L275 120" stroke="#9333EA" stroke-width="3" stroke-dasharray="5 4"/>
        <polygon points="240,180 265,210 215,210" fill="#F59E0B" fill-opacity="0.35" stroke="#1E293B" stroke-width="2.5"/>
    """),
    "canon_nav_accountability": ("#0F766E", "#F59E0B", """
        <rect x="145" y="75" width="190" height="135" rx="12" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <circle cx="240" cy="125" r="22" fill="#0F766E" fill-opacity="0.2" stroke="#0F766E" stroke-width="2.5"/>
        <path d="M185 178 Q240 155 295 178" fill="none" stroke="#F59E0B" stroke-width="3.5" stroke-linecap="round"/>
    """),
    "canon_nav_judgment": ("#1E293B", "#F59E0B", """
        <line x1="150" y1="195" x2="330" y2="195" stroke="#1E293B" stroke-width="3"/>
        <polygon points="240,195 225,165 255,165" fill="#1E293B"/>
        <line x1="145" y1="135" x2="335" y2="115" stroke="#1E293B" stroke-width="3"/>
        <circle cx="165" cy="118" r="18" fill="#CBD5E1" stroke="#1E293B" stroke-width="2"/>
        <polygon points="315,75 338,112 292,112" fill="#F59E0B" fill-opacity="0.55" stroke="#B45309" stroke-width="2.5"/>
    """),
    "canon_pareto_80_20": ("#2563EB", "#F59E0B", """
        <rect x="135" y="75" width="44" height="140" rx="6" fill="#F59E0B" fill-opacity="0.45" stroke="#B45309" stroke-width="2.5"/>
        <rect x="200" y="165" width="38" height="50" rx="6" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <rect x="255" y="180" width="38" height="35" rx="6" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <rect x="310" y="190" width="38" height="25" rx="6" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
    """),
    "canon_parkinsons_law": ("#E11D48", "#2563EB", """
        <circle cx="240" cy="145" r="68" fill="#FFFFFF" stroke="#1E293B" stroke-width="3"/>
        <path d="M240 145 L240 90 A55 55 0 0 1 295 145 Z" fill="#E11D48" fill-opacity="0.3" stroke="#E11D48" stroke-width="2"/>
        <circle cx="240" cy="145" r="6" fill="#1E293B"/>
    """),
    "canon_pom_enough": ("#059669", "#F59E0B", """
        <line x1="120" y1="185" x2="360" y2="185" stroke="#1E293B" stroke-width="2.5"/>
        <line x1="295" y1="80" x2="295" y2="185" stroke="#059669" stroke-width="3.5" stroke-dasharray="6 4"/>
        <circle cx="295" cy="100" r="16" fill="#059669" fill-opacity="0.3" stroke="#059669" stroke-width="2.5"/>
        <path d="M135 170 Q215 110 295 100" fill="none" stroke="#F59E0B" stroke-width="3.5"/>
    """),
    "canon_pom_room_for_error": ("#0D9488", "#1E293B", """
        <rect x="135" y="105" width="210" height="90" rx="10" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <rect x="155" y="125" width="110" height="50" rx="6" fill="#0D9488" fill-opacity="0.25" stroke="#0D9488" stroke-width="2"/>
        <rect x="275" y="125" width="50" height="50" rx="6" fill="#F59E0B" fill-opacity="0.3" stroke="#F59E0B" stroke-width="2" stroke-dasharray="4 3"/>
    """),
    "canon_pom_tail_events": ("#7C3AED", "#F59E0B", """
        <path d="M110 205 L260 200 Q310 195 335 135 T365 65" fill="none" stroke="#7C3AED" stroke-width="4" stroke-linecap="round"/>
        <circle cx="365" cy="65" r="11" fill="#F59E0B" stroke="#1E293B" stroke-width="2.5"/>
        <circle cx="150" cy="203" r="5" fill="#94A3B8"/>
        <circle cx="195" cy="202" r="5" fill="#94A3B8"/>
        <circle cx="240" cy="200" r="5" fill="#94A3B8"/>
    """),
    "canon_pom_time_freedom": ("#059669", "#2563EB", """
        <circle cx="240" cy="145" r="64" fill="#ECFDF5" stroke="#059669" stroke-width="3"/>
        <line x1="240" y1="145" x2="240" y2="100" stroke="#1E293B" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="240" y1="145" x2="275" y2="160" stroke="#059669" stroke-width="3" stroke-linecap="round"/>
        <path d="M318 100 L355 75 L342 115 Z" fill="#F59E0B" fill-opacity="0.5"/>
    """),
    "canon_steelmanning": ("#334155", "#2563EB", """
        <rect x="135" y="95" width="90" height="90" rx="14" fill="#2563EB" fill-opacity="0.18" stroke="#1E293B" stroke-width="3"/>
        <rect x="255" y="95" width="90" height="90" rx="14" fill="#F59E0B" fill-opacity="0.18" stroke="#1E293B" stroke-width="3"/>
        <path d="M225 140 L255 140" stroke="#1E293B" stroke-width="3"/>
    """),
    "canon_syw_process": ("#EA580C", "#2563EB", """
        <rect x="125" y="100" width="66" height="86" rx="8" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
        <rect x="207" y="88" width="66" height="98" rx="8" fill="#FED7AA" stroke="#EA580C" stroke-width="2.5"/>
        <rect x="289" y="76" width="66" height="110" rx="8" fill="#DBEAFE" stroke="#2563EB" stroke-width="2.5"/>
    """),
    "canon_tfs_anchoring": ("#1D4ED8", "#64748B", """
        <line x1="240" y1="68" x2="240" y2="185" stroke="#1E293B" stroke-width="3.5"/>
        <circle cx="240" cy="78" r="12" fill="none" stroke="#1E293B" stroke-width="3"/>
        <path d="M185 155 Q240 218 295 155" fill="none" stroke="#1D4ED8" stroke-width="4" stroke-linecap="round"/>
        <line x1="210" y1="120" x2="270" y2="120" stroke="#1E293B" stroke-width="3"/>
    """),
    "canon_tfs_planning_fallacy": ("#D97706", "#2563EB", """
        <rect x="125" y="110" width="95" height="32" rx="6" fill="#10B981" fill-opacity="0.3" stroke="#059669" stroke-width="2.5"/>
        <rect x="125" y="160" width="235" height="32" rx="6" fill="#D97706" fill-opacity="0.3" stroke="#B45309" stroke-width="2.5"/>
    """),
    "canon_tfs_wysiati": ("#4F46E5", "#94A3B8", """
        <rect x="135" y="85" width="210" height="120" rx="10" fill="#CBD5E1" fill-opacity="0.3" stroke="#94A3B8" stroke-width="2" stroke-dasharray="6 4"/>
        <circle cx="215" cy="145" r="42" fill="#FFFFFF" stroke="#4F46E5" stroke-width="3.5"/>
        <circle cx="215" cy="145" r="14" fill="#4F46E5" fill-opacity="0.3"/>
    """),
    "canon_zto_contrarian": ("#0F172A", "#F59E0B", """
        <circle cx="150" cy="145" r="16" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <circle cx="195" cy="145" r="16" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <circle cx="240" cy="145" r="16" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
        <circle cx="330" cy="100" r="26" fill="#F59E0B" fill-opacity="0.4" stroke="#0F172A" stroke-width="3"/>
    """),
    "canon_zto_distribution": ("#2563EB", "#10B981", """
        <circle cx="155" cy="145" r="24" fill="#2563EB" fill-opacity="0.25" stroke="#1E293B" stroke-width="2.5"/>
        <line x1="179" y1="145" x2="295" y2="95" stroke="#10B981" stroke-width="3"/>
        <line x1="179" y1="145" x2="295" y2="145" stroke="#10B981" stroke-width="3"/>
        <line x1="179" y1="145" x2="295" y2="195" stroke="#10B981" stroke-width="3"/>
        <circle cx="315" cy="95" r="14" fill="#F59E0B" fill-opacity="0.4" stroke="#1E293B" stroke-width="2"/>
        <circle cx="315" cy="145" r="14" fill="#F59E0B" fill-opacity="0.4" stroke="#1E293B" stroke-width="2"/>
        <circle cx="315" cy="195" r="14" fill="#F59E0B" fill-opacity="0.4" stroke="#1E293B" stroke-width="2"/>
    """),
    "canon_zto_monopoly": ("#7C3AED", "#F59E0B", """
        <circle cx="240" cy="145" r="70" fill="#7C3AED" fill-opacity="0.1" stroke="#7C3AED" stroke-width="2.5"/>
        <polygon points="210,165 215,120 240,142 265,120 270,165" fill="#F59E0B" fill-opacity="0.45" stroke="#1E293B" stroke-width="2.5" stroke-linejoin="round"/>
    """),
}


def build_svg(c1: str, c2: str, body: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 280" width="480" height="280">'
        '<rect width="480" height="280" fill="#FAF8F5"/>'
        f'<circle cx="420" cy="48" r="72" fill="{c1}" fill-opacity="0.06"/>'
        f'<circle cx="64" cy="238" r="60" fill="{c2}" fill-opacity="0.07"/>'
        f'{body}'
        '</svg>'
    )


def main():
    CARDS_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    rows = conn.execute("SELECT id, topic FROM ideas WHERE id LIKE 'canon_%' ORDER BY id").fetchall()

    jpg_count = 0
    svg_count = 0
    for cid, topic in rows:
        jpg_path = CARDS_DIR / f"{cid}.jpg"
        if jpg_path.exists():
            url = f"/static/images/cards/{cid}.jpg"
            jpg_count += 1
        else:
            svg_path = CARDS_DIR / f"{cid}.svg"
            c1, c2, body = CARD_MOTIFS.get(
                cid,
                ("#2563EB", "#F59E0B", '<circle cx="240" cy="140" r="54" fill="#2563EB" fill-opacity="0.18" stroke="#1E293B" stroke-width="3"/>'),
            )
            svg_path.write_text(build_svg(c1, c2, body), encoding="utf-8")
            url = f"/static/images/cards/{cid}.svg"
            svg_count += 1

        conn.execute("UPDATE ideas SET illustration_url = ? WHERE id = ?", (url, cid))

    conn.commit()
    distinct = conn.execute("SELECT COUNT(DISTINCT illustration_url) FROM ideas WHERE id LIKE 'canon_%'").fetchone()[0]
    total_distinct = conn.execute("SELECT COUNT(DISTINCT illustration_url) FROM ideas").fetchone()[0]
    total_ideas = conn.execute("SELECT COUNT(*) FROM ideas").fetchone()[0]
    conn.close()
    print(f"[OK] Assigned {jpg_count} bespoke JPEGs + {svg_count} bespoke SVGs -> {distinct}/42 distinct canon images (overall {total_distinct}/{total_ideas} distinct).")


if __name__ == "__main__":
    main()
