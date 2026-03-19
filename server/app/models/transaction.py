from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TransactionInDB(BaseModel):
    user_id: str
    email_account_id: str
    gmail_message_id: str
    header_id: int
    date_time: datetime
    bank_name: Optional[str] = None
    account_no: Optional[str] = None
    account_type: Optional[str] = None
    amount: float
    merchant: Optional[str] = None
    type: str  # debit | credit
    category: str = "Other"
    opening_balance: float = 0
    net_balance: float = 0
    raw_email_snippet: Optional[str] = None


class TransactionResponse(BaseModel):
    id: str
    email_account_id: str
    gmail_message_id: str
    date_time: datetime
    bank_name: Optional[str] = None
    account_no: Optional[str] = None
    account_type: Optional[str] = None
    amount: float
    merchant: Optional[str] = None
    type: str
    category: str
    opening_balance: float = 0
    net_balance: float = 0
    raw_email_snippet: Optional[str] = None


class TransactionSummary(BaseModel):
    account_id: Optional[str] = None
    bank_name: Optional[str] = None
    total_credit: float = 0
    total_debit: float = 0
    net: float = 0
    count: int = 0


class TransactionFilters(BaseModel):
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    bank_name: Optional[str] = None
    type: Optional[str] = None
    category: Optional[str] = None
    email_account_id: Optional[str] = None
    account_no: Optional[str] = None
    page: int = 1
    per_page: int = 25
