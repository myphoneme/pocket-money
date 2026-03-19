from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple

import httpx

from app.core.config import settings
from app.core.database import get_db

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"


async def exchange_google_code(
    code: str, redirect_uri: str
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Exchange a Google authorization code for tokens, then fetch user info.

    Returns a tuple of (user_info dict, tokens dict).
    """
    async with httpx.AsyncClient() as client:
        # Exchange auth code for tokens
        token_response = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        if token_response.status_code != 200:
            print(f"[AUTH] Google token error {token_response.status_code}: {token_response.text}")
            print(f"[AUTH] redirect_uri used: {redirect_uri}")
            print(f"[AUTH] client_id used: {settings.google_client_id[:20]}...")
            token_response.raise_for_status()
        tokens = token_response.json()

        # Fetch user info using the access token
        userinfo_response = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {tokens['access_token']}"},
        )
        userinfo_response.raise_for_status()
        user_info = userinfo_response.json()

    return user_info, tokens


async def upsert_user(
    user_info: Dict[str, Any], tokens: Dict[str, Any]
) -> Dict[str, Any]:
    """Upsert a user in MongoDB with their Google tokens.

    Returns the user document (with string _id).
    """
    db = get_db()

    now = datetime.now(timezone.utc)
    # Build the fields to set on every login
    update_fields: Dict[str, Any] = {
        "email": user_info.get("email", ""),
        "name": user_info.get("name", ""),
        "picture": user_info.get("picture"),
        "google_access_token": tokens.get("access_token"),
        "updated_at": now,
    }

    # Google only returns a refresh_token on the first consent; only overwrite
    # if we actually received one.
    if tokens.get("refresh_token"):
        update_fields["google_refresh_token"] = tokens["refresh_token"]

    # Store expiry info if present
    if tokens.get("expires_in"):
        from datetime import timedelta

        expiry = now + timedelta(seconds=int(tokens["expires_in"]))
        update_fields["token_expiry"] = expiry.isoformat()

    result = await db.users.find_one_and_update(
        {"google_id": user_info["id"]},
        {
            "$set": update_fields,
            "$setOnInsert": {
                "google_id": user_info["id"],
                "created_at": now,
            },
        },
        upsert=True,
        return_document=True,  # motor uses return_document instead of ReturnDocument
    )

    # Normalize _id to string for downstream consumers
    if result:
        result["_id"] = str(result["_id"])

    return result
