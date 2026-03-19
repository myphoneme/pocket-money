from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query

from app.core.dependencies import get_current_user
from app.models.analytics import AnalyticsResponse
from app.models.transaction import (
    TransactionFilters,
    TransactionResponse,
    TransactionSummary,
)
from app.services import account_master_service, transaction_service

router = APIRouter()


@router.get("/")
async def list_transactions(
    current_user: Dict[str, Any] = Depends(get_current_user),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    bank_name: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    email_account_id: Optional[str] = Query(None),
    account_no: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
) -> Dict[str, Any]:
    """Return a paginated list of the current user's transactions."""
    filters = TransactionFilters(
        start_date=start_date,
        end_date=end_date,
        bank_name=bank_name,
        type=type,
        category=category,
        email_account_id=email_account_id,
        account_no=account_no,
        page=page,
        per_page=per_page,
    )

    transactions, total = await transaction_service.get_transactions(
        user_id=str(current_user["_id"]),
        filters=filters.dict(),
    )

    # Enrich transactions with account nicknames
    nickname_map = await account_master_service.get_nickname_map(
        str(current_user["_id"])
    )
    for tx in transactions:
        acct = tx.get("account_no")
        if acct and acct in nickname_map:
            tx["account_nickname"] = nickname_map[acct]

    return {
        "transactions": transactions,
        "total": total,
        "page": page,
        "per_page": per_page,
    }


@router.get("/summary")
async def get_summary(
    current_user: Dict[str, Any] = Depends(get_current_user),
    email_account_id: Optional[str] = Query(None),
) -> Dict[str, Any]:
    """Return transaction summaries, optionally filtered by email account."""
    summaries = await transaction_service.get_summary(
        user_id=str(current_user["_id"]),
        email_account_id=email_account_id,
    )

    return {"summaries": summaries}


@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> AnalyticsResponse:
    """Return analytics: category breakdown, monthly trends, top merchants."""
    analytics = await transaction_service.get_analytics(
        user_id=str(current_user["_id"]),
    )

    return analytics
