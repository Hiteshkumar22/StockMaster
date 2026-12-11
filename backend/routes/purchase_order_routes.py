"""Purchase order management with atomic idempotent receipt and cancellation."""

import random
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo import ReturnDocument

from backend.auth import require_auth, require_roles
from backend.database import get_db, run_in_transaction
from backend.services.alert_service import sync_all_alerts, sync_po_alert
from backend.services.audit_service import log_audit
from backend.services.inventory_service import bump_sync_version, record_stock_movement
from backend.utils.serializers import serialize_doc, serialize_list, utc_now
from backend.utils.validators import (
    ApiError,
    escape_regex,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
    validate_number,
)

po_bp = Blueprint("purchase_orders", __name__, url_prefix="/api/purchase-orders")


def _generate_po_number(db, biz_id):
    year = utc_now().year
    count = db.purchase_orders.count_documents({"business_id": biz_id}) + 1
    for offset in range(10):
        candidate = f"PO-{year}-{1000 + count + offset}"
        if not db.purchase_orders.find_one({"business_id": biz_id, "po_number": candidate}):
            return candidate
    return f"PO-{year}-{random.randint(10000, 99999)}"


@po_bp.route("", methods=["GET"])
@require_auth
def list_purchase_orders():
    """List purchase orders filtered by status or search query."""
    db = get_db()
    biz_id = g.business_id
    status = request.args.get("status", "all").strip()
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)

    query = {"business_id": biz_id}
    if status in ("pending", "received", "cancelled"):
        query["status"] = status
    if search:
        pattern = escape_regex(search)
        query["$or"] = [
            {"po_number": {"$regex": pattern, "$options": "i"}},
            {"supplier_name": {"$regex": pattern, "$options": "i"}},
            {"notes": {"$regex": pattern, "$options": "i"}},
        ]

    orders = list(db.purchase_orders.find(query).sort("created_at", -1))
    return jsonify({"purchase_orders": serialize_list(orders)})


