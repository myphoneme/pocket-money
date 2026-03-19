import google.generativeai as genai
import json
import re
from typing import List, Dict, Any, Optional
from app.core.config import settings

def generate_regex_with_ai(email_bodies: List[str]) -> Dict[str, Any]:
    """
    Uses Gemini to analyze sample emails and generate a Python regex with named capture groups.
    """
    if not settings.gemini_api_key:
        raise ValueError("GEMINI_API_KEY not configured")

    genai.configure(api_key=settings.gemini_api_key)
    model = genai.GenerativeModel('gemini-2.5-flash')

    prompt = f"""
You are an expert regex engineer. I have {len(email_bodies)} sample transaction alert emails from the same bank/sender.
Your task is to create a SINGLE Python regular expression that can extract all key transaction details from these emails.

The regex MUST use named capture groups for the following fields:
- `amount`: The transaction value (e.g. 500, 1,250.00). Do NOT include currency symbols in this group.
- `currency`: The currency symbol or code (e.g. Rs, INR, ₹).
- `merchant`: The party or merchant name (e.g. Amazon, Zomato, Petrol Pump).
- `account_no`: The bank account or card identifier (usually masked like XX1234 or *5678).
- `type`: The transaction type (must capture words like 'debited', 'credited', 'debit', 'spent', 'received').
- `date_time`: The COMPLETE date and time string as ONE group (e.g. "15 Jan 2024 10:30:05" or "Mar 07, 2026 at 12:15:05"). NEVER split into separate `date` and `time` groups — always capture them together as `date_time`.
- `net_balance`: The available/outstanding balance after the transaction (if present).
- `opening_balance`: The balance before the transaction (if present).

Samples:
---
{chr(10).join([f"Sample {i+1}: {body[:2000]}" for i, body in enumerate(email_bodies)])}
---

Your response must be a JSON object with:
1. "raw_pattern": The Python regex pattern (escaped for JSON). Use `\\s+` for flexible whitespace.
2. "tagged_body": A human-readable version of the sample email text where you have replaced the captured values with `<field_name>` tags. For example, if the email says "Paid Rs. 500 to Amazon", the tagged_body should be "Paid <currency> <amount> to <merchant>".
3. "fields": A list of dictionaries with {{"name": "field_name", "pattern": "inner_regex"}}.
4. "explanation": A brief note on how it handles these specific samples.

Use EXACTLY these standard field names:
- amount (the numeric value only, no currency symbols)
- currency (e.g. INR, Rs, ₹)
- merchant (the vendor or person name)
- type (capture the actual word: debited, credited, spent, received)
- date_time (ALWAYS one combined group: "Mar 07, 2026 at 12:15:05" → single date_time group capturing "Mar 07, 2026 at 12:15:05". Never use separate "date" and "time" groups.)
- account_no (masked account number like XX1234 or *5678)
- account_type (savings, credit card, etc.)
- bank_name (name of the bank if present)
- transaction_id (reference/UTR number if present)
- net_balance (balance or available limit after transaction)
- opening_balance (balance before transaction)

Ensure the regex is robust:
- Use non-capturing groups (?:...) where needed.
- Use `\\s+` instead of literal spaces.
- Make balances optional if they don't appear in all samples.
- The regex will be applied to plain text (HTML stripped).

Response format — return ALL four keys:
{{
  "raw_pattern": "(?P<merchant>[A-Z ]+)\\s+has\\s+(?P<type>received)\\s+(?P<currency>₹)(?P<amount>[\\d,]+\\.?\\d*)\\s+on\\s+(?P<date_time>[A-Za-z]+ \\d{2}, \\d{4} at \\d{2}:\\d{2}:\\d{2}).*",
  "tagged_body": "ICICI Bank Online Dear Customer, Your <bank_name> Bank <account_type> Card <account_no> has been used for a transaction of <currency> <amount> on <date_time>. Info: <merchant>",
  "fields": [{{ "name": "amount", "pattern": "[\\d,]+\\.?\\d*" }}, {{ "name": "merchant", "pattern": "[A-Z ]+" }}, ...],
  "explanation": "One or two sentences about how the regex works."
}}

CRITICAL for tagged_body:
- It must be a copy of Sample 1 email text, with ONLY the captured values replaced by <field_name> tags.
- Keep all surrounding static words exactly as they appear in the email.
- Do NOT write an explanation or description — write the actual email text with tags.
"""

    response = model.generate_content(
        prompt,
        generation_config={"response_mime_type": "application/json"}
    )
    
    try:
        result = json.loads(response.text)
        # Basic validation of expected keys
        if "raw_pattern" not in result or "fields" not in result:
             raise ValueError("AI response missing required fields")
        return result
    except Exception as e:
        raise Exception(f"Failed to parse AI response: {str(e)}")
