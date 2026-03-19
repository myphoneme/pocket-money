from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId

from app.core.database import get_db
from app.models.account_master import AccountBalanceResponse, AccountMasterResponse


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _extract_last4(s: str) -> str:
    """Extract the last 4 digits from any masked account-number format.

    Examples:
        "XX5000"              → "5000"
        "5000"                → "5000"
        "4501721665935000"    → "5000"
        "XXXXXXXXX641"        → "0641"  (pads if fewer than 4 digits)
        "XXXX"                → ""      (no digits → can't normalise)
    """
    digits = re.sub(r"\D", "", s or "")
    return digits[-4:] if len(digits) >= 4 else digits


def _doc_to_response(doc: Dict[str, Any]) -> AccountMasterResponse:
    """Map internal DB document to API response (new field names)."""
    return AccountMasterResponse(
        id=str(doc["_id"]),
        account_no=doc["masked_identifier"],        # new name
        account_name=doc.get("nickname"),            # new name
        full_account_no=doc.get("full_account_no"),
        typeofaccount=doc.get("account_type"),       # new name
        bank_name=doc.get("bank_name"),
        opening_balance=doc.get("opening_balance", 0.0),
    )


# ---------------------------------------------------------------------------
# Service functions
# ---------------------------------------------------------------------------

async def find_or_create_account(
    user_id: str,
    masked_identifier: str,
    bank_name: Optional[str] = None,
    account_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Upsert an account master, deduplicating across masked-number variants.

    "XX5000", "5000", and "4501721665935000" all resolve to the same record
    because we match on the *last-4 digits* of the account number rather than
    the raw masked string.  If the same last-4 appears at a different bank we
    keep them separate by including ``bank_name`` in the filter when it is
    known.

    Returns the document (created or existing) with ``_id`` as a plain string.
    """
    db = get_db()
    now = datetime.now(timezone.utc)

    last4 = _extract_last4(masked_identifier)

    # ── Build the match filter ───────────────────────────────────────────────
    if last4:
        # Normalise across XX5000 / 5000 / full-card-number variants.
        # Include bank_name when available to avoid cross-bank collisions.
        filter_q: Dict[str, Any] = {"user_id": user_id, "last4": last4}
        if bank_name:
            filter_q["bank_name"] = bank_name
    else:
        # No digits found (e.g. letters-only identifier) → fall back to exact match
        filter_q = {"user_id": user_id, "masked_identifier": masked_identifier}

    # ── Fields to update on every hit ────────────────────────────────────────
    set_fields: Dict[str, Any] = {"updated_at": now, "last4": last4}
    if bank_name:
        set_fields["bank_name"] = bank_name
    if account_type:
        set_fields["account_type"] = account_type

    # ── Fields to set only on first INSERT ───────────────────────────────────
    set_on_insert: Dict[str, Any] = {
        "user_id": user_id,
        "masked_identifier": masked_identifier,
        "nickname": None,
        "full_account_no": None,
        "opening_balance": 0.0,
        "created_at": now,
    }

    result = await db.account_masters.find_one_and_update(
        filter_q,
        {"$set": set_fields, "$setOnInsert": set_on_insert},
        upsert=True,
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


async def get_user_accounts(user_id: str) -> List[AccountMasterResponse]:
    """List all account masters for a user."""
    db = get_db()
    cursor = db.account_masters.find({"user_id": user_id}).sort("created_at", 1)
    accounts: List[AccountMasterResponse] = []
    async for doc in cursor:
        accounts.append(_doc_to_response(doc))
    return accounts


async def get_account_by_id(
    user_id: str, account_id: str
) -> Optional[AccountMasterResponse]:
    """Return a single account master."""
    db = get_db()
    try:
        oid = ObjectId(account_id)
    except Exception:
        return None

    doc = await db.account_masters.find_one({"_id": oid, "user_id": user_id})
    if not doc:
        return None

    return _doc_to_response(doc)


async def update_account(
    user_id: str, account_id: str, updates: Dict[str, Any]
) -> Optional[AccountMasterResponse]:
    """Update specific fields on an account master.

    Note: caller must already map new API field names (account_name, typeofaccount)
    to internal DB names (nickname, account_type) before calling this function.
    """
    db = get_db()
    try:
        oid = ObjectId(account_id)
    except Exception:
        return None

    # Only set non-None fields
    set_fields = {k: v for k, v in updates.items() if v is not None}
    set_fields["updated_at"] = datetime.now(timezone.utc)

    await db.account_masters.update_one(
        {"_id": oid, "user_id": user_id},
        {"$set": set_fields},
    )
    return await get_account_by_id(user_id, account_id)


async def get_account_balance(
    user_id: str, account_id: str
) -> Optional[AccountBalanceResponse]:
    """Compute running balance for a single account master."""
    db = get_db()
    try:
        oid = ObjectId(account_id)
    except Exception:
        return None

    doc = await db.account_masters.find_one({"_id": oid, "user_id": user_id})
    if not doc:
        return None

    masked_id = doc["masked_identifier"]
    opening_balance = doc.get("opening_balance", 0.0)

    pipeline = [
        {"$match": {"user_id": user_id, "account_no": masked_id}},
        {
            "$group": {
                "_id": None,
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
            }
        },
    ]

    result = await db.transactions.aggregate(pipeline).to_list(length=1)
    total_credit = result[0]["total_credit"] if result else 0.0
    total_debit = result[0]["total_debit"] if result else 0.0

    return AccountBalanceResponse(
        account_id=account_id,
        account_no=masked_id,                       # new name
        account_name=doc.get("nickname"),            # new name
        bank_name=doc.get("bank_name"),
        typeofaccount=doc.get("account_type"),       # new name
        opening_balance=opening_balance,
        total_credit=total_credit,
        total_debit=total_debit,
        current_balance=opening_balance + total_credit - total_debit,
    )


async def get_all_balances(user_id: str) -> List[AccountBalanceResponse]:
    """Compute running balance for all of a user's accounts."""
    accounts = await get_user_accounts(user_id)
    balances: List[AccountBalanceResponse] = []
    for acc in accounts:
        balance = await get_account_balance(user_id, acc.id)
        if balance:
            balances.append(balance)
    return balances


async def get_nickname_map(user_id: str) -> Dict[str, str]:
    """Return a dict mapping masked_identifier -> nickname for display enrichment."""
    db = get_db()
    cursor = db.account_masters.find(
        {"user_id": user_id, "nickname": {"$ne": None}},
        {"masked_identifier": 1, "nickname": 1},
    )
    result: Dict[str, str] = {}
    async for doc in cursor:
        if doc.get("nickname"):
            result[doc["masked_identifier"]] = doc["nickname"]
    return result


async def delete_account(user_id: str, account_id: str) -> bool:
    """Delete an account master."""
    db = get_db()
    try:
        oid = ObjectId(account_id)
    except Exception:
        return False

    result = await db.account_masters.delete_one({"_id": oid, "user_id": user_id})
    return result.deleted_count > 0
