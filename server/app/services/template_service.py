from __future__ import annotations

import difflib
import re
from typing import Any, Dict, List, Optional, Tuple

from bs4 import BeautifulSoup

from app.models.email_account import Template, TemplateField


# ---------------------------------------------------------------------------
# Regex patterns for classifying dynamic segments
# ---------------------------------------------------------------------------

AMOUNT_PATTERN = r'(?:Rs\.?\s*|INR\s*|₹\s*)[\d,]+\.?\d*|[\d,]{4,}\.?\d*'
DATE_PATTERNS = [
    r'\d{1,2}[/-]\d{1,2}[/-]\d{2,4}',                          # dd/mm/yyyy or dd-mm-yyyy
    r'\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}',  # dd Mon yyyy
    r'\d{1,2}-(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*-\d{2,4}',       # dd-Mon-yyyy
    r'(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}', # Mon dd, yyyy
    r'\d{4}-\d{2}-\d{2}',                                        # yyyy-mm-dd
    r'\d{1,2}/\d{1,2}/\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?',  # with time
    r'\d{1,2}-\d{1,2}-\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?',  # with time
]
ACCOUNT_NO_PATTERN = r'[Xx*]+\d{3,4}'
TYPE_KEYWORDS = r'\b(?:debit|credit|debited|credited)\b'

KNOWN_BANKS = [
    "SBI", "HDFC", "ICICI", "Axis", "Kotak", "PNB", "BOB",
    "IndusInd", "Yes Bank", "Federal", "IDBI", "Canara", "Union",
]
BANK_PATTERN = r'\b(?:' + '|'.join(re.escape(b) for b in KNOWN_BANKS) + r')\b'

MERCHANT_CONTEXT_WORDS = {"at", "to", "towards", "from"}
SKIP_WORDS = {
    "your", "account", "bank", "card", "the", "is", "was", "has", "been",
    "with", "for", "on", "of", "a", "an", "and", "or", "by", "in",
    "transaction", "alert", "dear", "customer", "info", "ref", "no",
}


def strip_html(html: str) -> str:
    """Strip HTML tags and normalize whitespace."""
    soup = BeautifulSoup(html, "html.parser")
    text = soup.get_text(separator=" ")
    # Collapse multiple whitespace characters into a single space
    text = re.sub(r'\s+', ' ', text).strip()
    return text


TIME_PATTERN = r'\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:[APap][Mm])?\b'

# Context keywords that appear in the static text *before* a dynamic segment
AMOUNT_CONTEXT = re.compile(
    r'(?:Rs\.?|INR|₹|\bamount\b|\bamt\b|\bworth\b|\bsum\b|\btotal\b|\bfor\b)\s*$', re.IGNORECASE
)
ACCOUNT_CONTEXT = re.compile(
    r'(?:\baccount\b|\bcard\b|\ba/c\b|\bacct\b|\bac\s*no\b|\bending\b|\bnumber\b)\s*$', re.IGNORECASE
)
DATE_CONTEXT = re.compile(
    r'(?:\bon\b|\bdated\b|\bdate\b|\bdt\b)\s*$', re.IGNORECASE
)
MERCHANT_CONTEXT = re.compile(
    r'(?:\bat\b|\bto\b|\btowards\b|@|\bmerchant\b|\bpayee\b|\bbeneficiary\b|\bpaid\s+to\b)\s*$', re.IGNORECASE
)
TYPE_CONTEXT = re.compile(
    r'(?:\btransaction\b|\btxn\b|\btype\b)\s*$', re.IGNORECASE
)

# ---------------------------------------------------------------------------
# Module-level field capture patterns (shared by template_from_readable
# and generate_readable_template_from_single)
# ---------------------------------------------------------------------------
_FIELD_DATE_PAT = (
    r'(?:'
    r'[\d]{1,4}[\s/\-\.]+[\w]{1,9}[\s/\-\.]+[\d]{2,4}'          # dd-Mon-yyyy, dd/mm/yyyy
    r'|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*'    # Mon dd, yyyy
    r'\s+\d{1,2},?\s+\d{2,4}'
    r')'
    r'(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?'        # optional time
)
_FIELD_BALANCE_PAT = r'(?:Rs\.?\s*|INR\s*|₹\s*)?[\d,]+\.?\d*'

