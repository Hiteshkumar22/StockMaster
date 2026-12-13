"""Purchase order & B2B order lifecycle management with atomic stock reservation & receipt."""

import random
from urllib.parse import quote
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo import ReturnDocument

from backend.auth import require_auth, require_business_type, require_roles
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
    validate_enum,
    validate_number,
)

po_bp = Blueprint("purchase_orders", __name__, url_prefix="/api/purchase-orders")

ALL_PO_STATUSES = (
    "pending",
    "accepted",
    "rejected",
    "packed",
    "dispatched",
    "delivered",
    "received",
    "cancelled",
)

SUPPLIER_TRANSITIONS = {
    "accepted": ("pending",),
    "rejected": ("pending",),
    "packed": ("accepted",),
    "dispatched": ("packed", "accepted"),
    "delivered": ("dispatched",),
}


def _generate_po_number(db, biz_id):
    year = utc_now().year
    count = db.purchase_orders.count_documents({"business_id": biz_id}) + 1
    for offset in range(15):
        candidate = f"PO-{year}-{1000 + count + offset}"
        if not db.purchase_orders.find_one({"business_id": biz_id, "po_number": candidate}):
            return candidate
    return f"PO-{year}-{random.randint(10000, 99999)}"


def _push_notification(db, target_business_id, n_type, severity, title, message, entity_type, entity_id, meta=None, session=None):
    """Create a real-time in-app notification for either Shopkeeper or Supplier."""
    now = utc_now()
    db.notifications.insert_one(
        {
            "business_id": target_business_id,
            "alert_key": f"{n_type}:{str(entity_id)}:{int(now.timestamp())}",
            "type": n_type,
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
    bump_sync_version(db, target_business_id, session=session)


def _ensure_shop_category_and_supplier(db, shop_biz_id, category_name, supplier_biz, session=None):
    """Ensure the shop has a matching category and supplier directory record when receiving B2B goods."""
    now = utc_now()
    cat_name = category_name or "General"
    cat = db.categories.find_one(
        {"business_id": shop_biz_id, "name_lower": cat_name.lower()},
        session=session,
    )
    if not cat:
        cat = {
            "_id": ObjectId(),
            "business_id": shop_biz_id,
            "name": cat_name,
            "name_lower": cat_name.lower(),
            "description": f"Auto-created from supplier purchase ({cat_name})",
            "color": "#2563eb",
            "created_at": now,
            "updated_at": now,
        }
        db.categories.insert_one(cat, session=session)

    sup_id = None
    sup_name = supplier_biz["name"] if supplier_biz else ""
    if supplier_biz:
        sup_email = (supplier_biz.get("email") or "").lower()
        existing_sup = db.suppliers.find_one(
            {"business_id": shop_biz_id, "name": sup_name},
            session=session,
        )
        if not existing_sup and sup_email:
            existing_sup = db.suppliers.find_one(
                {"business_id": shop_biz_id, "email_lower": sup_email},
                session=session,
            )
        if existing_sup:
            sup_id = existing_sup["_id"]
        else:
            sup_id = ObjectId()
            db.suppliers.insert_one(
                {
                    "_id": sup_id,
                    "business_id": shop_biz_id,
                    "linked_supplier_business_id": supplier_biz["_id"],
                    "name": sup_name,
                    "contact_person": sup_name,
                    "phone": supplier_biz.get("phone") or "+91 00000 00000",
                    "email": sup_email or f"vendor-{str(sup_id)[-6:]}@stockmaster.local",
                    "email_lower": sup_email or f"vendor-{str(sup_id)[-6:]}@stockmaster.local",
                    "address": supplier_biz.get("address", ""),
                    "status": "active",
                    "created_at": now,
                    "updated_at": now,
                },
                session=session,
            )

    return cat, sup_id, sup_name


@po_bp.route("", methods=["GET"])
@require_auth
def list_purchase_orders():
    """List purchase orders for the current Shopkeeper (supports all B2B & manual statuses)."""
    db = get_db()
    biz_id = g.business_id
    status = request.args.get("status", "all").strip()
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)

    query = {"business_id": biz_id}
    if status in ALL_PO_STATUSES:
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


@po_bp.route("/supplier", methods=["GET"])
@require_auth
@require_business_type("supplier")
def list_supplier_orders():
    """List incoming B2B purchase orders for the authenticated Supplier."""
    db = get_db()
    status = request.args.get("status", "all").strip()
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)

    query = {"supplier_business_id": g.business_id}
    if status in ALL_PO_STATUSES:
        query["status"] = status
    if search:
        pat = escape_regex(search)
        query["$or"] = [
            {"po_number": {"$regex": pat, "$options": "i"}},
            {"shop_name": {"$regex": pat, "$options": "i"}},
            {"notes": {"$regex": pat, "$options": "i"}},
        ]

    orders = list(db.purchase_orders.find(query).sort("created_at", -1))
    return jsonify({"purchase_orders": serialize_list(orders)})


