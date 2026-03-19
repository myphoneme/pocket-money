from __future__ import annotations
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from bson import ObjectId
from app.core.database import get_db


async def find_or_create_merchant(
    merchant_name: str,
    category_id: Optional[str] = None,
    category_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Upsert a global merchant record (no user_id — shared across all users).

    Stores both category_id (FK) and category_name (denormalised for fast lookup).
    Also writes the backward-compat 'category' field used by category_service.py.
    Merchant name is normalised to lowercase for deduplication but the original
    casing is preserved in 'display_name'.
    """
    db = get_db()
    now = datetime.now(timezone.utc)
    normalized_name = merchant_name.strip().lower()

    set_fields: Dict[str, Any] = {"updated_at": now}
    if category_id:
        set_fields["category_id"] = category_id
    if category_name:
        set_fields["category_name"] = category_name
        set_fields["category"] = category_name  # backward-compat for category_service

    result = await db.merchant_masters.find_one_and_update(
        {"merchant_name": normalized_name},
        {
            "$setOnInsert": {
                "merchant_name": normalized_name,
                "display_name": merchant_name.strip(),
                "created_at": now,
            },
            "$set": set_fields,
        },
        upsert=True,
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


async def get_merchants() -> List[Dict[str, Any]]:
    """List all global merchants (sorted alphabetically)."""
    db = get_db()
    cursor = db.merchant_masters.find({}).sort("merchant_name", 1)
    merchants = []
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        merchants.append(doc)
    return merchants


async def update_merchant(merchant_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update a global merchant."""
    db = get_db()
    updates["updated_at"] = datetime.now(timezone.utc)
    # Keep backward-compat 'category' in sync when category_name changes
    if updates.get("category_name"):
        updates["category"] = updates["category_name"]
    result = await db.merchant_masters.find_one_and_update(
        {"_id": ObjectId(merchant_id)},
        {"$set": updates},
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


async def delete_merchant(merchant_id: str) -> bool:
    """Delete a global merchant."""
    db = get_db()
    result = await db.merchant_masters.delete_one({"_id": ObjectId(merchant_id)})
    return result.deleted_count > 0
