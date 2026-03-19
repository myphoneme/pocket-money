from __future__ import annotations
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from bson import ObjectId
from app.core.database import get_db

async def get_all_global_templates() -> List[Dict[str, Any]]:
    """List all global templates."""
    db = get_db()
    cursor = db.global_templates.find().sort("sender", 1)
    templates = []
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        templates.append(doc)
    return templates

async def update_global_template(template_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update or Create a global template."""
    db = get_db()
    now = datetime.now(timezone.utc)
    updates["updated_at"] = now

    if template_id == "new":
        updates["created_at"] = now
        result = await db.global_templates.insert_one(updates)
        inserted = await db.global_templates.find_one({"_id": result.inserted_id})
        if inserted:
            inserted["_id"] = str(inserted["_id"])
        return inserted

    try:
        oid = ObjectId(template_id)
    except Exception:
        return None

    result = await db.global_templates.find_one_and_update(
        {"_id": oid},
        {"$set": updates},
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result

async def delete_global_template(template_id: str) -> bool:
    """Delete a global template."""
    db = get_db()
    result = await db.global_templates.delete_one({"_id": ObjectId(template_id)})
    return result.deleted_count > 0
