from __future__ import annotations
import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from bson import ObjectId
from app.core.database import get_db
from app.models.email_account import Header
from app.models.account_master import AccountMasterResponse
from app.services import (
    account_master_service,
    category_service,
    gmail_service,
    parser_service,
    merchant_service,
)

logger = logging.getLogger(__name__)

async def sync_account_emails(
    user: Dict[str, Any], 
    account_id: str, 
    message_ids: Optional[List[str]] = None
) -> Dict[str, Any]:
    """Sync emails for a specific account. 
    If message_ids is provided, it ONLY syncs those specific messages (used during setup).
    Otherwise, it performs a full incremental sync.
    """
    db = get_db()
    
    # Fetch account
    acc = await db.email_accounts.find_one({"_id": ObjectId(account_id), "user_id": user["_id"]})
    if not acc:
        return {"synced_count": 0, "errors": ["Account not found"], "new_accounts": []}

    access_token = user.get("google_access_token")
    refresh_token = user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    synced_count = 0
    errors = []
    new_accounts = []
    seen_account_ids = set()

    last_sync_message_id = acc.get("last_sync_message_id")
    newest_message_id = last_sync_message_id

    headers_data = acc.get("headers", [])
    for header_index, h_data in enumerate(headers_data):
        header = Header(**h_data)
        if not header.included or not header.template:
            continue

        if message_ids:
            messages = [{"id": mid} for mid in message_ids]
        else:
            query_parts = []
            if header.sender:
                query_parts.append(f"from:{header.sender}")
            if last_sync_message_id:
                query_parts.append(f"after:{last_sync_message_id}")
            query = " ".join(query_parts)
            try:
                messages = gmail_service.search_emails(service, [query])
            except Exception as exc:
                errors.append(f"Search failed for header {header_index}: {exc}")
                continue

        for msg in messages:
            msg_id = msg.get("id")
            if not msg_id: continue

            existing = await db.transactions.find_one({"gmail_message_id": msg_id})
            if existing: continue

            try:
                email_body = gmail_service.get_email_body(service, msg_id)
                if not email_body: continue

                parsed = parser_service.parse_email(email_body, header.template.dict())
                if not parsed: continue

                # Deep extraction (7 points)
                transaction_data = await _enrich_extracted_data(user["_id"], parsed, email_body)
                
                # Create Transaction document
                transaction_doc = {
                    "user_id": user["_id"],
                    "email_account_id": account_id,
                    "gmail_message_id": msg_id,
                    "header_id": header_index,
                    "raw_email_snippet": email_body[:500],
                    **transaction_data
                }
                await db.transactions.insert_one(transaction_doc)
                synced_count += 1

                # Auto-create Bank Account Master
                acct_no = transaction_data.get("account_no")
                if acct_no and acct_no not in seen_account_ids:
                    acct_doc = await account_master_service.find_or_create_account(
                        user_id=user["_id"],
                        masked_identifier=acct_no,
                        bank_name=transaction_data.get("bank_name"),
                    )
                    if acct_doc:
                        seen_account_ids.add(acct_no)
                        new_accounts.append(AccountMasterResponse(
                            id=str(acct_doc["_id"]),
                            masked_identifier=acct_doc["masked_identifier"],
                            nickname=acct_doc.get("nickname"),
                            full_account_no=acct_doc.get("full_account_no"),
                            account_type=acct_doc.get("account_type") or transaction_data.get("account_type"),
                            bank_name=acct_doc.get("bank_name"),
                            opening_balance=acct_doc.get("opening_balance", 0.0),
                        ))

                newest_message_id = msg_id

            except Exception as exc:
                errors.append(f"Processing failed for message {msg_id}: {exc}")

    update_fields = {"last_sync_at": datetime.now(timezone.utc)}
    if newest_message_id and newest_message_id != last_sync_message_id:
        update_fields["last_sync_message_id"] = newest_message_id
    
    await db.email_accounts.update_one({"_id": ObjectId(account_id)}, {"$set": update_fields})

    return {"synced_count": synced_count, "errors": errors, "new_accounts": new_accounts}

