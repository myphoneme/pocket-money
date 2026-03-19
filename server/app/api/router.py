from fastapi import APIRouter
from . import accounts, auth, email, transactions, merchants, categories, global_templates

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(email.router, prefix="/email", tags=["email"])
api_router.include_router(transactions.router, prefix="/transactions", tags=["transactions"])
api_router.include_router(accounts.router, prefix="/accounts", tags=["accounts"])
api_router.include_router(merchants.router, prefix="/merchants", tags=["merchants"])
api_router.include_router(categories.router, prefix="/categories", tags=["categories"])
api_router.include_router(global_templates.router, prefix="/global-templates", tags=["global-templates"])
