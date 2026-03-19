from __future__ import annotations

from typing import Dict, Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.core.security import create_access_token
from app.models.user import UserResponse
from app.services import auth_service

router = APIRouter()


class GoogleAuthRequest(BaseModel):
    code: str
    redirect_uri: str


class AuthResponse(BaseModel):
    token: str
    user: UserResponse


@router.post("/google", response_model=AuthResponse)
async def google_login(body: GoogleAuthRequest) -> AuthResponse:
    """Exchange a Google authorization code for an app JWT and user info."""
    try:
        user_info, tokens = await auth_service.exchange_google_code(
            code=body.code,
            redirect_uri=body.redirect_uri,
        )
    except Exception as exc:
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Google auth exchange failed: {exc}",
        )

    # Upsert user in DB (stores tokens, returns user doc with string _id)
    user_doc = await auth_service.upsert_user(user_info, tokens)

    # Check if the user already has email accounts set up
    db = get_db()
    email_account_count = await db.email_accounts.count_documents(
        {"user_id": user_doc["_id"]}
    )

    # Create JWT with sub = google_id
    jwt_token = create_access_token({"sub": user_doc["google_id"]})

    user_response = UserResponse(
        id=user_doc["_id"],
        google_id=user_doc["google_id"],
        email=user_doc["email"],
        name=user_doc["name"],
        picture=user_doc.get("picture"),
        has_email_setup=email_account_count > 0,
    )

    return AuthResponse(token=jwt_token, user=user_response)


@router.get("/me", response_model=UserResponse)
async def get_me(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> UserResponse:
    """Return the currently authenticated user's profile."""
    db = get_db()
    email_account_count = await db.email_accounts.count_documents(
        {"user_id": current_user["_id"]}
    )

    return UserResponse(
        id=current_user["_id"],
        google_id=current_user["google_id"],
        email=current_user["email"],
        name=current_user["name"],
        picture=current_user.get("picture"),
        has_email_setup=email_account_count > 0,
    )