async def sync_global_patterns(user: Dict[str, Any]) -> Dict[str, Any]:
    """Sync transactions from all Global Templates that match the user's emails.
    If the user has no accounts, it will attempt to create a 'Default Gmail' account.
    """
    db = get_db()
    user_id = user["_id"]
    
    # 1. Fetch all Global Templates
    global_cursor = db.global_templates.find({})
    global_templates = await global_cursor.to_list(length=100)
    if not global_templates:
        return {"synced_count": 0, "errors": [], "new_accounts": []}

    access_token = user.get("google_access_token")
    refresh_token = user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    # 2. Get or Create Default Email Account for the user
    acc = await db.email_accounts.find_one({"user_id": user_id})
    if not acc:
        acc_doc = {
            "user_id": user_id,
            "email": user.get("email", "Default Account"),
            "keywords": ["bank", "transaction", "alert", "otp"],
            "headers": [],
            "last_sync_at": None,
            "created_at": datetime.now(timezone.utc),
        }
        res = await db.email_accounts.insert_one(acc_doc)
        acc_doc["_id"] = res.inserted_id
        acc = acc_doc
    
    account_id = str(acc["_id"])
    last_sync_at = acc.get("last_sync_at")
    
    total_synced = 0
    all_errors = []
    all_new_masters = []
    seen_account_ids = set()

    # 3. For each global template, search and sync
    matched_headers = { (h["sender"], h["subject_pattern"]) for h in acc.get("headers", []) }
    new_headers = list(acc.get("headers", []))
    
    for gt in global_templates:
        sender = gt.get("sender")
        subject_pattern = gt.get("subject_pattern")
        template_data = gt.get("template")
        if not sender or not template_data:
            continue
            
        # Search query: from:sender [after:last_sync]
        query = f"from:{sender}"
        if last_sync_at:
            query += f" after:{int(last_sync_at.timestamp())}"
            
        try:
            messages = gmail_service.search_emails(service, [query])
            if messages:
                # If we found messages matching this global template, 
                # ensure it's in the account's headers so the UI shows it.
                if (sender, subject_pattern) not in matched_headers:
                    new_headers.append({
                        "sender": sender,
                        "subject_pattern": subject_pattern,
                        "included": True,
                        "template": template_data,
                    })
                    matched_headers.add((sender, subject_pattern))

            for msg in messages:
                msg_id = msg.get("id")
                if not msg_id: continue

                existing = await db.transactions.find_one({"gmail_message_id": msg_id})
                if existing: continue

                email_body = gmail_service.get_email_body(service, msg_id)
                if not email_body: continue

                parsed = parser_service.parse_email(email_body, template_data)
                if not parsed: continue

                transaction_data = await _enrich_extracted_data(user_id, parsed, email_body)
                
                transaction_doc = {
                    "user_id": user_id,
                    "email_account_id": account_id,
                    "gmail_message_id": msg_id,
                    "raw_email_snippet": email_body[:500],
                    **transaction_data
                }
                await db.transactions.insert_one(transaction_doc)
                total_synced += 1

                # Auto-create Bank Account Master
                # ... (rest of the logic remains same)
                acct_no = transaction_data.get("account_no")
                if acct_no and acct_no not in seen_account_ids:
                    acct_doc = await account_master_service.find_or_create_account(
                        user_id=user_id,
                        masked_identifier=acct_no,
                        bank_name=transaction_data.get("bank_name"),
                    )
                    if acct_doc:
                        seen_account_ids.add(acct_no)
                        all_new_masters.append(AccountMasterResponse(
                            id=str(acct_doc["_id"]),
                            masked_identifier=acct_doc["masked_identifier"],
                            nickname=acct_doc.get("nickname"),
                            bank_name=acct_doc.get("bank_name"),
                            account_type=acct_doc.get("account_type"),
                        ))
        except Exception as exc:
            logger.error(f"Global sync failed for {sender}: {exc}")
            all_errors.append(f"Pattern {sender} failed: {exc}")

    # Update sync timestamp and headers
    await db.email_accounts.update_one(
        {"_id": acc["_id"]}, 
        {"$set": {
            "last_sync_at": datetime.now(timezone.utc),
            "headers": new_headers
        }}
    )

    return {
        "synced_count": total_synced,
        "errors": all_errors,
        "new_accounts": all_new_masters
    }

