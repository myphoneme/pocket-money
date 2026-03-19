from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class CategoryMasterInDB(BaseModel):
    """Global category — no user_id. Shared across all users."""
    name: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class CategoryMasterResponse(BaseModel):
    id: str
    name: str


class CategoryMasterCreate(BaseModel):
    name: str
