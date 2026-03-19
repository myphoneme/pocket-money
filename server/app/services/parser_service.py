from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Dict, Optional

from app.services.template_service import strip_html


# Date format strings to attempt when normalizing dates
_DATE_FORMATS = [
    # dd/mm/yyyy variants
    "%d/%m/%Y %I:%M:%S %p",
    "%d/%m/%Y %H:%M:%S",
    "%d/%m/%Y %I:%M %p",
    "%d/%m/%Y %H:%M",
    "%d/%m/%Y",
    # dd-mm-yyyy variants
    "%d-%m-%Y %I:%M:%S %p",
    "%d-%m-%Y %H:%M:%S",
    "%d-%m-%Y %I:%M %p",
    "%d-%m-%Y %H:%M",
    "%d-%m-%Y",
    # dd Mon yyyy variants (e.g. 07 Mar 2026)
    "%d %b %Y %I:%M:%S %p",
    "%d %b %Y %H:%M:%S",
    "%d %b %Y %I:%M %p",
    "%d %b %Y %H:%M",
    "%d %b %Y",
    "%d-%b-%Y %I:%M:%S %p",
    "%d-%b-%Y %H:%M:%S",
    "%d-%b-%Y %I:%M %p",
    "%d-%b-%Y %H:%M",
    "%d-%b-%Y",
    "%d %B %Y",
    "%d-%B-%Y",
    # Mon dd, yyyy variants (e.g. Mar 07, 2026)
    "%b %d, %Y %I:%M:%S %p",
    "%b %d, %Y %H:%M:%S",
    "%b %d, %Y %I:%M %p",
    "%b %d, %Y %H:%M",
    "%b %d, %Y",
    "%B %d, %Y %H:%M:%S",
    "%B %d, %Y %H:%M",
    "%B %d, %Y",
    # ISO / yyyy-mm-dd variants
    "%Y-%m-%d %H:%M:%S",
    "%Y-%m-%d %H:%M",
    "%Y-%m-%d",
    # Short year / US variants
    "%d/%m/%y",
    "%d-%m-%y",
    "%m/%d/%Y",
]


def parse_email(body: str, template: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Strip HTML from body, apply the template regex, and extract all fields.

    Args:
        body: Raw email body (may contain HTML).
        template: Dict with at least a 'raw_pattern' key containing the regex template.

    Returns:
        A dict of extracted and normalised fields, or None if the template
        did not match.
    """
    plain = strip_html(body)
    raw_pattern = template.get("raw_pattern", "")
    if not raw_pattern:
        return None

    try:
        match = re.search(raw_pattern, plain, re.IGNORECASE | re.DOTALL)
    except re.error:
        return None

    if not match:
        return None

    raw_fields = {k: (v.strip() if v else v) for k, v in match.groupdict().items()}

    # Build a normalised result
    result: Dict[str, Any] = {}

    for key, value in raw_fields.items():
        if value is None:
            result[key] = None
            continue

        base_key = re.sub(r'_\d+$', '', key)  # strip trailing _N suffix

        if base_key in ("amount", "net_balance", "opening_balance", "available_limit"):
            result[key] = normalize_amount(value)
        elif base_key in ("date", "date_time"):
            result[key] = normalize_date(value)
        elif base_key == "type":
            result[key] = detect_transaction_type(value)
        else:
            result[key] = value

    # If no explicit 'type' field was captured, try to detect from the full text
    type_keys = [k for k in result if re.sub(r'_\d+$', '', k) == "type"]
    if not type_keys:
        result["type"] = detect_transaction_type(plain)

    return result


def normalize_amount(amount_str: str) -> Optional[float]:
    """Remove currency symbols (Rs, INR, currency sign) and commas, return float.

    Returns None if the string cannot be parsed into a number.
    """
    if not amount_str:
        return None

    # Remove currency prefixes and symbols
    cleaned = re.sub(r'(?:Rs\.?\s*|INR\s*|₹\s*)', '', amount_str, flags=re.IGNORECASE)
    # Remove commas used as thousand separators
    cleaned = cleaned.replace(',', '').strip()

    try:
        return float(cleaned)
    except (ValueError, TypeError):
        return None


def normalize_date(date_str: str) -> Optional[datetime]:
    """Try multiple date format strings and return a datetime, or None.

    Handles separators like "at" between date and time
    (e.g. "Mar 07, 2026 at 12:15:05" → "Mar 07, 2026 12:15:05").
    """
    if not date_str:
        return None

    # Normalise common separators: " at ", "T" (ISO), multiple spaces
    cleaned = re.sub(r'\s+at\s+', ' ', date_str.strip(), flags=re.IGNORECASE)
    cleaned = cleaned.replace('T', ' ')  # ISO 8601: 2026-03-07T12:15:05
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()

    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(cleaned, fmt)
        except ValueError:
            continue

    return None


def detect_transaction_type(text: str) -> str:
    """Look for debit/credit keywords in text and return 'debit' or 'credit'.

    Defaults to 'debit' if neither is found (most bank alerts are debit alerts).
    """
    if not text:
        return "debit"

    lower = text.lower()

    # Check for credit-related keywords first (order matters for messages
    # that may contain both words, e.g. "credited to your account")
    credit_patterns = [
        r'\bcredited\b',
        r'\bcredit\b',
        r'\breceived\b',
        r'\bincoming\b',
        r'\bdeposit\b',
    ]
    debit_patterns = [
        r'\bdebited\b',
        r'\bdebit\b',
        r'\bspent\b',
        r'\bpurchase\b',
        r'\bwithdr(?:awn|awal)\b',
        r'\bpaid\b',
        r'\bsent\b',
    ]

    # Count matches for each type to handle ambiguity
    credit_count = sum(1 for p in credit_patterns if re.search(p, lower))
    debit_count = sum(1 for p in debit_patterns if re.search(p, lower))

    if credit_count > debit_count:
        return "credit"
    if debit_count > 0:
        return "debit"

    # Default
    return "debit"
