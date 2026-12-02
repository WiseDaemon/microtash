from fastapi import APIRouter, HTTPException, Response, Depends
from fastapi.responses import HTMLResponse
from typing import Dict, Any
from app import database
from app.auth import get_current_user

router = APIRouter(tags=["Google Play Compliance & Privacy"])

@router.delete("/api/user/account")
@router.post("/api/user/delete-account")
async def delete_user_account(response: Response, user: Dict[str, Any] = Depends(get_current_user)):
    """
    Google Play Policy Mandatory Endpoint:
    Allows an authenticated user to request complete deletion of their account,
    sessions, personal stashes, and subscriptions from the system.
    """
    try:
        user_id = user["id"]
        conn = database.get_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM user_sessions WHERE user_id = ?;", (user_id,))
        cursor.execute("DELETE FROM stashes WHERE owner_user_id = ?;", (user_id,))
        cursor.execute("DELETE FROM substack_subscriptions WHERE user_id = ?;", (user_id,))
        cursor.execute("DELETE FROM substack_comments WHERE user_id = ?;", (user_id,))
        cursor.execute("DELETE FROM users WHERE id = ?;", (user_id,))
        conn.commit()
        conn.close()
        response.delete_cookie(key="microstash_session")
        return {
            "status": "ok",
            "message": "Your account, sessions, and personal data have been purged in compliance with Google Play Store data safety guidelines."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to purge account data: {str(e)}")

@router.get("/privacy", response_class=HTMLResponse)
def privacy_policy():
    """Google Play mandatory public privacy policy webpage."""
    return """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Privacy Policy — Microstash</title>
    <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
</head>
<body class="bg-gray-900 text-gray-100 min-h-screen py-12 px-6 max-w-4xl mx-auto">
    <h1 class="text-3xl font-extrabold text-emerald-400 mb-6">Microstash Privacy Policy</h1>
    <p class="text-sm text-gray-400 mb-8">Effective Date: November 2026</p>
    
    <section class="space-y-6 text-gray-300 leading-relaxed">
        <div>
            <h2 class="text-xl font-bold text-white mb-2">1. Overview</h2>
            <p>Microstash ("we", "our", or "the App") is dedicated to cognitive excellence and respect for user sovereignty. We do not sell your personal data or track you across third-party websites.</p>
        </div>
        <div>
            <h2 class="text-xl font-bold text-white mb-2">2. Information We Collect</h2>
            <p>Microstash collects minimal information necessary to deliver our active recall service: anonymous usage telemetry, locally stored learning cards, Leitner review timestamps, and user-generated collections.</p>
        </div>
        <div>
            <h2 class="text-xl font-bold text-white mb-2">3. Google Play Data Safety & Third-Party Processors</h2>
            <p>Audio playback is generated using Microsoft Edge Neural TTS or on-device synthesis. AI queries are processed through Google Gemini API or NVIDIA NIM. We do not transmit personally identifiable information (PII) to ad networks.</p>
        </div>
        <div>
            <h2 class="text-xl font-bold text-white mb-2">4. User Rights & Account Deletion</h2>
            <p>In full compliance with Google Play Store Developer Guidelines, users have the absolute right to purge all account data, bookmark history, and streaks at any time within the app settings or via our automated API endpoint <code>/api/user/delete-account</code>.</p>
        </div>
        <div>
            <h2 class="text-xl font-bold text-white mb-2">5. Contact Us</h2>
            <p>If you have questions regarding this Privacy Policy, please reach out via GitHub: <a class="text-emerald-400 underline" href="https://github.com/WiseDaemon/microtash">WiseDaemon/microtash</a>.</p>
        </div>
    </section>
</body>
</html>"""

@router.get("/terms", response_class=HTMLResponse)
def terms_of_service():
    """Terms of Service."""
    return """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Terms of Service — Microstash</title>
    <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
</head>
<body class="bg-gray-900 text-gray-100 min-h-screen py-12 px-6 max-w-4xl mx-auto">
    <h1 class="text-3xl font-extrabold text-indigo-400 mb-6">Microstash Terms of Service</h1>
    <p class="text-sm text-gray-400 mb-8">Effective Date: November 2026</p>
    <div class="space-y-4 text-gray-300 leading-relaxed">
        <p>By accessing or using Microstash, you agree to utilize the platform for personal learning, cognitive training, and intellectual growth.</p>
        <p>Mental models, summaries, and AI syntheses provided within Microstash are for educational purposes and do not constitute formal legal, financial, or medical advice.</p>
    </div>
</body>
</html>"""
