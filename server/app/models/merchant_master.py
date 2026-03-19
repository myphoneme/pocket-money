from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class MerchantMasterInDB(BaseModel):
    """Global merchant — no user_id. Shared across all users."""
    merchant_name: str           # stored lowercase-normalised
    category_id: Optional[str] = None    # FK → category_masters._id
    category_name: Optional[str] = None  # denormalised for fast lookup
    category: Optional[str] = None       # backward-compat alias for category_service
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class MerchantMasterResponse(BaseModel):
    id: str
    merchant_name: str
    category_id: Optional[str] = None
    category_name: Optional[str] = None


class MerchantMasterCreate(BaseModel):
    merchant_name: str
    category_id: Optional[str] = None
    category_name: Optional[str] = None
