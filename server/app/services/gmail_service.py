from __future__ import annotations

import base64
from typing import Any, Dict, List, Optional

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

from app.core.config import settings


def get_gmail_service(access_token: str, refresh_token: str) -> Any:
    """Build and return a Gmail API service using the user's OAuth credentials."""
    credentials = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        token_uri="https://oauth2.googleapis.com/token",
    )
    service = build("gmail", "v1", credentials=credentials, cache_discovery=False)
    return service


def search_emails(
    service: Any, keywords: List[str], max_results: int = 50
) -> List[Dict[str, Any]]:
    """Search Gmail using keywords joined with OR.

    Returns a list of message dicts with 'id' and 'snippet'.
    """
    query = " OR ".join(keywords)
    results: List[Dict[str, Any]] = []
    page_token: Optional[str] = None

    while len(results) < max_results:
        batch_size = min(max_results - len(results), 100)
        response = (
            service.users()
            .messages()
            .list(
                userId="me",
                q=query,
                maxResults=batch_size,
                pageToken=page_token,
            )
            .execute()
        )

        messages = response.get("messages", [])
        if not messages:
            break

        for msg in messages:
            results.append({"id": msg["id"], "snippet": msg.get("snippet", "")})

        page_token = response.get("nextPageToken")
        if not page_token:
            break

    return results[:max_results]


def get_unique_headers(service: Any, keywords: List[str]) -> List[Dict[str, Any]]:
    """Convenience function to search and then extract unique headers."""
    messages = search_emails(service, keywords)
    message_ids = [m["id"] for m in messages]
    return get_email_headers(service, message_ids)


def get_email_headers(
    service: Any, message_ids: List[str]
) -> List[Dict[str, Any]]:
    """Fetch full messages for the given IDs and extract From/Subject headers.

    Returns a list of unique sender+subject pairs with counts and IDs, matching Header model.
    """
    header_counts: Dict[str, Dict[str, Any]] = {}

    for msg_id in message_ids:
        message = (
            service.users()
            .messages()
            .get(userId="me", id=msg_id, format="metadata", metadataHeaders=["From", "Subject"])
            .execute()
        )

        headers = message.get("payload", {}).get("headers", [])
        sender = ""
        subject = ""
        for header in headers:
            name = header.get("name", "").lower()
            if name == "from":
                sender = header.get("value", "")
            elif name == "subject":
                subject = header.get("value", "")

        key = f"{sender}||{subject}"
        if key in header_counts:
            header_counts[key]["message_count"] += 1
            header_counts[key]["message_ids"].append(msg_id)
        else:
            header_counts[key] = {
                "sender": sender,
                "subject_pattern": subject,
                "message_count": 1,
                "message_ids": [msg_id],
                "included": True,
            }

    return list(header_counts.values())


def _decode_body_part(part: Dict[str, Any]) -> Optional[str]:
    """Recursively search a MIME part tree for text content and decode it."""
    mime_type = part.get("mimeType", "")
    body_data = part.get("body", {}).get("data")

    if body_data and mime_type in ("text/html", "text/plain"):
        decoded = base64.urlsafe_b64decode(body_data).decode("utf-8", errors="replace")
        return decoded

    # Recurse into sub-parts
    for sub_part in part.get("parts", []):
        result = _decode_body_part(sub_part)
        if result:
            return result

    return None


def get_email_body(service: Any, message_id: str) -> str:
    """Fetch a full message and decode the body from base64.

    Checks parts for text/html first, then text/plain.
    Returns the decoded body string.
    """
    message = (
        service.users()
        .messages()
        .get(userId="me", id=message_id, format="full")
        .execute()
    )

    payload = message.get("payload", {})
    mime_type = payload.get("mimeType", "")

    # Simple single-part message
    body_data = payload.get("body", {}).get("data")
    if body_data and mime_type in ("text/html", "text/plain"):
        return base64.urlsafe_b64decode(body_data).decode("utf-8", errors="replace")

    # Multipart message: prefer text/html over text/plain
    parts = payload.get("parts", [])
    html_body: Optional[str] = None
    plain_body: Optional[str] = None

    for part in parts:
        part_mime = part.get("mimeType", "")
        part_data = part.get("body", {}).get("data")

        if part_data:
            decoded = base64.urlsafe_b64decode(part_data).decode("utf-8", errors="replace")
            if part_mime == "text/html" and html_body is None:
                html_body = decoded
            elif part_mime == "text/plain" and plain_body is None:
                plain_body = decoded

        # Check nested parts (e.g., multipart/alternative inside multipart/mixed)
        for sub_part in part.get("parts", []):
            result = _decode_body_part(sub_part)
            if result:
                sub_mime = sub_part.get("mimeType", "")
                if sub_mime == "text/html" and html_body is None:
                    html_body = result
                elif sub_mime == "text/plain" and plain_body is None:
                    plain_body = result

    if html_body:
        return html_body
    if plain_body:
        return plain_body

    # Last resort: try recursive decode on entire payload
    fallback = _decode_body_part(payload)
    return fallback or ""


def fetch_emails_since(
    service: Any,
    query: str,
    after_message_id: Optional[str] = None,
    max_results: int = 100,
) -> List[Dict[str, Any]]:
    """Search emails matching query. If after_message_id is provided, only
    return messages newer than that one.

    Gmail returns messages newest-first, so we collect messages until we hit
    the after_message_id, then stop.

    Returns a list of message dicts with 'id' and 'snippet'.
    """
    results: List[Dict[str, Any]] = []
    page_token: Optional[str] = None

    while len(results) < max_results:
        batch_size = min(max_results - len(results), 100)
        response = (
            service.users()
            .messages()
            .list(
                userId="me",
                q=query,
                maxResults=batch_size,
                pageToken=page_token,
            )
            .execute()
        )

        messages = response.get("messages", [])
        if not messages:
            break

        found_marker = False
        for msg in messages:
            if after_message_id and msg["id"] == after_message_id:
                found_marker = True
                break
            results.append({"id": msg["id"], "snippet": msg.get("snippet", "")})

        if found_marker:
            break

        page_token = response.get("nextPageToken")
        if not page_token:
            break

    return results[:max_results]
