from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class AccountMasterInDB(BaseModel):
    """Per-user account. Internal DB field names kept unchanged."""
    user_id: str
    masked_identifier: str  # e.g. "XX5000", "XXXXXXXXX641"
    last4: Optional[str] = None
    nickname: Optional[str] = None
    full_account_no: Optional[str] = None
    account_type: Optional[str] = None  # "Credit Card" | "Savings" | "Current"
    bank_name: Optional[str] = None
    opening_balance: float = 0.0
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class AccountMasterResponse(BaseModel):
    """API response — uses new schema field names."""
    id: str
    account_no: str                       # was: masked_identifier
    account_name: Optional[str] = None    # was: nickname
    full_account_no: Optional[str] = None
    typeofaccount: Optional[str] = None   # was: account_type
    bank_name: Optional[str] = None
    opening_balance: float = 0.0


class AccountMasterUpdate(BaseModel):
    """Fields the frontend may update — new schema names."""
    account_name: Optional[str] = None    # maps → nickname in DB
    full_account_no: Optional[str] = None
    typeofaccount: Optional[str] = None   # maps → account_type in DB
    bank_name: Optional[str] = None
    opening_balance: Optional[float] = None


class AccountBalanceResponse(BaseModel):
    account_id: str
    account_no: str                       # was: masked_identifier
    account_name: Optional[str] = None    # was: nickname
    bank_name: Optional[str] = None
    typeofaccount: Optional[str] = None   # was: account_type
    opening_balance: float = 0.0
    total_credit: float = 0.0
    total_debit: float = 0.0
    current_balance: float = 0.0
