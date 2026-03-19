from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TemplateField(BaseModel):
    name: str
    pattern: str


class Template(BaseModel):
    raw_pattern: str
    fields: list[TemplateField]
    sample_parsed: Optional[dict] = None
    readable_template: Optional[str] = None
    sample_email: Optional[str] = None


class Header(BaseModel):
    sender: str
    subject_pattern: str
    included: bool = True
    template: Optional[Template] = None
    message_count: int = 0
    message_ids: Optional[list[str]] = None


class EmailAccountSetup(BaseModel):
    email: str
    keywords: list[str]
    headers: list[Header]


class EmailAccountInDB(BaseModel):
    user_id: str
    email: str
    keywords: list[str]
    headers: list[Header]
    last_sync_at: Optional[datetime] = None
    last_sync_message_id: Optional[str] = None


class EmailAccountResponse(BaseModel):
    id: str
    email: str
    keywords: list[str]
    headers: list[Header]
    last_sync_at: Optional[datetime] = None


class GlobalTemplate(BaseModel):
    sender: str
    subject_pattern: str
    template: Template
    created_at: datetime = datetime.now()
    updated_at: datetime = datetime.now()