FIELD_PATTERNS: Dict[str, str] = {
    "amount":          r'(?:Rs\.?\s*|INR\s*|₹\s*)?[\d,]+\.?\d*',
    "date":            _FIELD_DATE_PAT,
    "date_time":       _FIELD_DATE_PAT,
    "time":            r'\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?',
    "merchant":        r'.+?',                           # lazy — stopped by following static text
    "account_no":      r'[Xx*]*\d{3,6}',
    "account_type":    r'[A-Za-z][A-Za-z ]*[A-Za-z]',
    "type":            r'(?:debit|credit|debited|credited|spent|received)',
    "bank_name":       r'[A-Za-z\s]+',
    "net_balance":     _FIELD_BALANCE_PAT,
    "opening_balance": _FIELD_BALANCE_PAT,
    "available_limit": _FIELD_BALANCE_PAT,
    "currency":        r'(?:Rs\.?|INR|₹|\$|USD)',
    "transaction_id":  r'[A-Za-z0-9\-]+',
}


def _classify_segment(segment: str, preceding_static: str = "") -> Tuple[str, str]:
    """Classify a dynamic segment using both preceding context and value patterns.

    Returns a tuple of the detected field name and an appropriate regex for
    capturing that field.
    """
    stripped = segment.strip()
    ctx = preceding_static.rstrip()

    # --- Phase 1: Context-aware classification (preceding static text) ---

    if AMOUNT_CONTEXT.search(ctx):
        return "amount", r'(?:Rs\.?\s*|INR\s*|₹\s*)?[\d,]+\.?\d*'

    if ACCOUNT_CONTEXT.search(ctx):
        return "account_no", r'[Xx*]*\d{3,6}'

    if DATE_CONTEXT.search(ctx):
        return "date", r'[\d]{1,4}[\s/\-\.]+[\w]{1,9}[\s/\-\.]+[\d]{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?'

    if MERCHANT_CONTEXT.search(ctx):
        return "merchant", r'[A-Za-z0-9\s\.\-&\'/,]+'

    if TYPE_CONTEXT.search(ctx):
        return "type", r'(?:debit|credit|debited|credited)'

    # --- Phase 2: Value-based classification (fallback) ---

    # Transaction type keywords in the value itself
    if re.search(TYPE_KEYWORDS, stripped, re.IGNORECASE):
        return "type", r'(?:debit|credit|debited|credited)'

    # Check date BEFORE amount (dates contain digits that match amount pattern)
    for dp in DATE_PATTERNS:
        if re.search(dp, stripped, re.IGNORECASE):
            return "date", r'[\d]{1,4}[\s/\-\.]+[\w]{1,9}[\s/\-\.]+[\d]{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?'

    # Check time pattern
    if re.fullmatch(TIME_PATTERN, stripped):
        return "time", r'\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?'

    # Check account number BEFORE amount (masked digits like XX1234 have digits)
    if re.search(ACCOUNT_NO_PATTERN, stripped):
        return "account_no", r'[Xx*]*\d{3,6}'

    # Check amount (value looks like currency)
    if re.search(AMOUNT_PATTERN, stripped, re.IGNORECASE):
        return "amount", r'(?:Rs\.?\s*|INR\s*|₹\s*)?[\d,]+\.?\d*'

    # Check bank name
    if re.search(BANK_PATTERN, stripped, re.IGNORECASE):
        return "bank_name", r'[A-Za-z\s]+'

    # --- Phase 3: Heuristic fallbacks ---

    # Large number → likely amount
    digits_only = re.sub(r'[,\s]', '', stripped)
    if digits_only.replace('.', '', 1).isdigit() and len(digits_only) >= 3:
        return "amount", r'(?:Rs\.?\s*|INR\s*|₹\s*)?[\d,]+\.?\d*'

    # Contains letters and punctuation → likely merchant
    lower = stripped.lower()
    words = lower.split()
    non_skip_words = [w for w in words if w not in SKIP_WORDS and len(w) > 1]
    if non_skip_words and any(c.isalpha() for c in stripped):
        return "merchant", r'[A-Za-z0-9\s\.\-&\'/,]+'

    # Default: generic capture
    return "unknown", r'.+?'


