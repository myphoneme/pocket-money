from __future__ import annotations
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.dependencies import get_current_user
from app.models.category_master import CategoryMasterCreate, CategoryMasterResponse
from app.services import category_master_service

router = APIRouter()


def _to_response(doc: Dict[str, Any]) -> CategoryMasterResponse:
    return CategoryMasterResponse(
        id=doc["_id"],
        name=doc["name"],
    )


@router.get("/", response_model=List[CategoryMasterResponse])
async def list_categories(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[CategoryMasterResponse]:
    """Return all global categories (shared across all users)."""
    docs = await category_master_service.get_categories()
    return [_to_response(doc) for doc in docs]


@router.post("/", response_model=CategoryMasterResponse, status_code=status.HTTP_201_CREATED)
async def create_category(
    body: CategoryMasterCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> CategoryMasterResponse:
    """Create a new global category (or return existing if name already exists)."""
    result = await category_master_service.find_or_create_category(body.name)
    return _to_response(result)


@router.put("/{category_id}", response_model=CategoryMasterResponse)
async def update_category(
    category_id: str,
    updates: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> CategoryMasterResponse:
    """Update a global category's name."""
    updated = await category_master_service.update_category(category_id, updates)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )
    return _to_response(updated)


@router.delete("/{category_id}")
async def delete_category(
    category_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Delete a global category."""
    success = await category_master_service.delete_category(category_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )
    return {"status": "success"}