@po_bp.route("/<po_id>", methods=["GET"])
@require_auth
def get_purchase_order(po_id):
    """Fetch a single purchase order detail (accessible by owning shop or target supplier)."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    po = db.purchase_orders.find_one(
        {
            "_id": po_oid,
            "$or": [{"business_id": g.business_id}, {"supplier_business_id": g.business_id}],
        }
    )
    if not po:
        raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
    return jsonify({"purchase_order": serialize_doc(po)})


@po_bp.route("", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def create_purchase_order():
    """
    Create an internal/manual purchase order for suppliers not registered on StockMaster.
    Preserves backward compatibility with existing SKU-linked manual POs.
    """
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
    payment_method = validate_enum(
        data.get("payment_method", "cod"),
        ("cod", "upi", "pay_later", "bank_transfer"),
        "Payment method",
    )
    now = utc_now()
    po_doc = {
        "_id": ObjectId(),
        "business_id": biz_id,
        "order_mode": "manual",
        "shop_name": g.business["name"],
        "po_number": _generate_po_number(db, biz_id),
        "supplier_id": sup_oid,
        "supplier_name": supplier["name"],
        "supplier_business_id": None,
        "status": "pending",
        "status_history": [
            {
                "status": "pending",
                "note": "Internal purchase record created (external supplier)",
                "updated_by": g.current_user["name"],
                "timestamp": now,
            }
        ],
        "payment_method": payment_method,
        "payment_status": "unpaid",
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
        f"Created manual PO {po_doc['po_number']} for {supplier['name']} (Total: {total_amount:.2f})",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Internal purchase order recorded.", "purchase_order": serialize_doc(po_doc)}), 201


@po_bp.route("/b2b", methods=["POST"])
@require_auth
@require_business_type("shop")
@require_roles("Admin", "Manager")
def create_b2b_marketplace_order():
    """
    Place live B2B order(s) from the Marketplace cart.
    - Automatically splits items across multiple suppliers into separate POs.
    - Atomically reserves supplier stock to prevent overselling.
    - Sends real-time in-app notifications to each Supplier.
    """
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    raw_items = data.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise ApiError("Your marketplace cart is empty.", 400, "VALIDATION_ERROR")

    delivery_address = sanitize_string(
        data.get("delivery_address") or g.business.get("address") or g.business["name"],
        "Delivery address",
        min_len=3,
        max_len=300,
        required=True,
    )
    payment_method = validate_enum(
        data.get("payment_method", "cod"),
        ("cod", "upi", "pay_later", "bank_transfer"),
        "Payment method",
    )
    notes = sanitize_string(data.get("notes", ""), "Notes", max_len=400)

    db = get_db()
    shop_id = g.business_id
    is_demo = bool(g.business.get("is_demo", False))

    def _place(session):
        now = utc_now()
        grouped_by_supplier = {}

        # Merge duplicate cart lines for same supplier_product_id cleanly
        merged_qty = {}
        for entry in raw_items:
            if not isinstance(entry, dict):
                raise ApiError("Invalid cart item.", 400, "VALIDATION_ERROR")
            sp_oid = parse_object_id(entry.get("supplier_product_id"), "supplier product ID")
            qty = validate_number(entry.get("quantity"), "Quantity", min_val=0, allow_zero=False, as_int=True)
            merged_qty[sp_oid] = merged_qty.get(sp_oid, 0) + qty

        for sp_oid, qty in merged_qty.items():
            listing = db.supplier_products.find_one(
                {"_id": sp_oid, "status": "active"}, session=session
            )
            if not listing:
                raise ApiError("One or more marketplace items are no longer available.", 404, "PRODUCT_NOT_FOUND")

            sup_biz = db.businesses.find_one(
                {"_id": listing["supplier_business_id"], "business_type": "supplier"},
                session=session,
            )
            if not sup_biz:
                raise ApiError("Supplier workspace not found.", 404, "SUPPLIER_NOT_FOUND")
            if bool(sup_biz.get("is_demo", False)) != is_demo:
                raise ApiError("Cross-boundary orders between demo and live accounts are blocked.", 403, "FORBIDDEN")

            moq = int(listing.get("min_order_quantity", 1))
            if qty < moq:
                raise ApiError(
                    f"Minimum order quantity for {listing['name']} is {moq} units.",
                    400,
                    "BELOW_MOQ",
                )

            # Atomic reservation prevents overselling across concurrent shopkeepers
            reserved_doc = db.supplier_products.find_one_and_update(
                {
                    "_id": sp_oid,
                    "status": "active",
                    "available_quantity": {"$gte": qty},
                },
                {
                    "$inc": {"available_quantity": -qty, "reserved_quantity": qty},
                    "$set": {"updated_at": now},
                },
                return_document=ReturnDocument.AFTER,
                session=session,
            )
            if not reserved_doc:
                raise ApiError(
                    f"Insufficient supplier stock for {listing['name']}. Available: {listing.get('available_quantity', 0)}.",
                    409,
                    "INSUFFICIENT_SUPPLIER_STOCK",
                )

            unit_cost = float(listing["wholesale_price"])
            line_total = round(qty * unit_cost, 2)
            sup_key = str(sup_biz["_id"])
            bucket = grouped_by_supplier.setdefault(
                sup_key, {"supplier_biz": sup_biz, "items": [], "total": 0.0}
            )
            bucket["items"].append(
                {
                    "supplier_product_id": sp_oid,
                    "product_name": listing["name"],
                    "brand": listing.get("brand", ""),
                    "category_name": listing.get("category_name", "General"),
                    "size_label": listing.get("size_label", ""),
                    "sku": listing["sku"],
                    "barcode": listing.get("barcode", ""),
                    "image_url": listing.get("image_url", ""),
                    "mrp": float(listing.get("mrp", round(unit_cost * 1.15, 2))),
                    "quantity": qty,
                    "unit_cost": unit_cost,
                    "line_total": line_total,
                }
            )
            bucket["total"] = round(bucket["total"] + line_total, 2)

        created_orders = []
        for bucket in grouped_by_supplier.values():
            sup_biz = bucket["supplier_biz"]
            po_id = ObjectId()
            po_num = _generate_po_number(db, shop_id)
            po_doc = {
                "_id": po_id,
                "business_id": shop_id,
                "order_mode": "b2b",
                "shop_name": g.business["name"],
                "shop_phone": g.business.get("phone", ""),
                "delivery_address": delivery_address,
                "po_number": po_num,
                "supplier_business_id": sup_biz["_id"],
                "supplier_name": sup_biz["name"],
                "supplier_phone": sup_biz.get("phone", ""),
                "supplier_upi_id": sup_biz.get("upi_id", ""),
                "supplier_account_holder": sup_biz.get("account_holder_name") or sup_biz["name"],
                "status": "pending",
                "status_history": [
                    {
                        "status": "pending",
                        "note": "Order placed by shopkeeper; awaiting supplier acceptance",
                        "updated_by": g.current_user["name"],
                        "timestamp": now,
                    }
                ],
                "payment_method": payment_method,
                "payment_status": "unpaid",
                "payment_reference": "",
                "is_simulated_demo": is_demo,
                "notes": notes,
                "items": bucket["items"],
                "total_amount": bucket["total"],
                "created_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "received_by": None,
                "received_at": None,
                "created_at": now,
                "updated_at": now,
            }
            db.purchase_orders.insert_one(po_doc, session=session)
            created_orders.append(po_doc)

            _push_notification(
                db,
                sup_biz["_id"],
                "new_b2b_order",
                "info",
                f"New Order {po_num} from {g.business['name']}",
                f"{len(bucket['items'])} product(s) ordered totaling ₹{bucket['total']:.2f}. Please accept or reject.",
                "purchase_order",
                po_id,
                {"po_number": po_num, "total_amount": bucket["total"]},
                session=session,
            )

            log_audit(
                db,
                shop_id,
                g.current_user,
                "b2b_order.placed",
                "purchase_order",
                po_id,
                f"Placed B2B order {po_num} with {sup_biz['name']} (₹{bucket['total']:.2f})",
                session=session,
            )

        bump_sync_version(db, shop_id, session=session)
        return created_orders

    created = run_in_transaction(_place)
    for po_doc in created:
        sync_po_alert(db, shop_id, po_doc)
    sync_all_alerts(db, shop_id)

    return (
        jsonify(
            {
                "message": f"Placed {len(created)} supplier order(s) successfully.",
                "purchase_orders": serialize_list(created),
            }
        ),
        201,
    )


@po_bp.route("/<po_id>/supplier-action", methods=["POST"])
@require_auth
@require_business_type("supplier")
@require_roles("Admin", "Manager")
def supplier_update_order_status(po_id):
    """
    Supplier progresses an order through:
    pending -> accepted | rejected
    accepted -> packed
    packed -> dispatched
    dispatched -> delivered
    """
    po_oid = parse_object_id(po_id, "purchase order ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    next_status = validate_enum(
        data.get("status"),
        tuple(SUPPLIER_TRANSITIONS.keys()),
        "Order status",
    )
    note = sanitize_string(data.get("note", ""), "Status note", max_len=240)
    allowed_prev = SUPPLIER_TRANSITIONS[next_status]

    db = get_db()

    def _transition(session):
        now = utc_now()
        history_entry = {
            "status": next_status,
            "note": note or f"Order marked {next_status} by {g.business['name']}",
            "updated_by": g.current_user["name"],
            "timestamp": now,
        }
        po = db.purchase_orders.find_one_and_update(
            {
                "_id": po_oid,
                "supplier_business_id": g.business_id,
                "status": {"$in": list(allowed_prev)},
            },
            {
                "$set": {"status": next_status, "updated_at": now},
                "$push": {"status_history": history_entry},
            },
            return_document=ReturnDocument.AFTER,
            session=session,
        )
        if not po:
            existing = db.purchase_orders.find_one(
                {"_id": po_oid, "supplier_business_id": g.business_id}, session=session
            )
            if not existing:
                raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
            raise ApiError(
                f"Cannot change order from '{existing['status']}' to '{next_status}'.",
                409,
                "INVALID_ORDER_TRANSITION",
            )

        # Release reserved stock back to available if rejected; clear reservation when dispatched
        if next_status == "rejected":
            for it in po.get("items", []):
                sp_id = it.get("supplier_product_id")
                if sp_id:
                    db.supplier_products.update_one(
                        {"_id": sp_id, "supplier_business_id": g.business_id},
                        {
                            "$inc": {
                                "available_quantity": int(it["quantity"]),
                                "reserved_quantity": -int(it["quantity"]),
                            },
                            "$set": {"updated_at": now},
                        },
                        session=session,
                    )
        elif next_status == "dispatched":
            for it in po.get("items", []):
                sp_id = it.get("supplier_product_id")
                if sp_id:
                    db.supplier_products.update_one(
                        {"_id": sp_id, "supplier_business_id": g.business_id},
                        {
                            "$inc": {"reserved_quantity": -int(it["quantity"])},
                            "$set": {"updated_at": now},
                        },
                        session=session,
                    )

        notif_type = f"order_{next_status}"
        severity = "warning" if next_status == "rejected" else "info"
        _push_notification(
            db,
            po["business_id"],
            notif_type,
            severity,
            f"Order {po['po_number']} {next_status.title()}",
            f"{g.business['name']} updated your order to '{next_status}'. {note}".strip(),
            "purchase_order",
            po_oid,
            {"po_number": po["po_number"], "status": next_status},
            session=session,
        )

        log_audit(
            db,
            g.business_id,
            g.current_user,
            f"supplier_order.{next_status}",
            "purchase_order",
            po_oid,
            f"Updated {po['po_number']} for {po.get('shop_name', 'Shop')} to {next_status}",
            session=session,
        )
        bump_sync_version(db, g.business_id, session=session)
        return po

    po = run_in_transaction(_transition)
    return jsonify(
        {
            "message": f"Order {po['po_number']} marked as {next_status}.",
            "purchase_order": serialize_doc(po),
        }
    )


@po_bp.route("/<po_id>/upi-qr", methods=["GET"])
@require_auth
def get_po_upi_qr(po_id):
    """Build direct-to-supplier UPI payment URI (simulated in demo mode)."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    po = db.purchase_orders.find_one({"_id": po_oid, "business_id": g.business_id})
    if not po:
        raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")

    sup_biz = None
    if po.get("supplier_business_id"):
        sup_biz = db.businesses.find_one({"_id": po["supplier_business_id"]})

    amount = float(po.get("total_amount", 0.0))
    if po.get("is_simulated_demo") or g.business.get("is_demo"):
        return jsonify(
            {
                "is_simulated_demo": True,
                "recipient_name": po.get("supplier_name", "Demo Supplier"),
                "upi_id": "demo-supplier@simulated.upi",
                "amount": amount,
                "upi_uri": f"DEMO-SIMULATED-UPI://pay?to={quote(po.get('supplier_name', 'Supplier'))}&am={amount:.2f}&note=SIMULATED",
                "notice": "Demo mode generates a simulated non-payable QR code.",
            }
        )

    upi_id = (sup_biz.get("upi_id") if sup_biz else po.get("supplier_upi_id", "")) or ""
    if not upi_id:
        raise ApiError(
            "Supplier has not configured a UPI ID yet. Choose Cash on Delivery, Bank Transfer, or Pay Later.",
            400,
            "SUPPLIER_UPI_MISSING",
        )

    payee = (sup_biz.get("account_holder_name") if sup_biz else "") or po["supplier_name"]
    uri = f"upi://pay?pa={quote(upi_id)}&pn={quote(payee)}&am={amount:.2f}&cu=INR&tn={quote(po['po_number'])}"
    return jsonify(
        {
            "is_simulated_demo": False,
            "recipient_name": payee,
            "upi_id": upi_id,
            "amount": amount,
            "upi_uri": uri,
            "notice": "Payments go directly to the supplier. Supplier will confirm receipt after verifying their account.",
        }
    )


