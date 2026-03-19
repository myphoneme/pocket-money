from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.dependencies import get_current_user
from app.models.account_master import (
    AccountBalanceResponse,
    AccountMasterResponse,
    AccountMasterUpdate,
)
from app.services import account_master_service

router = APIRouter()


@router.get("/", response_model=List[AccountMasterResponse])
async def list_accounts(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[AccountMasterResponse]:
    """Return all account masters for the current user."""
    return await account_master_service.get_user_accounts(str(current_user["_id"]))


@router.get("/balances/all", response_model=List[AccountBalanceResponse])
async def get_all_balances(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[AccountBalanceResponse]:
    """Return computed balances for all of the user's accounts."""
    return await account_master_service.get_all_balances(str(current_user["_id"]))


@router.get("/{account_id}", response_model=AccountMasterResponse)
async def get_account(
    account_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> AccountMasterResponse:
    """Return a single account master."""
    account = await account_master_service.get_account_by_id(
        str(current_user["_id"]), account_id
    )
    if not account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )
    return account


@router.put("/{account_id}", response_model=AccountMasterResponse)
async def update_account(
    account_id: str,
    body: AccountMasterUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> AccountMasterResponse:
    """Update an account master's name, type, opening balance, etc.

    Maps new API field names → internal DB field names:
      account_name  → nickname
      typeofaccount → account_type
    """
    try:
        update_dict = body.model_dump(exclude_unset=True)
    except AttributeError:
        update_dict = body.dict(exclude_unset=True)

    # Map new schema names to internal DB field names
    if "account_name" in update_dict:
        update_dict["nickname"] = update_dict.pop("account_name")
    if "typeofaccount" in update_dict:
        update_dict["account_type"] = update_dict.pop("typeofaccount")

    updated = await account_master_service.update_account(
        str(current_user["_id"]), account_id, update_dict
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )
    return updated


@router.get("/{account_id}/balance", response_model=AccountBalanceResponse)
async def get_account_balance(
    account_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> AccountBalanceResponse:
    """Return the computed balance for a single account."""
    balance = await account_master_service.get_account_balance(
        str(current_user["_id"]), account_id
    )
    if not balance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )
    return balance


@router.delete("/{account_id}")
async def delete_account(
    account_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Delete an account master."""
    success = await account_master_service.delete_account(
        str(current_user["_id"]), account_id
    )
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )
    return {"status": "success"}
