from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.core.database import get_db


async def find_master(
    sender: str, subject_pattern: str
) -> Optional[Dict[str, Any]]:
    """Look up a template master by sender + subject_pattern."""
    db = get_db()
    return await db.template_masters.find_one(
        {"sender": sender, "subject_pattern": subject_pattern}
    )


async def upsert_master(
    sender: str,
    subject_pattern: str,
    template_dict: Dict[str, Any],
    user_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Insert or update a template master.

    Uses find_one_and_update with upsert so concurrent writes are safe.
    """
    db = get_db()
    now = datetime.now(timezone.utc)
    result = await db.template_masters.find_one_and_update(
        {"sender": sender, "subject_pattern": subject_pattern},
        {
            "$set": {
                "template": template_dict,
                "updated_at": now,
            },
            "$setOnInsert": {
                "sender": sender,
                "subject_pattern": subject_pattern,
                "created_by_user_id": user_id,
                "created_at": now,
            },
        },
        upsert=True,
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


async def list_masters_for_headers(
    headers_list: List[Tuple[str, str]],
) -> Dict[Tuple[str, str], Dict[str, Any]]:
    """Batch lookup of template masters for a list of (sender, subject_pattern) tuples.

    Returns a dict mapping (sender, subject_pattern) -> master document.
    """
    db = get_db()
    if not headers_list:
        return {}

    or_conditions = [
        {"sender": sender, "subject_pattern": sp}
        for sender, sp in headers_list
    ]
    cursor = db.template_masters.find({"$or": or_conditions})

    result: Dict[Tuple[str, str], Dict[str, Any]] = {}
    async for doc in cursor:
        key = (doc["sender"], doc["subject_pattern"])
        doc["_id"] = str(doc["_id"])
        result[key] = doc

    return result
