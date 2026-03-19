from __future__ import annotations

from typing import Dict, List, Optional

from app.core.database import get_db


# ---------------------------------------------------------------------------
# Category keyword mappings
# ---------------------------------------------------------------------------

CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "Food": [
        "swiggy", "zomato", "dominos", "mcdonalds", "starbucks", "pizza",
        "burger", "restaurant", "cafe", "food", "eat", "dining",
    ],
    "Shopping": [
        "amazon", "flipkart", "myntra", "ajio", "meesho", "shopping",
        "mall", "mart",
    ],
    "Transfer": [
        "upi", "neft", "rtgs", "imps", "transfer", "sent", "received",
    ],
    "Utilities": [
        "electricity", "airtel", "jio", "vodafone", "water", "gas", "bill",
        "recharge", "broadband",
    ],
    "Entertainment": [
        "netflix", "spotify", "hotstar", "prime", "youtube", "movie", "gaming",
    ],
    "Travel": [
        "uber", "ola", "rapido", "irctc", "makemytrip", "goibibo", "flight",
        "train", "hotel",
    ],
    "Healthcare": [
        "apollo", "pharmacy", "hospital", "medical", "health", "doctor",
    ],
    "Education": [
        "udemy", "coursera", "school", "college", "university", "book", "course",
    ],
    "Salary": [
        "salary", "payroll", "wages", "income",
    ],
    "Investment": [
        "zerodha", "groww", "mutual", "fund", "stock", "investment", "dividend",
    ],
}


async def classify_merchant(
    merchant: str, user_id: Optional[str] = None
) -> str:
    """Classify a merchant name into a spending category.

    1. Check global merchant_masters (no user_id — merchants are now global).
       Uses category_name (new schema) falling back to category (old schema).
    2. Check user's custom category_mappings (legacy per-user override).
    3. Fall back to keyword matching.
    4. Default to "Other".
    """
    if not merchant:
        return "Other"

    merchant_lower = merchant.lower().strip()
    db = get_db()

    # ------------------------------------------------------------------
    # 1. Check global merchant_masters — category_name preferred, 'category'
    #    as backward-compat fallback for older documents.
    # ------------------------------------------------------------------
    existing_merchant = await db.merchant_masters.find_one(
        {"merchant_name": merchant_lower}
    )
    if existing_merchant:
        cat = existing_merchant.get("category_name") or existing_merchant.get("category")
        if cat:
            return cat

    if user_id:
        # ------------------------------------------------------------------
        # 2. Check user's custom category_mappings (stored with lowercase key)
        # ------------------------------------------------------------------
        custom_mapping = await db.category_mappings.find_one(
            {"user_id": user_id, "merchant": merchant_lower}
        )
        if custom_mapping and custom_mapping.get("category"):
            return custom_mapping["category"]

    # ------------------------------------------------------------------
    # 3. Match against keyword lists
    # ------------------------------------------------------------------
    for category, keywords in CATEGORY_KEYWORDS.items():
        for keyword in keywords:
            if keyword in merchant_lower:
                return category

    return "Other"