@po_bp.route("/<po_id>", methods=["GET"])
@require_auth
def get_purchase_order(po_id):
    """Fetch a single purchase order detail."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    po = db.purchase_orders.find_one({"_id": po_oid, "business_id": g.business_id})
    if not po:
        raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
    return jsonify({"purchase_order": serialize_doc(po)})


@po_bp.route("", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def create_purchase_order():
    """Create a multi-item purchase order and compute total amount on the server."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    biz_id = g.business_id

    sup_oid = parse_object_id(data.get("supplier_id"), "supplier")
    supplier = db.suppliers.find_one({"_id": sup_oid, "business_id": biz_id, "status": "active"})
    if not supplier:
        raise ApiError("Active supplier not found.", 404, "SUPPLIER_NOT_FOUND")

    raw_items = data.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise ApiError("At least one product line item is required.", 400, "VALIDATION_ERROR")

    line_items = []
    seen_products = set()
    total_amount = 0.0

    for entry in raw_items:
        if not isinstance(entry, dict):
            raise ApiError("Invalid item format.", 400, "VALIDATION_ERROR")
        prod_oid = parse_object_id(entry.get("product_id"), "product")
        if str(prod_oid) in seen_products:
            raise ApiError("Duplicate product line in purchase order. Combine quantities instead.", 400, "VALIDATION_ERROR")
        seen_products.add(str(prod_oid))

        product = db.products.find_one({"_id": prod_oid, "business_id": biz_id, "status": "active"})
        if not product:
            raise ApiError("One or more selected products were not found or are archived.", 404, "PRODUCT_NOT_FOUND")

        qty = validate_number(entry.get("quantity"), "Order quantity", min_val=0, allow_zero=False, as_int=True)
        unit_cost = validate_number(
            entry.get("unit_cost", product["purchase_price"]),
            "Unit cost",
            min_val=0,
            allow_zero=True,
        )
        line_total = round(qty * unit_cost, 2)
        total_amount = round(total_amount + line_total, 2)

        line_items.append(
            {
                "product_id": prod_oid,
                "product_name": product["name"],
                "sku": product["sku"],
                "quantity": qty,
                "unit_cost": unit_cost,
                "line_total": line_total,
            }
        )

    notes = sanitize_string(data.get("notes", ""), "Notes", max_len=400)
    now = utc_now()
    po_doc = {
        "_id": ObjectId(),
        "business_id": biz_id,
        "po_number": _generate_po_number(db, biz_id),
        "supplier_id": sup_oid,
        "supplier_name": supplier["name"],
        "status": "pending",
        "notes": notes,
        "items": line_items,
        "total_amount": total_amount,
        "created_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
        "received_by": None,
        "received_at": None,
        "created_at": now,
        "updated_at": now,
    }

    db.purchase_orders.insert_one(po_doc)
    sync_po_alert(db, biz_id, po_doc)
    sync_all_alerts(db, biz_id)
    log_audit(
        db,
        biz_id,
        g.current_user,
        "purchase_order.created",
        "purchase_order",
        po_doc["_id"],
        f"Created {po_doc['po_number']} for {supplier['name']} (Total: {total_amount:.2f})",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Purchase order created.", "purchase_order": serialize_doc(po_doc)}), 201


@po_bp.route("/<po_id>/receive", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def receive_purchase_order(po_id):
    """
    Atomically transition a pending PO to received and credit stock for every item.
    Conditional status check ('pending' -> 'received') guarantees receiving twice cannot double stock.
    """
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    biz_id = g.business_id

    def _receive(session):
        now = utc_now()
        # Atomic compare-and-swap on status == "pending" prevents duplicate receipt races
        po = db.purchase_orders.find_one_and_update(
            {"_id": po_oid, "business_id": biz_id, "status": "pending"},
            {
                "$set": {
                    "status": "received",
                    "received_by": {
                        "user_id": g.current_user["_id"],
                        "name": g.current_user["name"],
                    },
                    "received_at": now,
                    "updated_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
            session=session,
        )
        if not po:
            existing = db.purchase_orders.find_one(
                {"_id": po_oid, "business_id": biz_id}, session=session
            )
            if not existing:
                raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
            raise ApiError(
                f"Purchase order {existing['po_number']} has already been {existing['status']} and cannot be received again.",
                409,
                "PO_ALREADY_PROCESSED",
            )

        for idx, item in enumerate(po.get("items", [])):
            record_stock_movement(
                db=db,
                business_id=biz_id,
                user=g.current_user,
                product_id=item["product_id"],
                movement_type="stock_in",
                quantity=item["quantity"],
                reason=f"Purchase Order {po['po_number']} received ({po['supplier_name']})",
                reference=po["po_number"],
                unit_cost=item["unit_cost"],
                idempotency_key=f"po-receive-{str(po_oid)}-{str(item['product_id'])}-{idx}",
                purchase_order_id=po_oid,
                external_session=session,
            )

        sync_po_alert(db, biz_id, po, session=session)
        log_audit(
            db,
            biz_id,
            g.current_user,
            "purchase_order.received",
            "purchase_order",
            po_oid,
            f"Received {po['po_number']} and updated inventory for {len(po['items'])} product(s)",
            session=session,
        )
        bump_sync_version(db, biz_id, session=session)
        return po

    po = run_in_transaction(_receive)
    sync_all_alerts(db, biz_id)
    return jsonify(
        {
            "message": f"Purchase order {po['po_number']} received and inventory updated.",
            "purchase_order": serialize_doc(po),
        }
    )


@po_bp.route("/<po_id>/cancel", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def cancel_purchase_order(po_id):
    """Cancel an eligible pending purchase order."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    biz_id = g.business_id

    now = utc_now()
    po = db.purchase_orders.find_one_and_update(
        {"_id": po_oid, "business_id": biz_id, "status": "pending"},
        {
            "$set": {
                "status": "cancelled",
                "cancelled_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "cancelled_at": now,
                "updated_at": now,
            }
        },
        return_document=ReturnDocument.AFTER,
    )
    if not po:
        existing = db.purchase_orders.find_one({"_id": po_oid, "business_id": biz_id})
        if not existing:
            raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
        raise ApiError(
            f"Only pending purchase orders can be cancelled (current status: {existing['status']}).",
            409,
            "PO_CANNOT_CANCEL",
        )

    sync_po_alert(db, biz_id, po)
    sync_all_alerts(db, biz_id)
    log_audit(
        db,
        biz_id,
        g.current_user,
        "purchase_order.cancelled",
        "purchase_order",
        po_oid,
        f"Cancelled purchase order {po['po_number']}",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": f"Purchase order {po['po_number']} cancelled.", "purchase_order": serialize_doc(po)})