def _find_common_tokens(bodies: List[str]) -> List[Tuple[bool, str]]:
    """Compare tokenised bodies to identify static vs dynamic segments.

    Returns a list of (is_static, text) tuples.  Static segments are identical
    across *all* samples; dynamic segments vary.
    """
    if not bodies:
        return []

    if len(bodies) == 1:
        # With a single sample, we cannot distinguish static from dynamic.
        # Return the entire text as static.
        return [(True, bodies[0])]

    # Use the first body as the reference
    ref_tokens = bodies[0].split()
    segments: List[Tuple[bool, str]] = []

    # Build a combined diff against all other bodies to find common runs
    # We'll track which tokens in the reference are static (present in all others)
    static_mask = [True] * len(ref_tokens)

    for other_body in bodies[1:]:
        other_tokens = other_body.split()
        matcher = difflib.SequenceMatcher(None, ref_tokens, other_tokens, autojunk=False)
        matching_indices = set()
        for block in matcher.get_matching_blocks():
            for i in range(block.size):
                matching_indices.add(block.a + i)
        # Mark non-matching tokens as dynamic
        for i in range(len(ref_tokens)):
            if i not in matching_indices:
                static_mask[i] = False

    # Merge consecutive tokens of the same type into segments
    current_static: Optional[bool] = None
    current_tokens: List[str] = []

    for i, token in enumerate(ref_tokens):
        is_static = static_mask[i]
        if is_static != current_static:
            if current_tokens:
                segments.append((current_static, " ".join(current_tokens)))  # type: ignore[arg-type]
            current_static = is_static
            current_tokens = [token]
        else:
            current_tokens.append(token)

    if current_tokens and current_static is not None:
        segments.append((current_static, " ".join(current_tokens)))

    return segments


def _build_readable_template(
    segments: List[Tuple[bool, str]],
    field_names: List[str],
) -> str:
    """Build a human-readable template string from segments.

    Static parts are kept as-is, dynamic parts become ``<field_name>``.
    """
    parts: List[str] = []
    field_idx = 0
    for is_static, text in segments:
        if is_static:
            parts.append(text)
        else:
            if field_idx < len(field_names):
                parts.append(f"<{field_names[field_idx]}>")
                field_idx += 1
            else:
                parts.append("<?>")
    return " ".join(parts)


def generate_template(email_bodies: List[str]) -> Template:
    """Generate a regex template from a list of email bodies.

    Core algorithm:
    1. Strip HTML from all bodies
    2. Tokenise and use SequenceMatcher to find static vs dynamic segments
    3. Classify dynamic segments (amount, date, account_no, merchant, type, bank_name)
    4. Build a regex with named capture groups
    5. Build a readable template string
    6. Return a Template with the pattern, field list, readable template,
       sample parse, and sample email text
    """
    # Step 1: strip HTML
    plain_bodies = [strip_html(body) for body in email_bodies]

    # Step 2: find common structure
    segments = _find_common_tokens(plain_bodies)

    # Step 3 & 4: build regex pattern
    fields: List[TemplateField] = []
    pattern_parts: List[str] = []
    seen_names: Dict[str, int] = {}
    preceding_static = ""

    for is_static, text in segments:
        if is_static:
            # Escape regex special characters in static text and allow flexible whitespace
            escaped = re.escape(text)
            # Allow flexible whitespace matching
            escaped = re.sub(r'\\ ', r'\\s+', escaped)
            pattern_parts.append(escaped)
            preceding_static = text
        else:
            # Classify the dynamic segment with preceding context
            field_name, field_pattern = _classify_segment(text, preceding_static)

            # Handle duplicate field names by appending a counter
            if field_name in seen_names:
                seen_names[field_name] += 1
                unique_name = f"{field_name}_{seen_names[field_name]}"
            else:
                seen_names[field_name] = 0
                unique_name = field_name

            named_group = f"(?P<{unique_name}>{field_pattern})"
            pattern_parts.append(named_group)
            fields.append(TemplateField(name=unique_name, pattern=field_pattern))
            preceding_static = ""

    raw_pattern = r'\s*'.join(pattern_parts) if pattern_parts else ".*"

    # Step 5: build readable template
    field_names = [f.name for f in fields]
    readable_template = _build_readable_template(segments, field_names)

    # Step 6: try parsing the first sample to produce sample_parsed
    sample_parsed: Optional[Dict[str, Any]] = None
    if plain_bodies:
        sample_parsed = parse_with_template(plain_bodies[0], raw_pattern)

    # Include the first plain-text body as sample_email
    sample_email = plain_bodies[0] if plain_bodies else None

    return Template(
        raw_pattern=raw_pattern,
        fields=fields,
        sample_parsed=sample_parsed,
        readable_template=readable_template,
        sample_email=sample_email,
    )