async def preview_sync(
    user: Dict[str, Any],
    headers: List[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    """Preview transactions for a list of header/template combos without saving."""
    access_token = user.get("google_access_token")
    refresh_token = user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    previews = []

    for header_data in headers:
        header = Header(**header_data)
        if not header.included or not header.template or not header.message_ids:
            continue

        for msg_id in header.message_ids[:5]: # Preview top 5 matches
            try:
                email_body = gmail_service.get_email_body(service, msg_id)
                if not email_body: continue

                parsed = parser_service.parse_email(email_body, header.template.dict())
                if not parsed: continue

                transaction_data = await _enrich_extracted_data(user["_id"], parsed, email_body)
                previews.append({
                    "gmail_message_id": msg_id,
                    "raw_email_snippet": email_body[:300],
                    **transaction_data
                })
            except Exception as exc:
                logger.warning(f"Preview failed for message {msg_id}: {exc}")

    return previews

async def _enrich_extracted_data(user_id: str, parsed: Dict[str, Any], raw_body: str) -> Dict[str, Any]:
    """Capture all 7 required points and enrich the parsed data."""
    
    # 1) & 2) Type, Bank, Account Type
    t_type = parsed.get("type", "debit")
    bank_name = parsed.get("bank_name")
    account_type = parsed.get("account_type") or "Savings" # Default or detected
    
    # 3) Amount — normalize_amount may return None; guard with "or 0"
    amount = float(parsed.get("amount") or 0)

    # 4) Party_name — strip trailing regex-escape artifacts (e.g. "WESTSIDE \.")
    merchant_name = parsed.get("merchant") or parsed.get("party_name")
    if merchant_name:
        merchant_name = re.sub(r'[\\\.\,\-\s]+$', '', merchant_name).strip()
    if not merchant_name:
        merchant_name = "External Transfer" if t_type == "credit" else "Unknown Merchant"

    # 5) Category (Based on merchant/party)
    category = await category_service.classify_merchant(merchant_name, user_id)

    # Update Merchant Master (Point 4 & 5)
    if merchant_name not in ("External Transfer", "Unknown Merchant"):
        await merchant_service.find_or_create_merchant(user_id, merchant_name, category)

    # 6) Date and time
    #    AI may produce: (a) combined "date_time", (b) separate "date" + "time".
    #    When separate, concatenate and re-parse so the time component is preserved.
    date_time = parsed.get("date_time") or parsed.get("date")
    raw_time = parsed.get("time")
    if raw_time and isinstance(date_time, datetime) and date_time.hour == 0 and date_time.minute == 0:
        # date was parsed without time — append the separate time string and re-parse
        from app.services.parser_service import normalize_date as _nd
        combined = date_time.strftime("%d/%m/%Y") + " " + str(raw_time)
        reparsed = _nd(combined)
        if reparsed:
            date_time = reparsed
    if not date_time:
        date_time = datetime.now(timezone.utc)

    # 7) Opening balance and net balance — normalize_amount may return None; guard with "or 0"
    opening_balance = float(parsed.get("opening_balance") or 0)
    net_balance = float(parsed.get("net_balance") or parsed.get("available_limit") or 0)

    return {
        "date_time": date_time,
        "bank_name": bank_name,
        "account_type": account_type,
        "account_no": parsed.get("account_no"),
        "amount": amount,
        "merchant": merchant_name,
        "type": t_type,
        "category": category,
        "opening_balance": opening_balance,
        "net_balance": net_balance,
    }


async def generate_transactions_for_template(
    user: Dict[str, Any],
    template_id: str,
) -> Dict[str, Any]:
    """Fetch all Gmail emails for a specific global template and create transactions.

    1. Loads the global_template by ID.
    2. Searches Gmail for emails from template.sender (+ subject filter when possible).
    3. For each unprocessed email: parses with the stored regex, enriches
       (amount, category, merchant, date …) and inserts into transactions.
    4. Auto-creates account_master records for discovered account numbers.
    5. Returns {synced_count, errors, skipped}.
    """
    db = get_db()
    user_id = user["_id"]

    # ── 1. Load template ─────────────────────────────────────────────────────
    try:
        gt = await db.global_templates.find_one({"_id": ObjectId(template_id)})
    except Exception:
        return {"synced_count": 0, "errors": [f"Invalid template ID: {template_id}"], "skipped": 0}

    if not gt:
        return {"synced_count": 0, "errors": ["Template not found."], "skipped": 0}

    sender = gt.get("sender", "")
    subject_pattern = gt.get("subject_pattern", "")
    template_data = gt.get("template")

    if not sender or not template_data:
        return {"synced_count": 0, "errors": ["Template is missing sender or regex data."], "skipped": 0}

    # ── 2. Connect to Gmail ──────────────────────────────────────────────────
    access_token = user.get("google_access_token")
    refresh_token = user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    # ── 3. Get / create default email account record for this user ───────────
    acc = await db.email_accounts.find_one({"user_id": user_id})
    if not acc:
        acc_doc: Dict[str, Any] = {
            "user_id": user_id,
            "email": user.get("email", "Default Account"),
            "keywords": [],
            "headers": [],
            "last_sync_at": None,
            "created_at": datetime.now(timezone.utc),
        }
        res = await db.email_accounts.insert_one(acc_doc)
        acc_doc["_id"] = res.inserted_id
        acc = acc_doc

    account_id = str(acc["_id"])

    # ── 4. Search Gmail ──────────────────────────────────────────────────────
    # Build a query that narrows by sender; subject is used as a keyword hint.
    query = f"from:{sender}"
    if subject_pattern:
        # Use first 30 chars of the subject as a search hint
        subject_hint = subject_pattern[:30].strip()
        if subject_hint:
            query += f" subject:{subject_hint}"

    synced_count = 0
    skipped_count = 0
    errors: List[str] = []

    try:
        messages = gmail_service.search_emails(service, [query])
    except Exception as exc:
        logger.error("Gmail search failed for template %s: %s", template_id, exc)
        return {"synced_count": 0, "errors": [f"Gmail search error: {exc}"], "skipped": 0}

    for msg in messages:
        msg_id = msg.get("id")
        if not msg_id:
            continue

        # Skip already-processed messages
        if await db.transactions.find_one({"gmail_message_id": msg_id}):
            skipped_count += 1
            continue

        try:
            email_body = gmail_service.get_email_body(service, msg_id)
            if not email_body:
                continue

            parsed = parser_service.parse_email(email_body, template_data)
            if not parsed:
                # Regex did not match this email — skip silently
                skipped_count += 1
                continue

            transaction_data = await _enrich_extracted_data(
                str(user_id), parsed, email_body
            )

            transaction_doc: Dict[str, Any] = {
                "user_id": str(user_id),
                "email_account_id": account_id,
                "gmail_message_id": msg_id,
                "raw_email_snippet": email_body[:500],
                **transaction_data,
            }

            await db.transactions.insert_one(transaction_doc)
            synced_count += 1

            # Auto-create account master
            acct_no = transaction_data.get("account_no")
            if acct_no:
                await account_master_service.find_or_create_account(
                    user_id=str(user_id),
                    masked_identifier=acct_no,
                    bank_name=transaction_data.get("bank_name"),
                    account_type=transaction_data.get("account_type"),
                )

        except Exception as exc:
            logger.error("Failed to process message %s: %s", msg_id, exc)
            errors.append(f"Message {msg_id}: {exc}")

    # ── 5. Ensure this header is registered in the email account ─────────────
    headers: List[Dict[str, Any]] = list(acc.get("headers", []))
    existing_keys = {(h["sender"], h.get("subject_pattern", "")) for h in headers}
    if (sender, subject_pattern) not in existing_keys:
        headers.append({
            "sender": sender,
            "subject_pattern": subject_pattern,
            "included": True,
            "template": template_data,
        })
        await db.email_accounts.update_one(
            {"_id": acc["_id"]},
            {"$set": {
                "headers": headers,
                "last_sync_at": datetime.now(timezone.utc),
            }},
        )

    return {
        "synced_count": synced_count,
        "skipped": skipped_count,
        "errors": errors,
    }
