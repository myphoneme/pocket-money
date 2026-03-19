from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from pymongo.errors import DuplicateKeyError

from app.core.database import get_db
from app.models.analytics import (
    AccountAnalytics,
    AnalyticsResponse,
    CategoryBreakdown,
    MonthlyTrend,
    TopMerchant,
)
from app.models.transaction import TransactionSummary


async def create_transaction(data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Insert a transaction into the transactions collection.

    Handles duplicate gmail_message_id gracefully by skipping duplicates.
    Returns the inserted document (with stringified _id) or None if it was a
    duplicate.
    """
    db = get_db()
    try:
        result = await db.transactions.insert_one(data)
        data["_id"] = str(result.inserted_id)
        return data
    except DuplicateKeyError:
        # A transaction with this gmail_message_id already exists; skip.
        return None


async def get_transactions(
    user_id: str, filters: Dict[str, Any]
) -> Tuple[List[Dict[str, Any]], int]:
    """Query transactions with filters, pagination, and sorting.

    Supported filter keys:
        - start_date / end_date: date range for date_time
        - bank_name: exact match
        - type: "debit" or "credit"
        - category: exact match
        - email_account_id: exact match
        - page: page number (1-based, default 1)
        - per_page: items per page (default 25)

    Returns a tuple of (list of transaction dicts, total count).
    """
    db = get_db()

    # Always compare as string — transactions are stored with str(user_id)
    query: Dict[str, Any] = {"user_id": str(user_id)}

    # Date range
    date_filter: Dict[str, Any] = {}
    if filters.get("start_date"):
        date_filter["$gte"] = filters["start_date"]
    if filters.get("end_date"):
        date_filter["$lte"] = filters["end_date"]
    if date_filter:
        query["date_time"] = date_filter

    # Exact-match filters
    if filters.get("bank_name"):
        query["bank_name"] = filters["bank_name"]
    if filters.get("type"):
        query["type"] = filters["type"]
    if filters.get("category"):
        query["category"] = filters["category"]
    if filters.get("email_account_id"):
        query["email_account_id"] = filters["email_account_id"]
    if filters.get("account_no"):
        query["account_no"] = filters["account_no"]

    # Pagination
    page = max(int(filters.get("page", 1)), 1)
    per_page = max(int(filters.get("per_page", 25)), 1)
    skip = (page - 1) * per_page

    # Get total count for pagination metadata
    total = await db.transactions.count_documents(query)

    # Fetch the page of results, sorted by date descending
    cursor = (
        db.transactions.find(query)
        .sort("date_time", -1)
        .skip(skip)
        .limit(per_page)
    )
    transactions: List[Dict[str, Any]] = []
    async for doc in cursor:
        # Map MongoDB _id → id (frontend expects 'id')
        doc["id"] = str(doc.pop("_id"))
        transactions.append(doc)

    return transactions, total


async def get_summary(
    user_id: str, email_account_id: Optional[str] = None
) -> List[TransactionSummary]:
    """Aggregate transactions grouped by email_account_id + bank_name.

    For each group, compute total credit, total debit, net, and transaction count.
    """
    db = get_db()

    match_stage: Dict[str, Any] = {"user_id": str(user_id)}
    if email_account_id:
        match_stage["email_account_id"] = email_account_id

    pipeline = [
        {"$match": match_stage},
        {
            "$group": {
                "_id": {
                    "email_account_id": "$email_account_id",
                    "bank_name": "$bank_name",
                },
                "total_credit": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "credit"]}, "$amount", 0]
                    }
                },
                "total_debit": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "debit"]}, "$amount", 0]
                    }
                },
                "count": {"$sum": 1},
            }
        },
        {
            "$project": {
                "_id": 0,
                "account_id": "$_id.email_account_id",
                "bank_name": "$_id.bank_name",
                "total_credit": 1,
                "total_debit": 1,
                "net": {"$subtract": ["$total_credit", "$total_debit"]},
                "count": 1,
            }
        },
    ]

    results: List[TransactionSummary] = []
    async for doc in db.transactions.aggregate(pipeline):
        results.append(
            TransactionSummary(
                account_id=doc.get("account_id"),
                bank_name=doc.get("bank_name"),
                total_credit=doc.get("total_credit", 0),
                total_debit=doc.get("total_debit", 0),
                net=doc.get("net", 0),
                count=doc.get("count", 0),
            )
        )

    return results


async def get_analytics(user_id: str) -> AnalyticsResponse:
    """Run three aggregation pipelines and return an AnalyticsResponse.

    1. Category breakdown: group debit transactions by category, sum amounts.
    2. Monthly trends: group by year-month, sum credit and debit separately.
    3. Top merchants: group by merchant (non-null), sum amounts, top 10.
    """
    db = get_db()
    uid = str(user_id)  # ensure string for consistent comparison

    # ------------------------------------------------------------------
    # Pipeline 1: Category breakdown (debit transactions only)
    # ------------------------------------------------------------------
    category_pipeline = [
        {"$match": {"user_id": uid, "type": "debit"}},
        {
            "$group": {
                "_id": "$category",
                "total": {"$sum": "$amount"},
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"total": -1}},
        {
            "$project": {
                "_id": 0,
                "category": "$_id",
                "total": 1,
                "count": 1,
            }
        },
    ]

    categories: List[CategoryBreakdown] = []
    async for doc in db.transactions.aggregate(category_pipeline):
        categories.append(
            CategoryBreakdown(
                category=doc.get("category", "Other"),
                total=doc.get("total", 0),
                count=doc.get("count", 0),
            )
        )

    # ------------------------------------------------------------------
    # Pipeline 2: Monthly trends
    # ------------------------------------------------------------------
    monthly_pipeline = [
        {"$match": {"user_id": uid}},
        {
            "$group": {
                "_id": {
                    "$dateToString": {"format": "%Y-%m", "date": "$date_time"}
                },
                "credit": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "credit"]}, "$amount", 0]
                    }
                },
                "debit": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "debit"]}, "$amount", 0]
                    }
                },
            }
        },
        {"$sort": {"_id": 1}},
        {
            "$project": {
                "_id": 0,
                "month": "$_id",
                "credit": 1,
                "debit": 1,
            }
        },
    ]

    monthly_trends: List[MonthlyTrend] = []
    async for doc in db.transactions.aggregate(monthly_pipeline):
        monthly_trends.append(
            MonthlyTrend(
                month=doc.get("month", ""),
                credit=doc.get("credit", 0),
                debit=doc.get("debit", 0),
            )
        )

    # ------------------------------------------------------------------
    # Pipeline 3: Top merchants
    # ------------------------------------------------------------------
    merchant_pipeline = [
        {
            "$match": {
                "user_id": uid,
                "merchant": {"$ne": None, "$exists": True},
            }
        },
        {
            "$group": {
                "_id": "$merchant",
                "total": {"$sum": "$amount"},
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"total": -1}},
        {"$limit": 10},
        {
            "$project": {
                "_id": 0,
                "merchant": "$_id",
                "total": 1,
                "count": 1,
            }
        },
    ]

    top_merchants: List[TopMerchant] = []
    async for doc in db.transactions.aggregate(merchant_pipeline):
        top_merchants.append(
            TopMerchant(
                merchant=doc.get("merchant", ""),
                total=doc.get("total", 0),
                count=doc.get("count", 0),
            )
        )

    # ------------------------------------------------------------------
    # Pipeline 4: Per-account breakdown
    # ------------------------------------------------------------------
    account_pipeline = [
        {
            "$match": {
                "user_id": uid,
                "account_no": {"$ne": None, "$exists": True},
            }
        },
        {
            "$group": {
                "_id": "$account_no",
                "total_credit": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "credit"]}, "$amount", 0]
                    }
                },
                "total_debit": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "debit"]}, "$amount", 0]
                    }
                },
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"count": -1}},
        {
            "$project": {
                "_id": 0,
                "account_no": "$_id",
                "total_credit": 1,
                "total_debit": 1,
                "net": {"$subtract": ["$total_credit", "$total_debit"]},
                "count": 1,
            }
        },
    ]

    account_analytics: List[AccountAnalytics] = []
    async for doc in db.transactions.aggregate(account_pipeline):
        account_analytics.append(
            AccountAnalytics(
                account_no=doc.get("account_no", ""),
                total_credit=doc.get("total_credit", 0),
                total_debit=doc.get("total_debit", 0),
                net=doc.get("net", 0),
                count=doc.get("count", 0),
            )
        )

    return AnalyticsResponse(
        categories=categories,
        monthly_trends=monthly_trends,
        top_merchants=top_merchants,
        account_analytics=account_analytics,
    )
