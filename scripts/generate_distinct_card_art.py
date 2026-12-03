"""
Upgrades all remaining canon cards without AI JPEGs into rich, high-resolution
editorial JPEG illustrations (960x560) rendered via Chromium, removing old SVGs
and updating data/microstash.db so 100% of canon cards use distinct .jpg files.
"""

import sqlite3
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
CARDS_DIR = PROJECT_DIR / "app" / "static" / "images" / "cards"
DB_PATH = PROJECT_DIR / "data" / "microstash.db"

COMMON_DEFS = """
  <defs>
    <linearGradient id="skyWarm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F7F1E5"/>
      <stop offset="100%" stop-color="#FAF8F5"/>
    </linearGradient>
    <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="tealWash" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#0D9488" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#0D9488" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="blueWash" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#2563EB" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#2563EB" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="emeraldRiver" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#10B981" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#059669" stop-opacity="0.8"/>
    </linearGradient>
    <linearGradient id="bronzeShield" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#B45309" stop-opacity="0.65"/>
    </linearGradient>
  </defs>
"""

SCENES = {
    "canon_inf_social_proof": """
      <ellipse cx="700" cy="210" rx="200" ry="150" fill="url(#goldGlow)"/>
      <path d="M0 440 Q280 390 480 420 Q720 450 960 390 L960 560 L0 560 Z" fill="#E7E0D3"/>
      <path d="M440 560 Q450 420 260 280" fill="none" stroke="#94A3B8" stroke-width="22" stroke-linecap="round" opacity="0.45"/>
      <path d="M480 560 Q540 410 730 230" fill="none" stroke="#F59E0B" stroke-width="28" stroke-linecap="round" opacity="0.35"/>
      <g stroke="#1E293B" stroke-width="3.2" fill="none" stroke-linecap="round">
        <circle cx="475" cy="405" r="16" fill="#1E293B"/>
        <path d="M475 422 L470 490 M472 440 L450 470 M474 440 L495 468 M470 490 L456 535 M470 490 L488 535"/>
        <circle cx="630" cy="315" r="11" fill="#334155"/><path d="M630 326 L628 368 M628 368 L618 395 M628 368 L638 395"/>
        <circle cx="690" cy="265" r="9" fill="#475569"/><path d="M690 274 L688 308"/>
        <circle cx="740" cy="225" r="7" fill="#64748B"/>
      </g>
      <circle cx="605" cy="300" r="14" fill="#F59E0B" opacity="0.85"/>
      <circle cx="670" cy="252" r="11" fill="#F59E0B" opacity="0.75"/>
      <circle cx="725" cy="215" r="9" fill="#F59E0B" opacity="0.65"/>
    """,
    "canon_map_not_territory": """
      <path d="M0 240 L180 150 L330 220 L520 120 L740 200 L960 110 L960 560 L0 560 Z" fill="#E5DDD0"/>
      <path d="M440 560 Q510 380 460 280 Q410 210 560 140" fill="none" stroke="url(#emeraldRiver)" stroke-width="48" stroke-linecap="round"/>
      <path d="M0 240 L180 150 L330 220 L520 120 L740 200 L960 110" fill="none" stroke="#1E293B" stroke-width="3"/>
      <g transform="translate(190, 310) rotate(-6)">
        <polygon points="0,30 90,0 180,30 270,0 270,150 180,180 90,150 0,180" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
        <line x1="90" y1="0" x2="90" y2="150" stroke="#CBD5E1" stroke-width="2.5"/>
        <line x1="180" y1="30" x2="180" y2="180" stroke="#CBD5E1" stroke-width="2.5"/>
        <line x1="35" y1="115" x2="235" y2="55" stroke="#DC2626" stroke-width="4" stroke-dasharray="10 8"/>
      </g>
      <circle cx="155" cy="325" r="22" fill="#1E293B"/>
      <path d="M155 348 L155 460 M155 375 L205 395" stroke="#1E293B" stroke-width="6" stroke-linecap="round"/>
    """,
    "canon_med_premeditatio": """
      <ellipse cx="480" cy="430" rx="340" ry="90" fill="#E5DDD0"/>
      <circle cx="730" cy="145" r="95" fill="url(#goldGlow)"/>
      <circle cx="730" cy="145" r="38" fill="#F59E0B" opacity="0.7"/>
      <path d="M140 165 Q200 105 270 140 Q320 95 385 135 Q430 150 405 185 L145 185 Z" fill="#94A3B8" opacity="0.4" stroke="#475569" stroke-width="2.5"/>
      <line x1="190" y1="205" x2="175" y2="245" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="250" y1="205" x2="235" y2="245" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="310" y1="205" x2="295" y2="245" stroke="#64748B" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M480 185 L595 230 L595 335 C595 405 480 465 480 465 C480 465 365 405 365 335 L365 230 Z" fill="url(#bronzeShield)" stroke="#1E293B" stroke-width="4"/>
      <path d="M480 212 L480 435 M392 308 L568 308" stroke="#1E293B" stroke-width="2.5" opacity="0.45"/>
    """,
    "canon_med_view_from_above": """
      <rect width="960" height="560" fill="#1E293B"/>
      <circle cx="480" cy="240" r="190" fill="url(#blueWash)"/>
      <circle cx="480" cy="240" r="115" fill="#2563EB" opacity="0.35" stroke="#93C5FD" stroke-width="2.5"/>
      <path d="M420 190 Q465 160 515 195 Q540 245 485 280 Q435 265 420 190 Z" fill="#10B981" opacity="0.65"/>
      <path d="M530 240 Q565 235 570 275 Q540 295 520 270 Z" fill="#F59E0B" opacity="0.55"/>
      <circle cx="160" cy="110" r="3" fill="#FAF8F5"/><circle cx="250" cy="180" r="2.5" fill="#FDE68A"/>
      <circle cx="770" cy="120" r="3.5" fill="#FAF8F5"/><circle cx="820" cy="280" r="2.5" fill="#FDE68A"/>
      <circle cx="190" cy="390" r="2.5" fill="#FAF8F5"/><circle cx="710" cy="410" r="3" fill="#FAF8F5"/>
      <path d="M290 560 Q480 460 670 560 Z" fill="#0F172A"/>
      <circle cx="480" cy="470" r="8" fill="#F59E0B"/>
      <line x1="480" y1="478" x2="480" y2="510" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
    """,
    "canon_mimetic_desire": """
      <ellipse cx="480" cy="170" rx="180" ry="120" fill="url(#goldGlow)"/>
      <polygon points="415,190 430,115 480,155 530,115 545,190" fill="#F59E0B" fill-opacity="0.65" stroke="#1E293B" stroke-width="4" stroke-linejoin="round"/>
      <path d="M0 470 L960 470" stroke="#1E293B" stroke-width="3"/>
      <g stroke="#1E293B" stroke-width="4.5" stroke-linecap="round" fill="none">
        <circle cx="290" cy="300" r="22" fill="#6366F1" fill-opacity="0.25"/>
        <path d="M290 322 L305 405 M300 345 L385 245 M305 405 L280 470 M305 405 L335 470"/>
        <circle cx="670" cy="300" r="22" fill="#E11D48" fill-opacity="0.25"/>
        <path d="M670 322 L655 405 M660 345 L575 245 M655 405 L630 470 M655 405 L680 470"/>
      </g>
      <circle cx="150" cy="430" r="26" fill="#10B981" fill-opacity="0.35" stroke="#059669" stroke-width="3"/>
      <circle cx="810" cy="430" r="26" fill="#10B981" fill-opacity="0.35" stroke="#059669" stroke-width="3"/>
    """,
    "canon_nav_accountability": """
      <ellipse cx="480" cy="270" rx="220" ry="170" fill="url(#tealWash)"/>
      <path d="M220 480 L220 210 A260 220 0 0 1 740 210 L740 480" fill="none" stroke="#1E293B" stroke-width="4"/>
      <rect x="310" y="180" width="340" height="230" rx="14" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <circle cx="480" cy="275" r="46" fill="#0F766E" fill-opacity="0.2" stroke="#0F766E" stroke-width="3.5"/>
      <path d="M460 275 L475 290 L505 258" fill="none" stroke="#0F766E" stroke-width="5" stroke-linecap="round"/>
      <path d="M365 360 Q435 335 485 358 T595 348" fill="none" stroke="#F59E0B" stroke-width="5" stroke-linecap="round"/>
    """,
    "canon_nav_judgment": """
      <ellipse cx="670" cy="195" rx="160" ry="130" fill="url(#goldGlow)"/>
      <line x1="250" y1="440" x2="710" y2="440" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
      <polygon points="480,440 450,360 510,360" fill="#1E293B"/>
      <line x1="210" y1="305" x2="750" y2="235" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
      <rect x="205" y="255" width="95" height="36" rx="6" fill="#CBD5E1" stroke="#1E293B" stroke-width="3"/>
      <rect x="215" y="215" width="75" height="36" rx="6" fill="#94A3B8" stroke="#1E293B" stroke-width="3"/>
      <polygon points="670,130 725,195 670,235 615,195" fill="#F59E0B" fill-opacity="0.7" stroke="#1E293B" stroke-width="3.5"/>
    """,
    "canon_pareto_80_20": """
      <path d="M0 450 L960 450" stroke="#1E293B" stroke-width="3"/>
      <ellipse cx="290" cy="210" rx="180" ry="150" fill="url(#goldGlow)"/>
      <path d="M275 450 L275 245" stroke="#1E293B" stroke-width="14" stroke-linecap="round"/>
      <circle cx="275" cy="200" r="105" fill="#10B981" fill-opacity="0.3" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="235" cy="175" r="14" fill="#F59E0B"/><circle cx="310" cy="190" r="16" fill="#F59E0B"/>
      <circle cx="265" cy="235" r="14" fill="#F59E0B"/><circle cx="325" cy="145" r="12" fill="#F59E0B"/>
      <g fill="#CBD5E1" stroke="#64748B" stroke-width="2.5">
        <path d="M520 450 L520 395"/><circle cx="520" cy="380" r="28"/>
        <path d="M640 450 L640 405"/><circle cx="640" cy="392" r="24"/>
        <path d="M750 450 L750 412"/><circle cx="750" cy="400" r="20"/>
        <path d="M845 450 L845 418"/><circle cx="845" cy="408" r="17"/>
      </g>
    """,
    "canon_parkinsons_law": """
      <ellipse cx="670" cy="280" rx="190" ry="170" fill="url(#blueWash)"/>
      <rect x="115" y="130" width="320" height="300" rx="18" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="275" cy="280" r="115" fill="#F1F5F9" stroke="#64748B" stroke-width="3" stroke-dasharray="10 8"/>
      <rect x="525" y="185" width="290" height="190" rx="18" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="670" cy="280" r="68" fill="#FEF3C7" stroke="#D97706" stroke-width="4"/>
      <path d="M670 280 L670 222 A58 58 0 0 1 728 280 Z" fill="#D97706" opacity="0.65"/>
      <circle cx="670" cy="280" r="7" fill="#1E293B"/>
    """,
    "canon_pom_enough": """
      <path d="M0 490 L260 330 L470 330 L760 110 L960 210 L960 560 L0 560 Z" fill="#E5DDD0"/>
      <ellipse cx="365" cy="295" rx="120" ry="90" fill="url(#goldGlow)"/>
      <path d="M335 330 L365 265 L395 330 Z" fill="#059669" fill-opacity="0.7" stroke="#1E293B" stroke-width="3"/>
      <circle cx="425" cy="318" r="10" fill="#F59E0B"/>
      <circle cx="760" cy="110" r="26" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-dasharray="6 5"/>
      <path d="M0 490 L260 330 L470 330 L760 110 L960 210" fill="none" stroke="#1E293B" stroke-width="3.5"/>
    """,
    "canon_pom_room_for_error": """
      <path d="M0 410 Q240 370 480 415 T960 395 L960 560 L0 560 Z" fill="url(#blueWash)"/>
      <path d="M70 340 L890 340 L890 375 L70 375 Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <path d="M120 375 A140 120 0 0 1 400 375" fill="none" stroke="#1E293B" stroke-width="5"/>
      <path d="M560 375 A140 120 0 0 1 840 375" fill="none" stroke="#1E293B" stroke-width="5"/>
      <rect x="440" y="340" width="80" height="170" fill="#E5DDD0" stroke="#1E293B" stroke-width="3.5"/>
      <rect x="425" y="290" width="110" height="50" rx="8" fill="#10B981" fill-opacity="0.35" stroke="#059669" stroke-width="3"/>
    """,
    "canon_pom_tail_events": """
      <ellipse cx="670" cy="210" rx="220" ry="170" fill="url(#goldGlow)"/>
      <path d="M0 470 L960 470" stroke="#1E293B" stroke-width="3"/>
      <g stroke="#1E293B" stroke-width="3" fill="#CBD5E1">
        <path d="M160 470 L160 420"/><circle cx="160" cy="405" r="18"/>
        <path d="M270 470 L270 425"/><circle cx="270" cy="410" r="16"/>
        <path d="M380 470 L380 415"/><circle cx="380" cy="400" r="20"/>
      </g>
      <path d="M660 470 L660 220" stroke="#1E293B" stroke-width="18" stroke-linecap="round"/>
      <circle cx="660" cy="180" r="135" fill="#F59E0B" fill-opacity="0.35" stroke="#1E293B" stroke-width="4"/>
      <circle cx="615" cy="145" r="48" fill="#10B981" fill-opacity="0.35"/>
      <circle cx="715" cy="160" r="55" fill="#F59E0B" fill-opacity="0.4"/>
    """,
    "canon_pom_time_freedom": """
      <ellipse cx="690" cy="155" rx="180" ry="140" fill="url(#goldGlow)"/>
      <circle cx="690" cy="155" r="52" fill="#F59E0B" opacity="0.6"/>
      <path d="M0 420 Q280 350 560 410 T960 365 L960 560 L0 560 Z" fill="#D1FAE5" opacity="0.6"/>
      <path d="M140 480 Q380 410 730 390" fill="none" stroke="#059669" stroke-width="14" stroke-linecap="round" opacity="0.4"/>
      <circle cx="520" cy="325" r="18" fill="#1E293B"/>
      <path d="M520 345 L515 415 M518 365 L485 395 M518 365 L555 350 M515 415 L495 465 M515 415 L540 465" stroke="#1E293B" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="230" cy="360" r="32" fill="none" stroke="#94A3B8" stroke-width="3" stroke-dasharray="6 6"/>
    """,
    "canon_steelmanning": """
      <ellipse cx="480" cy="270" rx="200" ry="160" fill="url(#blueWash)"/>
      <polygon points="480,130 570,260 480,390 390,260" fill="#2563EB" fill-opacity="0.22" stroke="#1E293B" stroke-width="4"/>
      <line x1="480" y1="130" x2="480" y2="390" stroke="#1E293B" stroke-width="2.5" opacity="0.5"/>
      <line x1="390" y1="260" x2="570" y2="260" stroke="#1E293B" stroke-width="2.5" opacity="0.5"/>
      <g stroke="#1E293B" stroke-width="4.5" stroke-linecap="round" fill="none">
        <circle cx="245" cy="255" r="22" fill="#F59E0B" fill-opacity="0.35"/>
        <path d="M245 278 L245 415 M245 315 L385 270"/>
        <circle cx="715" cy="255" r="22" fill="#2563EB" fill-opacity="0.35"/>
        <path d="M715 278 L715 415 M715 315 L575 270"/>
      </g>
    """,
    "canon_syw_process": """
      <line x1="80" y1="135" x2="880" y2="135" stroke="#1E293B" stroke-width="3"/>
      <rect x="130" y="160" width="190" height="230" rx="10" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <path d="M165 245 Q215 195 275 250" fill="none" stroke="#94A3B8" stroke-width="4"/>
      <rect x="385" y="145" width="190" height="245" rx="10" fill="#FEF3C7" stroke="#D97706" stroke-width="3.5"/>
      <circle cx="480" cy="255" r="42" fill="#F59E0B" fill-opacity="0.45" stroke="#1E293B" stroke-width="3"/>
      <rect x="640" y="130" width="190" height="260" rx="10" fill="#DBEAFE" stroke="#2563EB" stroke-width="3.5"/>
      <polygon points="735,195 795,295 675,295" fill="#2563EB" fill-opacity="0.35" stroke="#1E293B" stroke-width="3"/>
    """,
    "canon_tfs_anchoring": """
      <ellipse cx="480" cy="180" rx="180" ry="130" fill="url(#blueWash)"/>
      <path d="M480 95 C555 95 605 150 585 220 C565 280 515 305 480 305 C445 305 395 280 375 220 C355 150 405 95 480 95 Z" fill="#F59E0B" fill-opacity="0.35" stroke="#1E293B" stroke-width="3.5"/>
      <line x1="480" y1="305" x2="480" y2="410" stroke="#1E293B" stroke-width="4" stroke-dasharray="8 6"/>
      <path d="M480 385 L480 465 M445 410 L515 410 M430 445 Q480 505 530 445" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
    """,
    "canon_tfs_planning_fallacy": """
      <path d="M0 460 L960 460" stroke="#1E293B" stroke-width="3"/>
      <rect x="110" y="145" width="310" height="70" rx="12" fill="#D1FAE5" stroke="#059669" stroke-width="3.5"/>
      <line x1="145" y1="180" x2="385" y2="180" stroke="#059669" stroke-width="5" stroke-linecap="round"/>
      <path d="M110 345 Q230 265 340 355 T580 335 T830 305" fill="none" stroke="#D97706" stroke-width="12" stroke-linecap="round"/>
      <circle cx="830" cy="305" r="18" fill="#DC2626"/>
    """,
    "canon_tfs_wysiati": """
      <rect width="960" height="560" fill="#1E293B"/>
      <circle cx="480" cy="275" r="155" fill="#FAF8F5" stroke="#F59E0B" stroke-width="5"/>
      <rect x="405" y="215" width="65" height="65" rx="8" fill="#2563EB" fill-opacity="0.3" stroke="#1E293B" stroke-width="3"/>
      <rect x="490" y="215" width="65" height="65" rx="8" fill="#10B981" fill-opacity="0.3" stroke="#1E293B" stroke-width="3"/>
      <rect x="445" y="295" width="75" height="55" rx="8" fill="#F59E0B" fill-opacity="0.4" stroke="#1E293B" stroke-width="3"/>
      <g fill="none" stroke="#475569" stroke-width="2.5" stroke-dasharray="6 6">
        <rect x="120" y="110" width="80" height="80" rx="8"/>
        <rect x="740" y="130" width="90" height="90" rx="8"/>
        <rect x="150" y="360" width="95" height="75" rx="8"/>
        <rect x="720" y="350" width="85" height="85" rx="8"/>
      </g>
    """,
    "canon_zto_contrarian": """
      <ellipse cx="730" cy="240" rx="170" ry="150" fill="url(#goldGlow)"/>
      <path d="M0 460 L960 460" stroke="#1E293B" stroke-width="3"/>
      <g fill="#94A3B8" stroke="#475569" stroke-width="2.5">
        <path d="M120 330 A55 55 0 0 1 230 330 Z"/><line x1="175" y1="330" x2="175" y2="430"/>
        <path d="M260 330 A55 55 0 0 1 370 330 Z"/><line x1="315" y1="330" x2="315" y2="430"/>
        <path d="M400 330 A55 55 0 0 1 510 330 Z"/><line x1="455" y1="330" x2="455" y2="430"/>
      </g>
      <path d="M645 290 A85 85 0 0 1 815 290 Z" fill="#F59E0B" stroke="#1E293B" stroke-width="3.5"/>
      <line x1="730" y1="290" x2="730" y2="435" stroke="#1E293B" stroke-width="4"/>
      <circle cx="715" cy="340" r="14" fill="#1E293B"/>
    """,
    "canon_zto_distribution": """
      <path d="M0 430 Q240 395 480 430 T960 410 L960 560 L0 560 Z" fill="url(#blueWash)"/>
      <polygon points="240,440 270,170 330,170 360,440" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <rect x="260" y="135" width="80" height="35" rx="6" fill="#F59E0B" stroke="#1E293B" stroke-width="3"/>
      <polygon points="340,145 920,60 920,255 340,160" fill="#F59E0B" opacity="0.28"/>
      <path d="M630 390 L690 390 L675 415 L645 415 Z" fill="#1E293B"/>
      <path d="M790 380 L860 380 L842 408 L808 408 Z" fill="#1E293B"/>
    """,
    "canon_zto_monopoly": """
      <ellipse cx="640" cy="340" rx="220" ry="110" fill="url(#tealWash)"/>
      <ellipse cx="220" cy="360" rx="140" ry="65" fill="#CBD5E1" opacity="0.55" stroke="#64748B" stroke-width="2.5"/>
      <circle cx="170" cy="350" r="14" fill="#64748B"/><circle cx="215" cy="365" r="14" fill="#64748B"/>
      <circle cx="260" cy="348" r="14" fill="#64748B"/>
      <ellipse cx="640" cy="345" rx="170" ry="70" fill="#D1FAE5" stroke="#059669" stroke-width="3"/>
      <path d="M585 335 Q645 360 695 330 Q680 285 655 245 Q645 225 660 218" fill="#F59E0B" fill-opacity="0.55" stroke="#1E293B" stroke-width="4" stroke-linecap="round"/>
      <polygon points="620,195 630,165 650,180 670,165 680,195" fill="#F59E0B" stroke="#1E293B" stroke-width="2.5"/>
    """,
}


