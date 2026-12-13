"""MongoDB Atlas connection manager, index bootstrapper, and transaction helper."""

import threading
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.errors import OperationFailure, PyMongoError
from backend.config import Config
from backend.utils.validators import ApiError

_lock = threading.Lock()
_client = None
_db = None
_indexes_ready = False


def init_db(custom_db, custom_client=None):
    """
    Inject a custom database instance (used by automated tests with mongomock).
    """
    global _client, _db, _indexes_ready
    with _lock:
        _client = custom_client
        _db = custom_db
        _indexes_ready = False
        ensure_indexes(_db)
        _indexes_ready = True


def get_client():
    """Return a cached MongoClient optimized for serverless connection pooling."""
    global _client
    if _client is not None:
        return _client
    if not Config.MONGO_URI:
        raise ApiError(
            "Database connection is not configured. Please set MONGO_URI in environment variables.",
            503,
            "DB_NOT_CONFIGURED",
        )
    with _lock:
        if _client is None:
            _client = MongoClient(
                Config.MONGO_URI,
                maxPoolSize=10,
                minPoolSize=0,
                serverSelectionTimeoutMS=5000,
                connectTimeoutMS=5000,
                retryWrites=True,
            )
    return _client


def get_db():
    """Return the configured MongoDB database handle and ensure indexes exist."""
    global _db, _indexes_ready
    if _db is not None:
        if not _indexes_ready:
            ensure_indexes(_db)
            _indexes_ready = True
        return _db

    client = get_client()
    db = client[Config.MONGO_DB_NAME]
    with _lock:
        _db = db
        if not _indexes_ready:
            ensure_indexes(_db)
            _indexes_ready = True
    return _db


def ensure_indexes(db):
    """Create indexes for performance, uniqueness, and business-level isolation."""
    # Businesses
    db.businesses.create_index([("slug", ASCENDING)], unique=True)

    # Users
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("business_id", ASCENDING), ("role", ASCENDING)])

    # Categories (unique name per business)
    db.categories.create_index(
        [("business_id", ASCENDING), ("name_lower", ASCENDING)], unique=True
    )

    # Suppliers (unique email per business when email is provided)
    db.suppliers.create_index([("business_id", ASCENDING), ("status", ASCENDING)])
    db.suppliers.create_index(
        [("business_id", ASCENDING), ("email_lower", ASCENDING)],
        unique=True,
        partialFilterExpression={"email_lower": {"$gt": ""}},
    )

    # Products (unique SKU and unique non-empty barcode per business)
    db.products.create_index(
        [("business_id", ASCENDING), ("sku_upper", ASCENDING)], unique=True
    )
    db.products.create_index(
        [("business_id", ASCENDING), ("barcode", ASCENDING)],
        unique=True,
        partialFilterExpression={"barcode": {"$gt": ""}},
    )
    db.products.create_index(
        [("business_id", ASCENDING), ("status", ASCENDING), ("category_id", ASCENDING)]
    )
    db.products.create_index([("business_id", ASCENDING), ("quantity", ASCENDING)])

    # Inventory Transactions (idempotency_key prevents duplicate stock transactions)
    db.inventory_transactions.create_index(
        [("business_id", ASCENDING), ("idempotency_key", ASCENDING)],
        unique=True,
        partialFilterExpression={"idempotency_key": {"$type": "string"}},
    )
    db.inventory_transactions.create_index(
        [("business_id", ASCENDING), ("product_id", ASCENDING), ("created_at", DESCENDING)]
    )
    db.inventory_transactions.create_index(
        [("business_id", ASCENDING), ("type", ASCENDING), ("created_at", DESCENDING)]
    )

    # Purchase Orders
    db.purchase_orders.create_index(
        [("business_id", ASCENDING), ("po_number", ASCENDING)], unique=True
    )
    db.purchase_orders.create_index(
        [("business_id", ASCENDING), ("status", ASCENDING), ("created_at", DESCENDING)]
    )
    db.purchase_orders.create_index(
        [("business_id", ASCENDING), ("supplier_id", ASCENDING)]
    )
    db.purchase_orders.create_index(
        [("supplier_business_id", ASCENDING), ("status", ASCENDING), ("created_at", DESCENDING)]
    )

    # Supplier Wholesale Product Listings (B2B Marketplace)
    db.supplier_products.create_index(
        [("supplier_business_id", ASCENDING), ("sku_upper", ASCENDING)], unique=True
    )
    db.supplier_products.create_index(
        [("status", ASCENDING), ("category_name", ASCENDING)]
    )
    db.supplier_products.create_index([("supplier_business_id", ASCENDING), ("status", ASCENDING)])

    # POS Sales & Customer Bills
    db.sales.create_index(
        [("business_id", ASCENDING), ("bill_number", ASCENDING)], unique=True
    )
    db.sales.create_index(
        [("business_id", ASCENDING), ("idempotency_key", ASCENDING)],
        unique=True,
        partialFilterExpression={"idempotency_key": {"$type": "string"}},
    )
    db.sales.create_index(
        [("business_id", ASCENDING), ("created_at", DESCENDING)]
    )

    # Business Expenses
    db.expenses.create_index(
        [("business_id", ASCENDING), ("expense_date", DESCENDING)]
    )

    # Payment Records (Shopkeeper <-> Supplier and Customer -> Shopkeeper)
    db.payment_records.create_index(
        [("business_id", ASCENDING), ("created_at", DESCENDING)]
    )
    db.payment_records.create_index(
        [("counterparty_business_id", ASCENDING), ("created_at", DESCENDING)]
    )
    db.payment_records.create_index(
        [("related_type", ASCENDING), ("related_id", ASCENDING)]
    )

    # Employee Invitations
    db.invitations.create_index([("invite_code", ASCENDING)], unique=True)
    db.invitations.create_index([("business_id", ASCENDING), ("status", ASCENDING)])

    # Notifications / Smart Alerts
    db.notifications.create_index(
        [("business_id", ASCENDING), ("is_read", ASCENDING), ("created_at", DESCENDING)]
    )
    db.notifications.create_index(
        [("business_id", ASCENDING), ("alert_key", ASCENDING)]
    )

    # Audit Logs
    db.audit_logs.create_index(
        [("business_id", ASCENDING), ("created_at", DESCENDING)]
    )
    db.audit_logs.create_index(
        [("business_id", ASCENDING), ("entity_type", ASCENDING), ("entity_id", ASCENDING)]
    )

    # Settings (one settings document per business)
    db.settings.create_index([("business_id", ASCENDING)], unique=True)


def run_in_transaction(callback):
    """
    Execute `callback(session)` inside a MongoDB multi-document transaction when
    connected to a replica set (such as MongoDB Atlas). Falls back cleanly to
    session=None when running against standalone/mock drivers without transactions.
    """
    client = _client
    if client is None:
        return callback(None)

    try:
        with client.start_session() as session:
            with session.start_transaction():
                return callback(session)
    except (NotImplementedError, AttributeError):
        # mongomock does not implement start_session/transactions
        return callback(None)
    except OperationFailure as exc:
        # Code 20 / IllegalOperation occurs on standalone mongod without replica set
        if getattr(exc, "code", None) in (20, 263) or "replica set" in str(exc).lower():
            return callback(None)
        raise
    except PyMongoError:
        raise
