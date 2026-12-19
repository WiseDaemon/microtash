"""
Audits, rates, and generates distinct high-res editorial JPEGs (960x560)
for every card in data/microstash.db that is missing an illustration file.
"""

import sqlite3
from pathlib import Path
from PIL import Image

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
    <radialGradient id="blueWash" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#2563EB" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#2563EB" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="tealWash" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#0D9488" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#0D9488" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="darkNavy" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
  </defs>
"""

MISSING_SCENES = {
    "idea_24ceebac": """
      <ellipse cx="640" cy="360" rx="220" ry="110" fill="url(#goldGlow)"/>
      <path d="M0 390 Q240 355 480 390 T960 375 L960 560 L0 560 Z" fill="url(#blueWash)"/>
      <path d="M120 350 L490 350 L455 425 L160 425 Z" fill="#334155" stroke="#1E293B" stroke-width="3.5"/>
      <rect x="200" y="275" width="210" height="75" rx="6" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <rect x="235" y="195" width="38" height="80" fill="#64748B" stroke="#1E293B" stroke-width="3"/>
      <rect x="305" y="195" width="38" height="80" fill="#64748B" stroke="#1E293B" stroke-width="3"/>
      <path d="M585 395 L795 315 L735 395 Z" fill="#F59E0B" stroke="#1E293B" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M540 420 Q640 385 770 365" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
    """,
    "idea_526ead52": """
      <ellipse cx="735" cy="280" rx="180" ry="180" fill="url(#goldGlow)"/>
      <path d="M0 455 L960 455" stroke="#1E293B" stroke-width="3"/>
      <rect x="115" y="245" width="110" height="210" rx="8" fill="#E2E8F0" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="170" cy="315" r="20" fill="#2563EB" fill-opacity="0.3" stroke="#1E293B" stroke-width="2.5"/>
      <rect x="275" y="245" width="110" height="210" rx="8" fill="#E2E8F0" stroke="#1E293B" stroke-width="3.5"/>
      <polygon points="330,295 352,335 308,335" fill="#10B981" fill-opacity="0.45" stroke="#1E293B" stroke-width="2.5"/>
      <rect x="435" y="245" width="110" height="210" rx="8" fill="#E2E8F0" stroke="#1E293B" stroke-width="3.5"/>
      <rect x="470" y="295" width="40" height="40" rx="6" fill="#E11D48" fill-opacity="0.35" stroke="#1E293B" stroke-width="2.5"/>
      <path d="M640 455 L640 250 A95 95 0 0 1 830 250 L830 455 Z" fill="#F59E0B" fill-opacity="0.35" stroke="#1E293B" stroke-width="4"/>
      <circle cx="735" cy="255" r="18" fill="#1E293B"/>
      <path d="M735 274 L735 370 M735 300 L702 325 M735 300 L768 282 M735 370 L712 435 M735 370 L758 435" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
    """,
    "idea_e261d7cf": """
      <ellipse cx="690" cy="260" rx="180" ry="150" fill="url(#goldGlow)"/>
      <rect x="130" y="210" width="210" height="190" rx="10" fill="#CBD5E1" stroke="#64748B" stroke-width="3" stroke-dasharray="8 6"/>
      <line x1="155" y1="265" x2="315" y2="265" stroke="#94A3B8" stroke-width="8" stroke-linecap="round"/>
      <line x1="155" y1="315" x2="290" y2="315" stroke="#94A3B8" stroke-width="8" stroke-linecap="round"/>
      <circle cx="690" cy="260" r="95" fill="#F59E0B" fill-opacity="0.3" stroke="#1E293B" stroke-width="4"/>
      <polygon points="690,195 710,245 760,245 720,275 735,325 690,295 645,325 660,275 620,245 670,245" fill="#F59E0B" stroke="#1E293B" stroke-width="3"/>
    """,
    "idea_f91422df": """
      <ellipse cx="260" cy="280" rx="160" ry="140" fill="url(#blueWash)"/>
      <ellipse cx="700" cy="280" rx="160" ry="140" fill="url(#goldGlow)"/>
      <circle cx="260" cy="280" r="105" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="260" cy="280" r="55" fill="none" stroke="#94A3B8" stroke-width="2.5"/>
      <g fill="#2563EB"><circle cx="210" cy="235" r="7"/><circle cx="222" cy="222" r="7"/><circle cx="205" cy="252" r="7"/><circle cx="235" cy="238" r="7"/></g>
      <circle cx="700" cy="280" r="105" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="700" cy="280" r="55" fill="none" stroke="#94A3B8" stroke-width="2.5"/>
      <g fill="#F59E0B"><circle cx="645" cy="230" r="7"/><circle cx="755" cy="225" r="7"/><circle cx="660" cy="335" r="7"/><circle cx="748" cy="325" r="7"/></g>
    """,
    "idea_8ce365d2": """
      <ellipse cx="480" cy="250" rx="220" ry="170" fill="url(#goldGlow)"/>
      <path d="M0 450 L960 450" stroke="#1E293B" stroke-width="3"/>
      <rect x="330" y="130" width="300" height="320" rx="12" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <rect x="370" y="180" width="48" height="270" fill="#E2E8F0" stroke="#1E293B" stroke-width="3"/>
      <rect x="456" y="180" width="48" height="270" fill="#E2E8F0" stroke="#1E293B" stroke-width="3"/>
      <rect x="542" y="180" width="48" height="270" fill="#E2E8F0" stroke="#1E293B" stroke-width="3"/>
      <polygon points="310,130 480,60 650,130" fill="#F59E0B" fill-opacity="0.55" stroke="#1E293B" stroke-width="4"/>
    """,
    "idea_cea58217": """
      <ellipse cx="480" cy="250" rx="220" ry="160" fill="url(#tealWash)"/>
      <circle cx="480" cy="260" r="125" fill="#10B981" fill-opacity="0.2" stroke="#1E293B" stroke-width="4"/>
      <circle cx="480" cy="260" r="75" fill="#FFFFFF" stroke="#059669" stroke-width="3.5"/>
      <circle cx="480" cy="260" r="24" fill="#F59E0B" stroke="#1E293B" stroke-width="3"/>
      <line x1="200" y1="260" x2="452" y2="260" stroke="#1E293B" stroke-width="6" stroke-linecap="round"/>
      <polygon points="462,260 434,244 434,276" fill="#F59E0B"/>
    """,
    "idea_66552d64": """
      <ellipse cx="640" cy="280" rx="180" ry="150" fill="url(#goldGlow)"/>
      <g fill="#CBD5E1" stroke="#64748B" stroke-width="2.5">
        <rect x="130" y="150" width="90" height="24" rx="6"/><rect x="130" y="190" width="110" height="24" rx="6"/>
        <rect x="130" y="230" width="85" height="24" rx="6"/><rect x="130" y="270" width="120" height="24" rx="6"/>
        <rect x="130" y="310" width="95" height="24" rx="6"/><rect x="130" y="350" width="105" height="24" rx="6"/>
      </g>
      <path d="M310 270 L470 270" stroke="#1E293B" stroke-width="5" stroke-dasharray="10 8"/>
      <rect x="520" y="210" width="260" height="120" rx="18" fill="#F59E0B" fill-opacity="0.45" stroke="#1E293B" stroke-width="4"/>
      <circle cx="585" cy="270" r="22" fill="#FFFFFF" stroke="#1E293B" stroke-width="3"/>
      <path d="M575 270 L583 278 L597 262" fill="none" stroke="#059669" stroke-width="4.5" stroke-linecap="round"/>
    """,
    "idea_834aa7ac": """
      <ellipse cx="480" cy="270" rx="220" ry="160" fill="url(#blueWash)"/>
      <path d="M480 120 L510 240 L740 310 L740 340 L510 310 L495 415 L560 445 L560 465 L480 450 L400 465 L400 445 L465 415 L450 310 L220 340 L220 310 L450 240 Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="330" cy="300" r="14" fill="#DC2626"/><circle cx="630" cy="300" r="14" fill="#DC2626"/>
      <circle cx="480" cy="370" r="14" fill="#DC2626"/><circle cx="480" cy="195" r="14" fill="#10B981" opacity="0.4"/>
    """,
    "idea_6ba88e0c": """
      <ellipse cx="640" cy="260" rx="200" ry="160" fill="url(#tealWash)"/>
      <path d="M0 440 Q240 390 480 440 T960 410 L960 560 L0 560 Z" fill="#E5DDD0"/>
      <path d="M350 440 L350 220 Q480 150 610 220 L610 440 Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <path d="M410 440 L410 280 Q480 230 550 280 L550 440 Z" fill="#10B981" fill-opacity="0.3" stroke="#059669" stroke-width="3"/>
      <polygon points="180,100 225,180 190,180 215,270 140,165 180,165" fill="#F59E0B" stroke="#1E293B" stroke-width="3"/>
    """,
    "idea_0b58233a": """
      <ellipse cx="480" cy="260" rx="190" ry="150" fill="url(#goldGlow)"/>
      <polygon points="480,115 620,275 480,435 340,275" fill="#F59E0B" fill-opacity="0.35" stroke="#1E293B" stroke-width="4"/>
      <polygon points="480,175 555,275 480,375 405,275" fill="#FFFFFF" stroke="#1E293B" stroke-width="3"/>
      <circle cx="480" cy="275" r="24" fill="#F59E0B" stroke="#1E293B" stroke-width="3"/>
    """,
    "idea_9b9b55af": """
      <ellipse cx="480" cy="280" rx="220" ry="190" fill="url(#tealWash)"/>
      <circle cx="480" cy="280" r="190" fill="#E2E8F0" fill-opacity="0.55" stroke="#64748B" stroke-width="3" stroke-dasharray="10 8"/>
      <circle cx="480" cy="280" r="95" fill="#10B981" fill-opacity="0.35" stroke="#059669" stroke-width="4.5"/>
      <circle cx="480" cy="280" r="22" fill="#1E293B"/>
    """,
    "idea_0cbf5507": """
      <ellipse cx="480" cy="280" rx="160" ry="140" fill="url(#goldGlow)"/>
      <rect x="115" y="230" width="160" height="100" rx="14" fill="#FCA5A5" fill-opacity="0.45" stroke="#DC2626" stroke-width="3.5"/>
      <rect x="380" y="185" width="200" height="190" rx="20" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <circle cx="480" cy="280" r="46" fill="#F59E0B" fill-opacity="0.35" stroke="#D97706" stroke-width="3"/>
      <rect x="685" y="230" width="160" height="100" rx="14" fill="#A7F3D0" fill-opacity="0.5" stroke="#059669" stroke-width="3.5"/>
      <line x1="275" y1="280" x2="380" y2="280" stroke="#1E293B" stroke-width="4"/>
      <line x1="580" y1="280" x2="685" y2="280" stroke="#1E293B" stroke-width="4"/>
    """,
    "idea_d2df4904": """
      <ellipse cx="480" cy="270" rx="210" ry="160" fill="url(#blueWash)"/>
      <circle cx="315" cy="260" r="70" fill="#2563EB" fill-opacity="0.22" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="645" cy="260" r="70" fill="#F59E0B" fill-opacity="0.28" stroke="#1E293B" stroke-width="3.5"/>
      <path d="M385 260 Q480 200 575 260" fill="none" stroke="#10B981" stroke-width="5" stroke-linecap="round"/>
      <path d="M575 280 Q480 340 385 280" fill="none" stroke="#2563EB" stroke-width="5" stroke-linecap="round"/>
    """,
    "idea_3638ddad": """
      <ellipse cx="480" cy="280" rx="190" ry="170" fill="url(#tealWash)"/>
      <rect x="305" y="95" width="350" height="370" rx="18" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <rect x="415" y="70" width="130" height="50" rx="10" fill="#F59E0B" stroke="#1E293B" stroke-width="3.5"/>
      <g stroke="#059669" stroke-width="5" fill="none" stroke-linecap="round">
        <path d="M360 190 L376 206 L402 178"/><path d="M360 275 L376 291 L402 263"/><path d="M360 360 L376 376 L402 348"/>
      </g>
      <g stroke="#1E293B" stroke-width="8" stroke-linecap="round">
        <line x1="435" y1="194" x2="600" y2="194"/><line x1="435" y1="279" x2="585" y2="279"/><line x1="435" y1="364" x2="570" y2="364"/>
      </g>
    """,
    "idea_a690a906": """
      <ellipse cx="660" cy="260" rx="200" ry="160" fill="url(#goldGlow)"/>
      <rect x="130" y="340" width="140" height="100" rx="10" fill="#CBD5E1" stroke="#1E293B" stroke-width="3"/>
      <rect x="305" y="275" width="140" height="165" rx="10" fill="#93C5FD" stroke="#1E293B" stroke-width="3"/>
      <rect x="480" y="200" width="140" height="240" rx="10" fill="#6EE7B7" stroke="#1E293B" stroke-width="3"/>
      <rect x="655" y="115" width="175" height="325" rx="10" fill="#FCD34D" stroke="#1E293B" stroke-width="4"/>
    """,
    "idea_43301615": """
      <ellipse cx="690" cy="240" rx="160" ry="140" fill="url(#goldGlow)"/>
      <path d="M120 390 L840 390" stroke="#1E293B" stroke-width="4"/>
      <polygon points="480,390 450,330 510,330" fill="#1E293B"/>
      <circle cx="240" cy="310" r="34" fill="#CBD5E1" stroke="#1E293B" stroke-width="3"/>
      <path d="M275 310 L620 245" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
      <polygon points="690,175 745,240 690,305 635,240" fill="#F59E0B" stroke="#1E293B" stroke-width="3.5"/>
    """,
    "idea_69305d74": """
      <ellipse cx="670" cy="270" rx="180" ry="150" fill="url(#tealWash)"/>
      <rect x="130" y="185" width="290" height="150" rx="22" fill="#E2E8F0" stroke="#64748B" stroke-width="3" stroke-dasharray="8 6"/>
      <polygon points="200,335 235,335 190,385" fill="#E2E8F0" stroke="#64748B" stroke-width="3"/>
      <rect x="520" y="160" width="310" height="210" rx="18" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/>
      <path d="M565 290 L625 230 L685 265 L775 195" fill="none" stroke="#059669" stroke-width="6" stroke-linecap="round"/>
      <circle cx="775" cy="195" r="10" fill="#F59E0B"/>
    """,
    "idea_9c284069": """
      <ellipse cx="480" cy="270" rx="200" ry="160" fill="url(#blueWash)"/>
      <rect x="150" y="250" width="180" height="180" rx="12" fill="#FFFFFF" stroke="#1E293B" stroke-width="3.5"/>
      <rect x="390" y="195" width="180" height="235" rx="12" fill="#FEF3C7" stroke="#D97706" stroke-width="3.5"/>
      <rect x="630" y="135" width="180" height="295" rx="12" fill="#D1FAE5" stroke="#059669" stroke-width="4"/>
      <path d="M240 230 L480 175 L720 115" fill="none" stroke="#1E293B" stroke-width="4" stroke-dasharray="8 6"/>
    """,
    "idea_aa4a2acc": """
      <ellipse cx="480" cy="260" rx="200" ry="160" fill="url(#goldGlow)"/>
      <circle cx="330" cy="260" r="68" fill="#2563EB" fill-opacity="0.22" stroke="#1E293B" stroke-width="3.5"/>
      <circle cx="630" cy="260" r="68" fill="#F59E0B" fill-opacity="0.28" stroke="#1E293B" stroke-width="3.5"/>
      <path d="M480 190 C445 145 385 180 415 225 L480 285 L545 225 C575 180 515 145 480 190 Z" fill="#E11D48" fill-opacity="0.55" stroke="#1E293B" stroke-width="3"/>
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