def template_from_readable(readable_template: str, sample_email: str) -> Template:
    """Convert a user-edited readable template back into a regex Template.

    The readable template uses ``<field_name>`` tags to mark dynamic parts.
    Static text between tags is escaped and joined with flexible whitespace.
    """
    # Parse <field_name> tags and split into static/dynamic segments
    tag_re = re.compile(r'<([^>]+)>')
    parts = tag_re.split(readable_template)
    # parts alternates: [static, field_name, static, field_name, ...]

    # Regex patterns for well-known field names — defined at module level as FIELD_PATTERNS

    fields: List[TemplateField] = []
    pattern_parts: List[str] = []
    seen_names: Dict[str, int] = {}

    for i, part in enumerate(parts):
        if i % 2 == 0:
            # Static text
            if part:
                escaped = re.escape(part)
                escaped = re.sub(r'\\ ', r'\\s+', escaped)
                pattern_parts.append(escaped)
        else:
            # Dynamic field name
            field_name = part.strip()
            base_name = re.sub(r'_\d+$', '', field_name)

            # Handle duplicate names by appending a counter
            if field_name in seen_names:
                seen_names[field_name] += 1
                unique_name = f"{field_name}_{seen_names[field_name]}"
            else:
                seen_names[field_name] = 0
                unique_name = field_name

            field_pattern = FIELD_PATTERNS.get(base_name, r'.+?')
            named_group = f"(?P<{unique_name}>{field_pattern})"
            pattern_parts.append(named_group)
            fields.append(TemplateField(name=unique_name, pattern=field_pattern))

    raw_pattern = r'\s*'.join(pattern_parts) if pattern_parts else ".*"

    # Try parsing sample email
    sample_parsed: Optional[Dict[str, Any]] = None
    if sample_email:
        sample_parsed = parse_with_template(sample_email, raw_pattern)

    return Template(
        raw_pattern=raw_pattern,
        fields=fields,
        sample_parsed=sample_parsed,
        readable_template=readable_template,
        sample_email=sample_email,
    )


def parse_with_template(text: str, template_pattern: str) -> Optional[Dict[str, str]]:
    """Apply a regex template to text and return a dict of extracted fields.

    Returns None if the pattern does not match.
    """
    plain = strip_html(text)
    try:
        match = re.search(template_pattern, plain, re.IGNORECASE | re.DOTALL)
    except re.error:
        return None

    if match:
        return {k: v.strip() if v else v for k, v in match.groupdict().items()}

    return None


