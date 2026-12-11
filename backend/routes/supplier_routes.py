"""Supplier management CRUD, archive, supplied products, and order history."""

from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo.errors import DuplicateKeyError

from backend.auth import require_auth, require_roles
from backend.database import get_db
from backend.services.audit_service import log_audit
from backend.services.inventory_service import bump_sync_version
from backend.utils.serializers import serialize_doc, serialize_list, utc_now
from backend.utils.validators import (
    ApiError,
    escape_regex,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
    validate_email,
    validate_enum,
    validate_phone,
)

supplier_bp = Blueprint("suppliers", __name__, url_prefix="/api/suppliers")


@supplier_bp.route("", methods=["GET"])
@require_auth
def list_suppliers():
    """List suppliers with search, status filter, and supplied product counts."""
    db = get_db()
    biz_id = g.business_id
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)
    status = request.args.get("status", "active").strip()

    query = {"business_id": biz_id}
    if status in ("active", "archived"):
        query["status"] = status

    if search:
        pattern = escape_regex(search)
        query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"contact_person": {"$regex": pattern, "$options": "i"}},
            {"email": {"$regex": pattern, "$options": "i"}},
            {"phone": {"$regex": pattern, "$options": "i"}},
        ]

    suppliers = list(db.suppliers.find(query).sort("name", 1))
    products = list(db.products.find({"business_id": biz_id}, {"supplier_id": 1}))
    orders = list(db.purchase_orders.find({"business_id": biz_id}, {"supplier_id": 1, "total_amount": 1}))

    prod_counts = {}
    for p in products:
        sid = str(p.get("supplier_id")) if p.get("supplier_id") else ""
        if sid:
            prod_counts[sid] = prod_counts.get(sid, 0) + 1

    po_stats = {}
    for po in orders:
        sid = str(po.get("supplier_id")) if po.get("supplier_id") else ""
        if sid:
            entry = po_stats.setdefault(sid, {"order_count": 0, "total_spend": 0.0})
            entry["order_count"] += 1
            entry["total_spend"] = round(entry["total_spend"] + float(po.get("total_amount", 0.0)), 2)

    enriched = []
    for s in suppliers:
        item = serialize_doc(s)
        item["product_count"] = prod_counts.get(item["id"], 0)
        item["order_count"] = po_stats.get(item["id"], {}).get("order_count", 0)
        item["total_spend"] = po_stats.get(item["id"], {}).get("total_spend", 0.0)
        enriched.append(item)

    return jsonify({"suppliers": enriched})


@supplier_bp.route("/<supplier_id>", methods=["GET"])
@require_auth
def get_supplier_detail(supplier_id):
    """Return supplier info, supplied products, and supplier purchase order history."""
    sup_oid = parse_object_id(supplier_id, "supplier ID")
    db = get_db()
    biz_id = g.business_id

    supplier = db.suppliers.find_one({"_id": sup_oid, "business_id": biz_id})
    if not supplier:
        raise ApiError("Supplier not found.", 404, "SUPPLIER_NOT_FOUND")

    products = list(
        db.products.find({"business_id": biz_id, "supplier_id": sup_oid}).sort("name", 1)
    )
    purchase_orders = list(
        db.purchase_orders.find({"business_id": biz_id, "supplier_id": sup_oid}).sort("created_at", -1)
    )
    po_ids = [po["_id"] for po in purchase_orders]
    transactions = []
    if po_ids:
        transactions = list(
            db.inventory_transactions.find(
                {"business_id": biz_id, "purchase_order_id": {"$in": po_ids}}
            ).sort("created_at", -1)
        )

    return jsonify(
        {
            "supplier": serialize_doc(supplier),
            "products": serialize_list(products),
            "purchase_orders": serialize_list(purchase_orders),
            "transactions": serialize_list(transactions),
        }
    )


