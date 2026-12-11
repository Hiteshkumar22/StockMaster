"""Smart inventory alert synchronization service."""

from backend.utils.serializers import utc_now


def _upsert_alert(db, business_id, alert_key, alert_type, severity, title, message, entity_type, entity_id, meta=None, session=None):
    """Create or refresh an active alert while preserving read state if unchanged."""
    now = utc_now()
    existing = db.notifications.find_one(
        {"business_id": business_id, "alert_key": alert_key, "is_resolved": False},
        session=session,
    )
    if existing:
        db.notifications.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "type": alert_type,
                    "severity": severity,
                    "title": title,
                    "message": message,
                    "meta": meta or {},
                    "updated_at": now,
                }
            },
            session=session,
        )
        return existing["_id"]

    result = db.notifications.insert_one(
        {
            "business_id": business_id,
            "alert_key": alert_key,
            "type": alert_type,
            "severity": severity,
            "title": title,
            "message": message,
            "entity_type": entity_type,
            "entity_id": str(entity_id),
            "meta": meta or {},
            "is_read": False,
            "is_resolved": False,
            "created_at": now,
            "updated_at": now,
        },
        session=session,
    )
    return result.inserted_id


def _resolve_alert(db, business_id, alert_key, session=None):
    """Mark an alert key as resolved when the underlying condition clears."""
    db.notifications.update_many(
        {"business_id": business_id, "alert_key": alert_key, "is_resolved": False},
        {"$set": {"is_resolved": True, "resolved_at": utc_now()}},
        session=session,
    )


def sync_product_alerts(db, business_id, product, session=None):
    """
    Evaluate a single product's stock state and sync out_of_stock, low_stock,
    and restock_required alerts.
    """
    pid = str(product["_id"])
    qty = int(product.get("quantity", 0))
    min_level = int(product.get("min_stock_level", 0))
    status = product.get("status", "active")

    out_key = f"out_of_stock:{pid}"
    low_key = f"low_stock:{pid}"
    restock_key = f"restock_required:{pid}"

    if status != "active":
        _resolve_alert(db, business_id, out_key, session=session)
        _resolve_alert(db, business_id, low_key, session=session)
        _resolve_alert(db, business_id, restock_key, session=session)
        return

    # Check whether a pending PO already includes this product
    pending_po = db.purchase_orders.find_one(
        {
            "business_id": business_id,
            "status": "pending",
            "items.product_id": product["_id"],
        },
        session=session,
    )

    if qty <= 0:
        _upsert_alert(
            db,
            business_id,
            out_key,
            "out_of_stock",
            "critical",
            f"Out of Stock: {product['name']}",
            f"SKU {product['sku']} has 0 units remaining. Immediate restock required.",
            "product",
            pid,
            {"sku": product["sku"], "quantity": qty, "min_stock_level": min_level},
            session=session,
        )
        _resolve_alert(db, business_id, low_key, session=session)
    elif qty <= min_level:
        _resolve_alert(db, business_id, out_key, session=session)
        _upsert_alert(
            db,
            business_id,
            low_key,
            "low_stock",
            "warning",
            f"Low Stock: {product['name']}",
            f"Only {qty} units left (minimum threshold: {min_level}).",
            "product",
            pid,
            {"sku": product["sku"], "quantity": qty, "min_stock_level": min_level},
            session=session,
        )
    else:
        _resolve_alert(db, business_id, out_key, session=session)
        _resolve_alert(db, business_id, low_key, session=session)

    # Restock required when at/below min level and no pending purchase order exists
    if qty <= min_level and not pending_po:
        suggested = max(min_level * 2 - qty, 10)
        _upsert_alert(
            db,
            business_id,
            restock_key,
            "restock_required",
            "warning" if qty > 0 else "critical",
            f"Restock Recommended: {product['name']}",
            f"No pending purchase order found. Suggested reorder: {suggested} units.",
            "product",
            pid,
            {"sku": product["sku"], "suggested_order": suggested},
            session=session,
        )
    else:
        _resolve_alert(db, business_id, restock_key, session=session)


def sync_po_alert(db, business_id, po_doc, session=None):
    """Sync pending purchase order alert state."""
    po_id = str(po_doc["_id"])
    po_key = f"pending_po:{po_id}"
    if po_doc.get("status") == "pending":
        _upsert_alert(
            db,
            business_id,
            po_key,
            "pending_po",
            "info",
            f"Pending Order: {po_doc['po_number']}",
            f"Purchase order from {po_doc.get('supplier_name', 'Supplier')} awaiting receipt (Total: {po_doc.get('total_amount', 0):.2f}).",
            "purchase_order",
            po_id,
            {"po_number": po_doc["po_number"], "total_amount": po_doc.get("total_amount", 0)},
            session=session,
        )
    else:
        _resolve_alert(db, business_id, po_key, session=session)


def sync_all_alerts(db, business_id):
    """Recompute all smart inventory alerts for a business workspace."""
    products = list(db.products.find({"business_id": business_id}))
    for product in products:
        sync_product_alerts(db, business_id, product)

    pos = list(db.purchase_orders.find({"business_id": business_id}))
    for po in pos:
        sync_po_alert(db, business_id, po)