def generate_readable_template_from_single(email_body: str) -> Template:
    """Generate a readable template from a single email by direct pattern scanning.

    Unlike ``generate_template()`` which uses multi-sample diff analysis,
    this function scans the email for known patterns (amounts, dates, account
    numbers, transaction types) using regex and replaces each match with a
    ``<field_name>`` placeholder to produce an editable readable template.

    The result is converted via ``template_from_readable()`` so it comes back
    with a valid regex, ``fields`` list, and ``sample_parsed`` populated.
    """
    plain = strip_html(email_body)

    # --- Scan patterns in priority order (more specific first) ---
    _ACCOUNT_RE = re.compile(r'[Xx*]+\d{3,6}')
    _DATE_RE = re.compile(
        r'\d{1,2}\s*[-/]\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*'
        r'\s*[-/]\s*\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?'
        r'|\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?'
        r'|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?'
        r'|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{1,2},?\s+\d{4}'
        r'(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?',
        re.IGNORECASE,
    )
    _AMOUNT_RE = re.compile(
        r'(?:Rs\.?\s*|INR\s*|₹\s*)[\d,]+(?:\.\d{1,2})?', re.IGNORECASE
    )
    _TYPE_RE = re.compile(
        r'\b(?:debited?|credited?|paid|spent|received)\b', re.IGNORECASE
    )
    # Time: standalone HH:MM or HH:MM:SS not already inside a date span
    _TIME_RE = re.compile(r'\b\d{1,2}:\d{2}(?::\d{2})?\b')
    # Transaction/Reference IDs: 8+ digit standalone numbers not currency amounts
    _TXN_ID_CTX = re.compile(
        r'(?:transaction\s+id|txn\s+id|ref(?:erence)?(?:\s+no)?|utr|rrn'
        r'|receipt\s+no|order\s+id|payment\s+id)\s*[:\-]?\s*$',
        re.IGNORECASE,
    )
    _TXN_ID_RE = re.compile(r'\b\d{8,}\b')
    _BALANCE_CTX = re.compile(
        r'(?:avail(?:able)?\s+bal(?:ance)?|net\s+bal(?:ance)?'
        r'|closing\s+bal(?:ance)?|bal(?:ance)?\s*:?\s*$|avail(?:able)?\s+limit)',
        re.IGNORECASE,
    )

    SCAN_ORDER: List[Tuple[str, re.Pattern]] = [
        ("account_no",     _ACCOUNT_RE),
        ("date",           _DATE_RE),
        ("amount",         _AMOUNT_RE),
        ("type",           _TYPE_RE),
        ("time",           _TIME_RE),
        ("transaction_id", _TXN_ID_RE),
    ]

    covered: set = set()
    found: List[Tuple[int, int, str]] = []   # (start, end, unique_field_name)
    field_count: Dict[str, int] = {}

    for base_name, pat in SCAN_ORDER:
        for m in pat.finditer(plain):
            s, e = m.start(), m.end()
            if any(i in covered for i in range(s, e)):
                continue

            # Context-aware renaming based on preceding text
            actual_name = base_name
            ctx_before = plain[max(0, s - 60): s]
            if base_name == "amount":
                if _BALANCE_CTX.search(ctx_before):
                    actual_name = "net_balance"
            elif base_name == "transaction_id":
                # Only tag as transaction_id when preceded by a reference-like keyword;
                # otherwise it could be a phone number or other numeric sequence
                if not _TXN_ID_CTX.search(ctx_before):
                    actual_name = "transaction_id"  # keep as-is (better than skipping)

            n = field_count.get(actual_name, 0)
            unique = actual_name if n == 0 else f"{actual_name}_{n}"
            field_count[actual_name] = n + 1

            found.append((s, e, unique))
            covered.update(range(s, e))

    # ── Merchant detection ──────────────────────────────────────────────────
    # Run AFTER all other patterns so their covered positions act as
    # natural boundaries for where the merchant name ends.
    # "at" is included: false positives (e.g. "at 14:41") are immediately
    # blocked because the time position is already in covered.
    _MERCHANT_CTX_RE = re.compile(
        r'\b(?:towards|payee\s*:?|merchant\s*:?|beneficiary\s*:?|at)\s+',
        re.IGNORECASE,
    )
    # Leading context words that may bleed into the captured text
    _LEADING_CTX_RE = re.compile(
        r'^(?:towards|payee|merchant|beneficiary)\s+', re.IGNORECASE
    )
    _MERCHANT_ANCHOR_RE = re.compile(
        r'\s+\b(?:from|via|through|in\s+your|on\s+\d|on\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))\b',
        re.IGNORECASE,
    )

    for ctx_m in _MERCHANT_CTX_RE.finditer(plain):
        start = ctx_m.end()
        if start in covered:
            continue

        # Walk forward to the first already-covered position
        end = start
        while end < len(plain) and end not in covered:
            end += 1

        merchant_text = plain[start:end]

        # Strip any leading context keywords that bled in
        # (e.g. "towards" matched first, then text starts with "payee X")
        merchant_text = _LEADING_CTX_RE.sub("", merchant_text)

        # Trim at internal anchor words ("from your Account", "on Mar …", etc.)
        anchor = _MERCHANT_ANCHOR_RE.search(merchant_text)
        if anchor:
            merchant_text = merchant_text[: anchor.start()]

        # Strip trailing prepositions that were not yet covered
        # (e.g. "AMAZON on" where the date "09-Mar-2026" IS covered but "on" isn't)
        merchant_text = re.sub(
            r'\s+\b(?:from|on|via|through|at|in|by|using)\b\s*$',
            '', merchant_text, flags=re.IGNORECASE
        ).strip()
        if len(merchant_text) < 2:
            continue

        # Locate this text's real position in the plain string
        raw_offset = plain.find(merchant_text, start)
        if raw_offset == -1 or raw_offset >= end:
            raw_offset = start
        actual_end = raw_offset + len(merchant_text)

        # Skip if any part of this span is already covered
        if any(i in covered for i in range(raw_offset, actual_end)):
            continue

        actual_name = "merchant"
        n = field_count.get(actual_name, 0)
        unique = actual_name if n == 0 else f"{actual_name}_{n}"
        field_count[actual_name] = n + 1

        found.append((raw_offset, actual_end, unique))
        covered.update(range(raw_offset, actual_end))

    found.sort(key=lambda x: x[0])

    # Build readable template string
    parts: List[str] = []
    prev = 0
    for s, e, unique_name in found:
        if prev < s:
            parts.append(plain[prev:s])
        parts.append(f"<{unique_name}>")
        prev = e
    if prev < len(plain):
        parts.append(plain[prev:])

    readable = "".join(parts)

    # Convert readable → full Template with regex + sample_parsed
    return template_from_readable(readable, email_body)
