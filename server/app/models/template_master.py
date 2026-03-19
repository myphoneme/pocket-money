from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from app.models.email_account import Template


class TemplateMasterInDB(BaseModel):
    sender: str
    subject_pattern: str
    template: Template
    created_by_user_id: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class TemplateMasterResponse(BaseModel):
    id: str
    sender: str
    subject_pattern: str
    template: Template