@supplier_bp.route("", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def create_supplier():
    """Create a new supplier record."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    name = sanitize_string(data.get("name"), "Supplier name", min_len=2, max_len=120, required=True)
    contact_person = sanitize_string(data.get("contact_person", ""), "Contact person", max_len=100)
    phone = validate_phone(data.get("phone", ""), "Contact number", required=True)
    email = validate_email(data.get("email"), "Email address")
    address = sanitize_string(data.get("address", ""), "Address", max_len=300)

    db = get_db()
    now = utc_now()
    sup_doc = {
        "_id": ObjectId(),
        "business_id": g.business_id,
        "name": name,
        "contact_person": contact_person,
        "phone": phone,
        "email": email,
        "email_lower": email.lower(),
        "address": address,
        "status": "active",
        "created_at": now,
        "updated_at": now,
    }

    try:
        db.suppliers.insert_one(sup_doc)
    except DuplicateKeyError:
        raise ApiError(f"A supplier with email '{email}' already exists.", 409, "DUPLICATE_SUPPLIER")

    log_audit(
        db,
        g.business_id,
        g.current_user,
        "supplier.created",
        "supplier",
        sup_doc["_id"],
        f"Added supplier '{name}'",
    )
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Supplier added.", "supplier": serialize_doc(sup_doc)}), 201


@supplier_bp.route("/<supplier_id>", methods=["PUT", "PATCH"])
@require_auth
@require_roles("Admin", "Manager")
def update_supplier(supplier_id):
    """Update supplier details and sync supplier_name on linked products."""
    sup_oid = parse_object_id(supplier_id, "supplier ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    biz_id = g.business_id

    existing = db.suppliers.find_one({"_id": sup_oid, "business_id": biz_id})
    if not existing:
        raise ApiError("Supplier not found.", 404, "SUPPLIER_NOT_FOUND")

    updates = {"updated_at": utc_now()}
    if "name" in data:
        updates["name"] = sanitize_string(data["name"], "Supplier name", min_len=2, max_len=120, required=True)
    if "contact_person" in data:
        updates["contact_person"] = sanitize_string(data["contact_person"], "Contact person", max_len=100)
    if "phone" in data:
        updates["phone"] = validate_phone(data["phone"], "Contact number", required=True)
    if "email" in data:
        email = validate_email(data["email"], "Email address")
        updates["email"] = email
        updates["email_lower"] = email.lower()
    if "address" in data:
        updates["address"] = sanitize_string(data["address"], "Address", max_len=300)
    if "status" in data:
        updates["status"] = validate_enum(data["status"], ("active", "archived"), "Status")

    try:
        db.suppliers.update_one({"_id": sup_oid, "business_id": biz_id}, {"$set": updates})
    except DuplicateKeyError:
        raise ApiError("Another supplier already uses this email.", 409, "DUPLICATE_SUPPLIER")

    if "name" in updates:
        db.products.update_many(
            {"business_id": biz_id, "supplier_id": sup_oid},
            {"$set": {"supplier_name": updates["name"]}},
        )

    updated = db.suppliers.find_one({"_id": sup_oid})
    log_audit(
        db,
        biz_id,
        g.current_user,
        "supplier.updated",
        "supplier",
        sup_oid,
        f"Updated supplier '{updated['name']}'",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Supplier updated.", "supplier": serialize_doc(updated)})


@supplier_bp.route("/<supplier_id>", methods=["DELETE"])
@require_auth
@require_roles("Admin", "Manager")
def archive_supplier(supplier_id):
    """Archive a supplier cleanly without breaking historical product/PO links."""
    sup_oid = parse_object_id(supplier_id, "supplier ID")
    db = get_db()
    biz_id = g.business_id

    sup = db.suppliers.find_one({"_id": sup_oid, "business_id": biz_id})
    if not sup:
        raise ApiError("Supplier not found.", 404, "SUPPLIER_NOT_FOUND")

    db.suppliers.update_one(
        {"_id": sup_oid, "business_id": biz_id},
        {"$set": {"status": "archived", "updated_at": utc_now()}},
    )
    archived = db.suppliers.find_one({"_id": sup_oid})
    log_audit(
        db,
        biz_id,
        g.current_user,
        "supplier.archived",
        "supplier",
        sup_oid,
        f"Archived supplier '{sup['name']}'",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Supplier archived.", "supplier": serialize_doc(archived)})