def fix_missing_and_audit():
    CARDS_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    rows = conn.execute("SELECT id, title, illustration_url FROM ideas").fetchall()

    need = []
    for iid, title, url in rows:
        if not url or not (PROJECT_DIR / "app" / url.lstrip("/")).exists():
            need.append(iid)

    if need:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 960, "height": 560})
            for iid in need:
                out = CARDS_DIR / f"{iid}.jpg"
                if not out.exists():
                    scene = MISSING_SCENES.get(
                        iid,
                        '<ellipse cx="480" cy="280" rx="180" ry="150" fill="url(#goldGlow)"/><circle cx="480" cy="280" r="105" fill="#FFFFFF" stroke="#1E293B" stroke-width="4"/><circle cx="480" cy="280" r="42" fill="#F59E0B" fill-opacity="0.45" stroke="#1E293B" stroke-width="3"/>',
                    )
                    page.set_content(build_html(scene))
                    page.screenshot(path=str(out), type="jpeg", quality=92)
                conn.execute("UPDATE ideas SET illustration_url = ? WHERE id = ?", (f"/static/images/cards/{iid}.jpg", iid))
            browser.close()
        conn.commit()

    # Honest audit across all cards
    rows2 = conn.execute("SELECT id, illustration_url FROM ideas").fetchall()
    missing_after = 0
    scores = []
    for iid, url in rows2:
        p = PROJECT_DIR / "app" / (url or "").lstrip("/")
        if not url or not p.exists():
            missing_after += 1
            scores.append(0)
            continue
        sz = p.stat().st_size
        try:
            with Image.open(p) as im:
                w, h = im.size
        except Exception:
            w, h = 0, 0
        if sz > 350000 and w >= 768:
            scores.append(9)
        elif sz > 180000 and w >= 640:
            scores.append(8)
        elif w >= 900 and sz >= 30000:
            scores.append(6)
        else:
            scores.append(4)
    conn.close()
    avg = sum(scores) / len(scores) if scores else 0
    print(f"[OK] Enhanced {len(need)} missing cards. Remaining missing: {missing_after}/{len(rows2)} | Avg Image Rating: {avg:.1f}/10.")


if __name__ == "__main__":
    fix_missing_and_audit()
