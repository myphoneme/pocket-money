from __future__ import annotations
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from bson import ObjectId

from app.core.dependencies import get_current_user
from app.core.database import get_db
from app.models.email_account import EmailAccountResponse, EmailAccountSetup, Header, Template, TemplateField
from app.models.account_master import AccountMasterResponse
from app.services import (
    account_master_service,
    ai_service,
    category_master_service,
    category_service,
    email_account_service,
    gmail_service,
    merchant_service,
    parser_service,
    template_master_service,
    template_service,
)

router = APIRouter()
logger = logging.getLogger(__name__)

class SyncResponse(BaseModel):
    synced_count: int
    errors: List[str]
    new_accounts: List[AccountMasterResponse]

class SearchRequest(BaseModel):
    keywords: List[str]

class GenerateTemplateRequest(BaseModel):
    message_ids: List[str]
    sender: Optional[str] = None
    subject_pattern: Optional[str] = None

class BuildTemplateRequest(BaseModel):
    readable_template: str
    sample_email: Optional[str] = None
    message_ids: Optional[List[str]] = None
    sender: Optional[str] = None
    subject_pattern: Optional[str] = None

class ConfirmTemplateRequest(BaseModel):
    readable_template: str
    raw_pattern: Optional[str] = None
    fields: Optional[List[Dict[str, Any]]] = None
    sample_email: Optional[str] = None
    sender: Optional[str] = None
    subject_pattern: Optional[str] = None
    # Account master
    account_name: Optional[str] = None
    bank_name: Optional[str] = None
    account_no: Optional[str] = None
    account_type: Optional[str] = None
    # Merchant master
    merchant_name: Optional[str] = None
    merchant_category: Optional[str] = None

