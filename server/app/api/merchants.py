from __future__ import annotations
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.dependencies import get_current_user
from app.models.merchant_master import MerchantMasterCreate, MerchantMasterResponse
from app.services import merchant_service

router = APIRouter()


def _to_response(m: Dict[str, Any]) -> MerchantMasterResponse:
    return MerchantMasterResponse(
        id=m["_id"],
        merchant_name=m.get("display_name") or m["merchant_name"],
        category_id=m.get("category_id"),
        category_name=m.get("category_name") or m.get("category"),
    )


@router.get("/", response_model=List[MerchantMasterResponse])
async def list_merchants(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[MerchantMasterResponse]:
    """Return all global merchants (shared across all users)."""
    docs = await merchant_service.get_merchants()
    return [_to_response(m) for m in docs]


@router.post("/", response_model=MerchantMasterResponse, status_code=status.HTTP_201_CREATED)
async def create_merchant(
    body: MerchantMasterCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> MerchantMasterResponse:
    """Create (or update) a global merchant master."""
    result = await merchant_service.find_or_create_merchant(
        body.merchant_name,
        category_id=body.category_id,
        category_name=body.category_name,
    )
    return _to_response(result)


@router.put("/{merchant_id}", response_model=MerchantMasterResponse)
async def update_merchant(
    merchant_id: str,
    updates: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> MerchantMasterResponse:
    """Update a global merchant (e.g. change category)."""
    updated = await merchant_service.update_merchant(merchant_id, updates)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Merchant not found.",
        )
    return _to_response(updated)


@router.delete("/{merchant_id}")
async def delete_merchant(
    merchant_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Delete a global merchant master."""
    success = await merchant_service.delete_merchant(merchant_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Merchant not found.",
        )
    return {"status": "success"}