@po_bp.route("/<po_id>/submit-payment", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def submit_po_payment(po_id):
    """Shopkeeper submits payment reference (does NOT auto-verify; awaits supplier confirmation for B2B)."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    method = validate_enum(
        data.get("payment_method", "upi"),
        ("cod", "upi", "pay_later", "bank_transfer"),
        "Payment method",
    )
    reference = sanitize_string(data.get("payment_reference", ""), "Payment reference", max_len=100)
    note = sanitize_string(data.get("note", ""), "Note", max_len=240)

    db = get_db()
    po = db.purchase_orders.find_one({"_id": po_oid, "business_id": g.business_id})
    if not po:
        raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
    if po.get("payment_status") == "paid":
        raise ApiError("Payment for this order is already confirmed.", 409, "ALREADY_PAID")

    now = utc_now()
    # Manual external orders can be marked paid by shopkeeper when recorded; B2B awaits supplier verification
    next_pay_status = "paid" if po.get("order_mode") == "manual" else "payment_submitted"
    db.purchase_orders.update_one(
        {"_id": po_oid},
        {
            "$set": {
                "payment_method": method,
                "payment_status": next_pay_status,
                "payment_reference": reference,
                "payment_submitted_at": now,
                "updated_at": now,
            }
        },
    )

    db.payment_records.insert_one(
        {
            "_id": ObjectId(),
            "business_id": g.business_id,
            "counterparty_business_id": po.get("supplier_business_id"),
            "related_type": "purchase_order",
            "related_id": po_oid,
            "reference_number": po["po_number"],
            "direction": "outgoing_b2b",
            "method": method,
            "amount": float(po["total_amount"]),
            "status": "confirmed" if next_pay_status == "paid" else "submitted",
            "upi_id": po.get("supplier_upi_id", ""),
            "is_simulated_demo": bool(po.get("is_simulated_demo", False)),
            "note": note or f"Payment reference: {reference or method.upper()}",
            "recorded_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
            "verified_by": None,
            "created_at": now,
            "verified_at": now if next_pay_status == "paid" else None,
        }
    )

    if po.get("supplier_business_id"):
        _push_notification(
            db,
            po["supplier_business_id"],
            "payment_recorded",
            "info",
            f"Payment Recorded for {po['po_number']}",
            f"{g.business['name']} submitted {method.upper()} payment of ₹{po['total_amount']:.2f} (Ref: {reference or 'N/A'}). Please verify and confirm.",
            "purchase_order",
            po_oid,
        )

    bump_sync_version(db, g.business_id)
    updated = db.purchase_orders.find_one({"_id": po_oid})
    return jsonify({"message": "Payment details recorded.", "purchase_order": serialize_doc(updated)})


@po_bp.route("/<po_id>/confirm-payment", methods=["POST"])
@require_auth
@require_business_type("supplier")
@require_roles("Admin", "Manager")
def supplier_confirm_payment(po_id):
    """Supplier verifies funds in their bank/UPI app and manually confirms payment received."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    po = db.purchase_orders.find_one(
        {"_id": po_oid, "supplier_business_id": g.business_id}
    )
    if not po:
        raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")
    if po.get("payment_status") == "paid":
        raise ApiError("Payment has already been confirmed.", 409, "ALREADY_PAID")

    now = utc_now()
    db.purchase_orders.update_one(
        {"_id": po_oid},
        {
            "$set": {
                "payment_status": "paid",
                "payment_verified_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "payment_verified_at": now,
                "updated_at": now,
            }
        },
    )
    res = db.payment_records.update_many(
        {"related_type": "purchase_order", "related_id": po_oid},
        {
            "$set": {
                "status": "confirmed",
                "verified_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "verified_at": now,
            }
        },
    )
    if res.matched_count == 0:
        db.payment_records.insert_one(
            {
                "_id": ObjectId(),
                "business_id": po["business_id"],
                "counterparty_business_id": g.business_id,
                "related_type": "purchase_order",
                "related_id": po_oid,
                "reference_number": po["po_number"],
                "direction": "outgoing_b2b",
                "method": po.get("payment_method", "cod"),
                "amount": float(po["total_amount"]),
                "status": "confirmed",
                "is_simulated_demo": bool(po.get("is_simulated_demo", False)),
                "note": "Payment verified directly by supplier",
                "recorded_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "verified_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "created_at": now,
                "verified_at": now,
            }
        )

    _push_notification(
        db,
        po["business_id"],
        "payment_confirmed",
        "info",
        f"Payment Confirmed: {po['po_number']}",
        f"{g.business['name']} verified receipt of ₹{po['total_amount']:.2f}.",
        "purchase_order",
        po_oid,
    )
    bump_sync_version(db, g.business_id)
    updated = db.purchase_orders.find_one({"_id": po_oid})
    return jsonify({"message": "Payment marked as confirmed.", "purchase_order": serialize_doc(updated)})