@router.post("/search-headers", response_model=List[Header])
async def search_headers(
    body: SearchRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[Header]:
    """Search for unique sender/subject combinations and attach global templates if they exist."""
    access_token = current_user.get("google_access_token")
    refresh_token = current_user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    raw_headers = gmail_service.get_unique_headers(service, body.keywords)
    headers = [Header(**h) for h in raw_headers]
    
    # Check for global templates
    db = get_db()
    for h in headers:
        global_tpl = await db.global_templates.find_one({
            "sender": h.sender,
            "subject_pattern": h.subject_pattern
        })
        if global_tpl:
            h.template = global_tpl["template"]
            
    return headers

@router.get("/accounts", response_model=List[EmailAccountResponse])
async def get_email_accounts(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[EmailAccountResponse]:
    """Get all email accounts for the current user."""
    db = get_db()
    cursor = db.email_accounts.find({"user_id": current_user["_id"]})
    accounts = []
    async for doc in cursor:
        accounts.append(EmailAccountResponse(
            id=str(doc["_id"]),
            email=doc["email"],
            keywords=doc["keywords"],
            headers=[Header(**h) for h in doc["headers"]],
            last_sync_at=doc.get("last_sync_at"),
        ))
    return accounts

@router.get("/accounts/{account_id}", response_model=EmailAccountResponse)
async def get_email_account(
    account_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmailAccountResponse:
    """Get a specific email account."""
    db = get_db()
    try:
        doc = await db.email_accounts.find_one({
            "_id": ObjectId(account_id),
            "user_id": current_user["_id"]
        })
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid account ID")

    if not doc:
        raise HTTPException(status_code=404, detail="Account not found")

    return EmailAccountResponse(
        id=str(doc["_id"]),
        email=doc["email"],
        keywords=doc["keywords"],
        headers=[Header(**h) for h in doc["headers"]],
        last_sync_at=doc.get("last_sync_at"),
    )

@router.post("/generate-template")
async def generate_template(
    body: GenerateTemplateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Generate a regex template using Gemini AI from a set of sample messages."""
    access_token = current_user.get("google_access_token")
    refresh_token = current_user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    bodies = []
    for mid in body.message_ids:
        body_text = gmail_service.get_email_body(service, mid)
        if body_text:
            bodies.append(template_service.strip_html(body_text))

    if not bodies:
        raise HTTPException(status_code=404, detail="No email bodies found")

    # Use AI to generate regex
    try:
        ai_result = ai_service.generate_regex_with_ai(bodies)
    except Exception as exc:
        logger.error("AI Template Generation failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"AI failure: {str(exc)}")

    # Validate tagged_body — Gemini sometimes returns explanation text instead of the
    # tagged email. A real tagged_body must contain at least one <field> tag.
    tagged_body = ai_result.get("tagged_body", "")
    if not tagged_body or "<" not in tagged_body:
        tagged_body = bodies[0]  # Fall back to raw email so user sees actual source text

    # Convert AI result to Template model
    template = Template(
        raw_pattern=ai_result["raw_pattern"],
        fields=ai_result["fields"],
        sample_email=bodies[0],
        readable_template=tagged_body,
    )

    # Parse sample to produce confirmed field values shown in the Fields panel
    sample_parsed = template_service.parse_with_template(bodies[0], template.raw_pattern)
    template.sample_parsed = sample_parsed

    return template

@router.post("/build-template")
async def build_template(
    body: BuildTemplateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Build a complete template object and save to global master on success."""
    access_token = current_user.get("google_access_token")
    refresh_token = current_user.get("google_refresh_token")
    service = gmail_service.get_gmail_service(access_token, refresh_token or "")

    sample_body = body.sample_email or ""
    if not sample_body and body.message_ids:
        sample_body = gmail_service.get_email_body(service, body.message_ids[0]) or ""

    template = template_service.template_from_readable(body.readable_template, sample_body)

    # If building successful (matches sample), save to Global Master
    if template.sample_parsed and body.sender and body.subject_pattern:
        db = get_db()
        await db.global_templates.update_one(
            {"sender": body.sender, "subject_pattern": body.subject_pattern},
            {
                "$set": {
                    "template": template.dict(),
                    "updated_at": datetime.now(timezone.utc)
                }
            },
            upsert=True
        )

    return template

@router.post("/confirm-template")
async def confirm_template(
    body: ConfirmTemplateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Build/confirm a template and simultaneously save Bank Account + Merchant masters."""
    user_id = str(current_user["_id"])   # Always use string for consistency
    db = get_db()
    now = datetime.now(timezone.utc)

    try:
        # ── 1. Build / validate template ──────────────────────────────────────
        if body.raw_pattern:
            # Re-use AI-generated regex directly; just test it against the sample
            sample_parsed = template_service.parse_with_template(
                body.sample_email or "", body.raw_pattern
            )
            tmpl_fields = [
                TemplateField(name=f["name"], pattern=f["pattern"])
                for f in (body.fields or [])
                if "name" in f and "pattern" in f
            ]
            template = Template(
                raw_pattern=body.raw_pattern,
                fields=tmpl_fields,
                sample_email=body.sample_email or "",
                readable_template=body.readable_template,
                sample_parsed=sample_parsed,
            )
        else:
            template = template_service.template_from_readable(
                body.readable_template, body.sample_email or ""
            )

        # Use model_dump() (Pydantic V2) with fallback for V1
        try:
            template_dict = template.model_dump()
        except AttributeError:
            template_dict = template.dict()

        # ── 2. Save to global_templates ───────────────────────────────────────
        if body.sender and body.subject_pattern:
            await db.global_templates.update_one(
                {"sender": body.sender, "subject_pattern": body.subject_pattern},
                {"$set": {"template": template_dict, "updated_at": now}},
                upsert=True,
            )

        # ── 3. Upsert account_master (deduplicates via last-4 digits) ────────
        # Using the service normalises "XX5000" / "5000" / full card number
        # to the same DB record so the same account is never duplicated.
        saved_account = False
        if body.account_no:
            account_doc = await account_master_service.find_or_create_account(
                user_id,
                body.account_no,
                bank_name=body.bank_name or None,
                account_type=body.account_type or None,
            )
            # Persist the user-provided friendly name (nickname) separately
            if body.account_name and account_doc:
                await account_master_service.update_account(
                    user_id,
                    account_doc["_id"],
                    {"nickname": body.account_name},
                )
            saved_account = True

        # ── 4. Upsert global category + merchant masters ──────────────────────
        saved_merchant = False
        if body.merchant_name and body.merchant_category:
            # 4a. Ensure category exists globally and grab its _id
            cat_doc = await category_master_service.find_or_create_category(
                body.merchant_category
            )
            cat_id = cat_doc.get("_id") if cat_doc else None

            # 4b. Upsert merchant globally with category FK + denormalised name.
            #     Merchants are now global (no user_id) so casing variants of the
            #     same merchant always resolve to one record.
            await merchant_service.find_or_create_merchant(
                body.merchant_name,
                category_id=cat_id,
                category_name=body.merchant_category,
            )
            saved_merchant = True

        return {
            "template": template_dict,
            "saved_account": saved_account,
            "saved_merchant": saved_merchant,
        }

    except HTTPException:
        raise
    except Exception as exc:
        logger.error("confirm_template failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to confirm template: {str(exc)}",
        )


@router.post("/setup", response_model=EmailAccountResponse)
async def setup_email(
    body: EmailAccountSetup,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> EmailAccountResponse:
    """Save email account configuration and trigger initial sync."""
    db = get_db()
    
    doc = {
        "user_id": current_user["_id"],
        "email": body.email,
        "keywords": body.keywords,
        "headers": [h.dict() for h in body.headers],
        "last_sync_at": None,
        "created_at": datetime.now(timezone.utc),
    }
    
    result = await db.email_accounts.insert_one(doc)
    doc["_id"] = result.inserted_id

    # Trigger initial sync for existing sample messages
    try:
        await email_account_service.sync_account_emails(
            user=current_user,
            account_id=str(doc["_id"]),
            message_ids=body.headers[0].message_ids if body.headers else None
        )
    except Exception as exc:
        logger.warning("Initial sync failed during setup: %s", exc)

    return EmailAccountResponse(
        id=str(doc["_id"]),
        email=doc["email"],
        keywords=doc["keywords"],
        headers=[Header(**h) for h in doc["headers"]],
        last_sync_at=doc["last_sync_at"],
    )

@router.post("/sync", response_model=SyncResponse)
async def sync_emails(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> SyncResponse:
    """Sync new emails across all of the user's email accounts."""
    db = get_db()
    
    accounts_cursor = db.email_accounts.find({"user_id": current_user["_id"]})
    accounts = await accounts_cursor.to_list(length=100)

    total_synced = 0
    all_errors = []
    all_new_accounts = []

    # 1. First, perform Global Auto-Sync (for templates configured in Settings)
    global_res = await email_account_service.sync_global_patterns(current_user)
    total_synced += global_res["synced_count"]
    all_errors.extend(global_res["errors"])
    all_new_accounts.extend(global_res["new_accounts"])

    # 2. Then, perform Incremental Sync for specific user email accounts
    for acc in accounts:
        try:
            res = await email_account_service.sync_account_emails(current_user, str(acc["_id"]))
            total_synced += res["synced_count"]
            all_errors.extend(res["errors"])
            all_new_accounts.extend(res["new_accounts"])
        except Exception as exc:
            all_errors.append(f"Sync failed for account {acc.get('_id')}: {exc}")

    return SyncResponse(
        synced_count=total_synced, 
        errors=all_errors, 
        new_accounts=all_new_accounts
    )

@router.post("/preview-sync", response_model=List[Dict[str, Any]])
async def preview_sync(
    body: List[Dict[str, Any]],
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[Dict[str, Any]]:
    """Preview transactions for a list of header/template combos without saving."""
    return await email_account_service.preview_sync(current_user, body)
