"""Atomic inventory movement service with negative-stock & duplicate-transaction guards."""

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from backend.database import run_in_transaction
from backend.services.alert_service import sync_product_alerts
from backend.services.audit_service import log_audit
from backend.utils.serializers import utc_now
from backend.utils.validators import ApiError, parse_object_id, sanitize_string, validate_number


VALID_MOVEMENT_TYPES = (
    "stock_in",
    "stock_out",
    "adjustment_add",
    "adjustment_sub",
    "adjustment_set",
    "damaged",
    "expired",
)


def bump_sync_version(db, business_id, session=None):
    """Increment the business sync_version counter for lightweight polling updates."""
    db.businesses.update_one(
        {"_id": business_id},
        {"$inc": {"sync_version": 1}, "$set": {"last_synced_at": utc_now()}},
        session=session,
    )


def record_stock_movement(
    db,
    business_id,
    user,
    product_id,
    movement_type,
    quantity,
    reason="",
    reference="",
    unit_cost=None,
    idempotency_key=None,
    purchase_order_id=None,
    external_session=None,
):
    """
    Execute an atomic inventory change inside a MongoDB transaction (when supported),
    enforcing non-negative inventory quantities and idempotent transaction keys.
    """
    prod_oid = parse_object_id(product_id, "product ID")
    if movement_type not in VALID_MOVEMENT_TYPES:
        raise ApiError(f"Unsupported movement type: {movement_type}", 400, "VALIDATION_ERROR")

    qty = validate_number(
        quantity,
        field_name="Quantity",
        min_val=0,
        allow_zero=(movement_type == "adjustment_set"),
        as_int=True,
    )
    cleaned_reason = sanitize_string(reason, field_name="Reason", max_len=240)
    cleaned_ref = sanitize_string(reference, field_name="Reference", max_len=100)

    cleaned_idem = None
    if idempotency_key is not None and str(idempotency_key).strip():
        cleaned_idem = sanitize_string(str(idempotency_key), field_name="Idempotency key", max_len=120)

    # Check duplicate transaction before starting write
    if cleaned_idem:
        existing_tx = db.inventory_transactions.find_one(
            {"business_id": business_id, "idempotency_key": cleaned_idem}
        )
        if existing_tx:
            raise ApiError(
                "Duplicate transaction blocked: this operation has already been processed.",
                409,
                "DUPLICATE_TRANSACTION",
                {"existing_transaction_id": str(existing_tx["_id"])},
            )

    def _execute(session):
        now = utc_now()
        product = db.products.find_one(
            {"_id": prod_oid, "business_id": business_id},
            session=session,
        )
        if not product:
            raise ApiError("Product not found.", 404, "PRODUCT_NOT_FOUND")
        if product.get("status") != "active":
            raise ApiError(
                "Cannot modify inventory for an archived product.",
                400,
                "PRODUCT_ARCHIVED",
            )

        current_qty = int(product.get("quantity", 0))

        if movement_type in ("stock_in", "adjustment_add"):
            delta = qty
            updated = db.products.find_one_and_update(
                {"_id": prod_oid, "business_id": business_id, "status": "active"},
                {"$inc": {"quantity": delta}, "$set": {"updated_at": now}},
                return_document=ReturnDocument.AFTER,
                session=session,
            )
            previous_qty = int(updated["quantity"]) - delta
        elif movement_type in ("stock_out", "adjustment_sub", "damaged", "expired"):
            delta = -qty
            # Atomic conditional update guarantees quantity never drops below 0
            updated = db.products.find_one_and_update(
                {
                    "_id": prod_oid,
                    "business_id": business_id,
                    "status": "active",
                    "quantity": {"$gte": qty},
                },
                {"$inc": {"quantity": delta}, "$set": {"updated_at": now}},
                return_document=ReturnDocument.AFTER,
                session=session,
            )
            if not updated:
                latest = db.products.find_one(
                    {"_id": prod_oid, "business_id": business_id}, session=session
                )
                avail = int(latest.get("quantity", 0)) if latest else 0
                raise ApiError(
                    f"Insufficient stock for {product['name']}. Available: {avail}, Requested: {qty}.",
                    409,
                    "INSUFFICIENT_STOCK",
                    {"available": avail, "requested": qty},
                )
            previous_qty = int(updated["quantity"]) + qty
        else:
            # adjustment_set with optimistic concurrency check on current quantity
            delta = qty - current_qty
            updated = db.products.find_one_and_update(
                {
                    "_id": prod_oid,
                    "business_id": business_id,
                    "status": "active",
                    "quantity": current_qty,
                },
                {"$set": {"quantity": qty, "updated_at": now}},
                return_document=ReturnDocument.AFTER,
                session=session,
            )
            if not updated:
                raise ApiError(
                    "Concurrent inventory modification detected. Please retry.",
                    409,
                    "CONCURRENT_CONFLICT",
                )
            previous_qty = current_qty

        new_qty = int(updated["quantity"])
        effective_unit_cost = (
            validate_number(unit_cost, "Unit cost", min_val=0, allow_zero=True)
            if unit_cost is not None
            else float(product.get("purchase_price", 0.0))
        )
        total_value = round(abs(delta) * effective_unit_cost, 2)

        tx_doc = {
            "business_id": business_id,
            "product_id": prod_oid,
            "product_name": product["name"],
            "product_sku": product["sku"],
            "type": movement_type,
            "quantity_change": delta,
            "quantity_abs": abs(delta),
            "previous_quantity": previous_qty,
            "new_quantity": new_qty,
            "unit_cost": effective_unit_cost,
            "total_value": total_value,
            "reason": cleaned_reason or movement_type.replace("_", " ").title(),
            "reference": cleaned_ref,
            "purchase_order_id": purchase_order_id,
            "performed_by": {
                "user_id": user["_id"],
                "name": user.get("name", ""),
                "email": user.get("email", ""),
                "role": user.get("role", ""),
            },
            "created_at": now,
        }
        if cleaned_idem:
            tx_doc["idempotency_key"] = cleaned_idem

        try:
            res = db.inventory_transactions.insert_one(tx_doc, session=session)
            tx_doc["_id"] = res.inserted_id
        except DuplicateKeyError:
            raise ApiError(
                "Duplicate transaction blocked: idempotency key already used.",
                409,
                "DUPLICATE_TRANSACTION",
            )

        sync_product_alerts(db, business_id, updated, session=session)

        log_audit(
            db,
            business_id,
            user,
            f"inventory.{movement_type}",
            "product",
            prod_oid,
            f"{movement_type.replace('_', ' ').title()} of {abs(delta)} units for {product['name']} ({previous_qty} -> {new_qty})",
            {
                "sku": product["sku"],
                "previous_quantity": previous_qty,
                "new_quantity": new_qty,
                "delta": delta,
                "reference": cleaned_ref,
            },
            session=session,
        )

        bump_sync_version(db, business_id, session=session)
        return tx_doc, updated

    if external_session is not None:
        return _execute(external_session)
    return run_in_transaction(_execute)