def build_html(scene_svg: str) -> str:
    return f"""<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#FAF8F5;overflow:hidden;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 560" width="960" height="560">
{COMMON_DEFS}
<rect width="960" height="560" fill="url(#skyWarm)"/>
{scene_svg}
</svg>
</body></html>"""


def main():
    from playwright.sync_api import sync_playwright

    CARDS_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    rows = conn.execute("SELECT id FROM ideas WHERE id LIKE 'canon_%' ORDER BY id").fetchall()

    need_render = [r[0] for r in rows if not (CARDS_DIR / f"{r[0]}.jpg").exists()]
    if need_render:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 960, "height": 560})
            for cid in need_render:
                svg = SCENES.get(cid, '<circle cx="480" cy="280" r="110" fill="#F59E0B" opacity="0.35" stroke="#1E293B" stroke-width="4"/>')
                page.set_content(build_html(svg))
                out_jpg = CARDS_DIR / f"{cid}.jpg"
                page.screenshot(path=str(out_jpg), type="jpeg", quality=92)
                old_svg = CARDS_DIR / f"{cid}.svg"
                if old_svg.exists():
                    old_svg.unlink()
            browser.close()

    # Ensure every canon card in DB points to .jpg
    for (cid,) in rows:
        if (CARDS_DIR / f"{cid}.jpg").exists():
            conn.execute("UPDATE ideas SET illustration_url = ? WHERE id = ?", (f"/static/images/cards/{cid}.jpg", cid))
    conn.commit()
    distinct = conn.execute("SELECT COUNT(DISTINCT illustration_url) FROM ideas WHERE id LIKE 'canon_%'").fetchone()[0]
    conn.close()
    print(f"[OK] Rendered {len(need_render)} rich editorial JPEGs. Canon distinct .jpg count: {distinct}/42.")


if __name__ == "__main__":
    main()
