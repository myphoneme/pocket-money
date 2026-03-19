from __future__ import annotations
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from bson import ObjectId
from app.core.database import get_db


async def find_or_create_category(name: str) -> Dict[str, Any]:
    """Find or create a global category by name (no user_id — shared across all users)."""
    db = get_db()
    now = datetime.now(timezone.utc)

    result = await db.category_masters.find_one_and_update(
        {"name": name},
        {
            "$setOnInsert": {
                "name": name,
                "created_at": now,
            },
            "$set": {"updated_at": now},
        },
        upsert=True,
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


async def get_categories() -> List[Dict[str, Any]]:
    """List all global categories (sorted alphabetically)."""
    db = get_db()
    cursor = db.category_masters.find({}).sort("name", 1)
    categories = []
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        categories.append(doc)
    return categories


async def update_category(category_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update a global category."""
    db = get_db()
    updates["updated_at"] = datetime.now(timezone.utc)
    result = await db.category_masters.find_one_and_update(
        {"_id": ObjectId(category_id)},
        {"$set": updates},
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


async def delete_category(category_id: str) -> bool:
    """Delete a global category."""
    db = get_db()
    result = await db.category_masters.delete_one({"_id": ObjectId(category_id)})
    return result.deleted_count > 0
