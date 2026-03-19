from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from .config import settings

client: AsyncIOMotorClient = None
db: AsyncIOMotorDatabase = None


async def connect_db():
    global client, db
    client = AsyncIOMotorClient(settings.mongodb_url)
    db = client[settings.mongodb_database]
    # Create indexes
    await db.users.create_index("google_id", unique=True)
    await db.transactions.create_index("gmail_message_id", unique=True)
    await db.transactions.create_index([("user_id", 1), ("date_time", -1)])
    await db.email_accounts.create_index("user_id")
    await db.category_mappings.create_index("user_id")
    await db.template_masters.create_index(
        [("sender", 1), ("subject_pattern", 1)], unique=True
    )
    await db.account_masters.create_index(
        [("user_id", 1), ("masked_identifier", 1)], unique=True
    )
    await db.transactions.create_index(
        [("user_id", 1), ("account_no", 1), ("date_time", -1)]
    )
    # ── Drop old user-scoped indexes (may not exist; ignore errors) ──────────
    try:
        await db.merchant_masters.drop_index("user_id_1_merchant_name_1")
    except Exception:
        pass
    try:
        await db.category_masters.drop_index("user_id_1_name_1")
    except Exception:
        pass

    # ── Global unique indexes (merchants & categories are now shared) ─────────
    await db.merchant_masters.create_index("merchant_name", unique=True)
    await db.category_masters.create_index("name", unique=True)


async def close_db():
    global client
    if client:
        client.close()


def get_db() -> AsyncIOMotorDatabase:
    return db
