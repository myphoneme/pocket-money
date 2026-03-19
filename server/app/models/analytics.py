from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel


class CategoryBreakdown(BaseModel):
    category: str
    total: float
    count: int


class MonthlyTrend(BaseModel):
    month: str
    credit: float
    debit: float


class TopMerchant(BaseModel):
    merchant: str
    total: float
    count: int


class AccountAnalytics(BaseModel):
    account_no: str                       # was: masked_identifier
    account_name: Optional[str] = None    # was: nickname
    bank_name: Optional[str] = None
    total_credit: float = 0.0
    total_debit: float = 0.0
    net: float = 0.0
    count: int = 0


class AnalyticsResponse(BaseModel):
    categories: List[CategoryBreakdown]
    monthly_trends: List[MonthlyTrend]
    top_merchants: List[TopMerchant]
    account_analytics: List[AccountAnalytics] = []
