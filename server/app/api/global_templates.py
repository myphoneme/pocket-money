from __future__ import annotations
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from app.core.dependencies import get_current_user
from app.core.database import get_db
from app.services import global_template_service, template_service
from app.models.email_account import Template

router = APIRouter()


# ── Request bodies ───────────────────────────────────────────────────────────

class GenerateFromTextRequest(BaseModel):
    sender: str
    subject_pattern: str
    email_body: str
    readable_template: Optional[str] = None  # User-edited readable template (overrides auto-gen)


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/", response_model=List[Dict[str, Any]])
async def list_global_templates(
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Return all global templates sorted by sender."""
    return await global_template_service.get_all_global_templates()


@router.post("/preview", response_model=Dict[str, Any])
async def preview_template_from_text(
    body: GenerateFromTextRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Generate a template preview WITHOUT saving to the database.

    If ``readable_template`` is provided in the request, re-parses using that
    (for live re-extraction when the user edits the template).  Otherwise
    auto-generates from the email body using pattern scanning.

    Returns ``{raw_pattern, readable_template, fields, sample_parsed}``.
    """
    if not body.email_body.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="email_body must not be empty.",
        )

    if body.readable_template and body.readable_template.strip():
        # User has provided/edited a readable template — re-parse with it
        tmpl: Template = template_service.template_from_readable(
            body.readable_template.strip(), body.email_body
        )
    else:
        # Auto-generate from the single email body using pattern scanning
        tmpl = template_service.generate_readable_template_from_single(body.email_body)

    try:
        return tmpl.model_dump()
    except AttributeError:
        return tmpl.dict()


@router.post("/from-text", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED)
async def generate_template_from_text(
    body: GenerateFromTextRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Save a regex template to global_templates (upsert on sender + subject_pattern).

    If ``readable_template`` is provided (user has reviewed/edited the template),
    it is converted to a regex via ``template_from_readable``.  Otherwise the
    email body is auto-analysed using ``generate_template``.
    """
    if not body.email_body.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="email_body must not be empty.",
        )

    # Use user-provided readable template if available, else auto-generate
    if body.readable_template and body.readable_template.strip():
        tmpl: Template = template_service.template_from_readable(
            body.readable_template.strip(), body.email_body
        )
    else:
        tmpl = template_service.generate_template([body.email_body])

    db = get_db()
    now = datetime.now(timezone.utc)

    try:
        tmpl_dict = tmpl.model_dump()
    except AttributeError:
        tmpl_dict = tmpl.dict()

    # Upsert keyed on (sender, subject_pattern)
    result = await db.global_templates.find_one_and_update(
        {"sender": body.sender, "subject_pattern": body.subject_pattern},
        {
            "$set": {
                "sender": body.sender,
                "subject_pattern": body.subject_pattern,
                "template": tmpl_dict,
                "updated_at": now,
            },
            "$setOnInsert": {"created_at": now},
        },
        upsert=True,
        return_document=True,
    )
    if result:
        result["_id"] = str(result["_id"])
    return result


@router.post("/{template_id}/generate-transactions", response_model=Dict[str, Any])
async def generate_transactions_for_template(
    template_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Fetch all Gmail emails matching a template's sender and parse them into transactions.

    Uses the user's connected Gmail OAuth tokens to search emails from the template's
    sender, applies the stored regex, enriches each match (amount, category, merchant …)
    and inserts them into the transactions collection.  Duplicate gmail_message_ids are
    skipped automatically.
    """
    from app.services import email_account_service
    result = await email_account_service.generate_transactions_for_template(
        current_user, template_id
    )
    return result


@router.put("/{template_id}", response_model=Dict[str, Any])
async def update_global_template(
    template_id: str,
    body: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Update a global template."""
    updated = await global_template_service.update_global_template(template_id, body)
    if not updated:
        raise HTTPException(status_code=404, detail="Template not found")
    return updated


@router.delete("/{template_id}")
async def delete_global_template(
    template_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Delete a global template."""
    success = await global_template_service.delete_global_template(template_id)
    if not success:
        raise HTTPException(status_code=404, detail="Template not found")
    return {"status": "success"}
