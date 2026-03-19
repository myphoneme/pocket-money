from pydantic import BaseModel
from typing import Optional


class UserInDB(BaseModel):
    google_id: str
    email: str
    name: str
    picture: Optional[str] = None
    google_access_token: Optional[str] = None
    google_refresh_token: Optional[str] = None
    token_expiry: Optional[str] = None


class UserResponse(BaseModel):
    id: str
    google_id: str
    email: str
    name: str
    picture: Optional[str] = None
    has_email_setup: bool = False