@po_bp.route("/<po_id>/receive", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def receive_purchase_order(po_id):
    """
    Atomically transition an eligible PO to 'received' and update shop inventory
    using Weighted Average Cost.
    - Manual internal POs: eligible when status == 'pending'
    - B2B supplier POs: eligible when status in ('dispatched', 'delivered')
    Compare-and-swap prevents duplicate receipts from ever double-crediting stock.
    """
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    biz_id = g.business_id

    def _receive(session):
        now = utc_now()
        existing = db.purchase_orders.find_one(
            {"_id": po_oid, "business_id": biz_id}, session=session
        )
        if not existing:
            raise ApiError("Purchase order not found.", 404, "PO_NOT_FOUND")

        order_mode = existing.get("order_mode", "manual")
        eligible_statuses = ["dispatched", "delivered"] if order_mode == "b2b" else ["pending"]

        po = db.purchase_orders.find_one_and_update(
            {"_id": po_oid, "business_id": biz_id, "status": {"$in": eligible_statuses}},
            {
                "$set": {
                    "status": "received",
                    "received_by": {
                        "user_id": g.current_user["_id"],
                        "name": g.current_user["name"],
                    },
                    "received_at": now,
                    "updated_at": now,
                },
                "$push": {
                    "status_history": {
                        "status": "received",
                        "note": "Delivery confirmed by shopkeeper; stock added to shop inventory",
                        "updated_by": g.current_user["name"],
                        "timestamp": now,
                    }
                },
            },
            return_document=ReturnDocument.AFTER,
            session=session,
        )
        if not po:
            latest = db.purchase_orders.find_one(
                {"_id": po_oid, "business_id": biz_id}, session=session
            )
            if latest["status"] == "received":
                raise ApiError(
                    f"Purchase order {latest['po_number']} has already been received and cannot be received again.",
                    409,
                    "PO_ALREADY_PROCESSED",
                )
            raise ApiError(
                f"Order {latest['po_number']} must be dispatched or delivered by the supplier before receiving (current: {latest['status']}).",
                409,
                "PO_NOT_READY_FOR_RECEIPT",
            )

        sup_biz = None
        if po.get("supplier_business_id"):
            sup_biz = db.businesses.find_one({"_id": po["supplier_business_id"]}, session=session)

        for idx, item in enumerate(po.get("items", [])):
            recv_qty = int(item["quantity"])
            recv_cost = float(item["unit_cost"])

            if order_mode == "b2b":
                # Match existing shop SKU or barcode, or create the shop product automatically
                sku_upper = (item.get("sku") or "").upper()
                shop_prod = db.products.find_one(
                    {"business_id": biz_id, "sku_upper": sku_upper},
                    session=session,
                )
                if not shop_prod and item.get("barcode"):
                    shop_prod = db.products.find_one(
                        {"business_id": biz_id, "barcode": item["barcode"]},
                        session=session,
                    )

                if not shop_prod:
                    cat, sup_dir_id, sup_dir_name = _ensure_shop_category_and_supplier(
                        db, biz_id, item.get("category_name", "General"), sup_biz, session=session
                    )
                    new_pid = ObjectId()
                    shop_prod = {
                        "_id": new_pid,
                        "business_id": biz_id,
                        "name": item["product_name"],
                        "brand": item.get("brand", ""),
                        "size_label": item.get("size_label", ""),
                        "image_url": item.get("image_url", ""),
                        "sku": sku_upper,
                        "sku_upper": sku_upper,
                        "barcode": item.get("barcode", "") or f"890100{str(new_pid)[-6:]}",
                        "category_id": cat["_id"],
                        "category_name": cat["name"],
                        "supplier_id": sup_dir_id,
                        "supplier_name": sup_dir_name or po.get("supplier_name", ""),
                        "purchase_price": recv_cost,
                        "selling_price": float(item.get("mrp") or round(recv_cost * 1.15, 2)),
                        "quantity": 0,
                        "min_stock_level": 10,
                        "unit": "units",
                        "description": f"Supplied by {po.get('supplier_name', '')}",
                        "status": "active",
                        "created_at": now,
                        "updated_at": now,
                    }
                    db.products.insert_one(shop_prod, session=session)
                else:
                    # Weighted Average Cost update
                    old_qty = max(0, int(shop_prod.get("quantity", 0)))
                    old_cost = float(shop_prod.get("purchase_price", recv_cost))
                    total_qty = old_qty + recv_qty
                    wac = round(((old_qty * old_cost) + (recv_qty * recv_cost)) / total_qty, 2) if total_qty > 0 else recv_cost
                    db.products.update_one(
                        {"_id": shop_prod["_id"]},
                        {"$set": {"purchase_price": wac, "status": "active", "updated_at": now}},
                        session=session,
                    )

                target_pid = shop_prod["_id"]
            else:
                target_pid = item["product_id"]
                shop_prod = db.products.find_one({"_id": target_pid, "business_id": biz_id}, session=session)
                if shop_prod:
                    old_qty = max(0, int(shop_prod.get("quantity", 0)))
                    old_cost = float(shop_prod.get("purchase_price", recv_cost))
                    total_qty = old_qty + recv_qty
                    wac = round(((old_qty * old_cost) + (recv_qty * recv_cost)) / total_qty, 2) if total_qty > 0 else recv_cost
                    db.products.update_one(
                        {"_id": target_pid},
                        {"$set": {"purchase_price": wac, "updated_at": now}},
                        session=session,
                    )

            record_stock_movement(
                db=db,
                business_id=biz_id,
                user=g.current_user,
                product_id=target_pid,
                movement_type="stock_in",
                quantity=recv_qty,
                reason=f"Received Order {po['po_number']} ({po['supplier_name']})",
                reference=po["po_number"],
                unit_cost=recv_cost,
                idempotency_key=f"po-receive-{str(po_oid)}-{str(target_pid)}-{idx}",
                purchase_order_id=po_oid,
                external_session=session,
            )

        if po.get("supplier_business_id"):
            _push_notification(
                db,
                po["supplier_business_id"],
                "delivery_confirmed",
                "info",
                f"Delivery Confirmed: {po['po_number']}",
                f"{g.business['name']} confirmed receipt of all items in {po['po_number']}.",
                "purchase_order",
                po_oid,
                session=session,
            )

        sync_po_alert(db, biz_id, po, session=session)
        log_audit(
            db,
            biz_id,
            g.current_user,
            "purchase_order.received",
            "purchase_order",
            po_oid,
            f"Received {po['po_number']} and credited inventory for {len(po['items'])} product(s)",
            session=session,
        )
        bump_sync_version(db, biz_id, session=session)
        return po

    po = run_in_transaction(_receive)
    sync_all_alerts(db, biz_id)
    return jsonify(
        {
            "message": f"Order {po['po_number']} received and shop inventory updated.",
            "purchase_order": serialize_doc(po),
        }
    )


@po_bp.route("/<po_id>/cancel", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def cancel_purchase_order(po_id):
    """Cancel an eligible purchase order (pending or accepted before packing) and release supplier stock."""
    po_oid = parse_object_id(po_id, "purchase order ID")
    db = get_db()
    biz_id = g.business_id

    def _cancel(session):
        now = utc_now()
        po = db.purchase_orders.find_one_and_update(
            {"_id": po_oid, "business_id": biz_id, "status": {"$in": ["pending", "accepted"]}},
            {
                "$set": {
                    "status": "cancelled",
                    "cancelled_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                    "cancelled_at": now,
                    "updated_at": now,
                },
                "$push": {
                    "status_history": {
                        "status": "cancelled",
                        "note": "Cancelled by shopkeeper",
                        "updated_by": g.current_user["name"],
                        "timestamp": now,
                    }
                },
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
                f"Cannot cancel order with current status '{existing['status']}'.",
                409,
                "PO_CANNOT_CANCEL",
            )

        if po.get("order_mode") == "b2b":
            for it in po.get("items", []):
                sp_id = it.get("supplier_product_id")
                if sp_id:
                    db.supplier_products.update_one(
                        {"_id": sp_id},
                        {
                            "$inc": {
                                "available_quantity": int(it["quantity"]),
                                "reserved_quantity": -int(it["quantity"]),
                            },
                            "$set": {"updated_at": now},
                        },
                        session=session,
                    )
            if po.get("supplier_business_id"):
                _push_notification(
                    db,
                    po["supplier_business_id"],
                    "order_cancelled",
                    "warning",
                    f"Order Cancelled: {po['po_number']}",
                    f"{g.business['name']} cancelled {po['po_number']}. Reserved stock has been released.",
                    "purchase_order",
                    po_oid,
                    session=session,
                )

        sync_po_alert(db, biz_id, po, session=session)
        log_audit(
            db,
            biz_id,
            g.current_user,
            "purchase_order.cancelled",
            "purchase_order",
            po_oid,
            f"Cancelled purchase order {po['po_number']}",
            session=session,
        )
        bump_sync_version(db, biz_id, session=session)
        return po

    po = run_in_transaction(_cancel)
    sync_all_alerts(db, biz_id)
    return jsonify({"message": f"Purchase order {po['po_number']} cancelled.", "purchase_order": serialize_doc(po)})
