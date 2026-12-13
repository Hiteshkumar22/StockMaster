"""Supplier Wholesale Catalog, Supplier Dashboard, and B2B Marketplace routes."""

from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from backend.auth import require_auth, require_business_type, require_roles
from backend.database import get_db
from backend.services.audit_service import log_audit
from backend.services.inventory_service import bump_sync_version
from backend.utils.serializers import serialize_doc, serialize_list, utc_now
from backend.utils.validators import (
    ApiError,
    SKU_REGEX,
    escape_regex,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
    validate_enum,
    validate_number,
)

supplier_portal_bp = Blueprint("supplier_portal", __name__, url_prefix="/api")

DEFAULT_IMAGE_BY_CATEGORY = {
    "Beverages": "/products/beverages.svg",
    "Beverages & Pantry": "/products/beverages.svg",
    "Electronics": "/products/electronics.svg",
    "Office Supplies": "/products/office.svg",
    "Packaging": "/products/packaging.svg",
    "Hardware & Tools": "/products/hardware.svg",
    "Groceries & Staples": "/products/grocery.svg",
}


def _default_product_image(category_name):
    return DEFAULT_IMAGE_BY_CATEGORY.get(category_name, "/products/grocery.svg")


# =========================================================
# B2B MARKETPLACE (Shopkeeper views Supplier Listings)
# =========================================================
@supplier_portal_bp.route("/marketplace/products", methods=["GET"])
@require_auth
def list_marketplace_products():
    """
    List active wholesale products published by registered suppliers.
    Enforces demo isolation: demo shops see demo suppliers; real shops see real suppliers.
    """
    db = get_db()
    is_demo = bool(g.business.get("is_demo", False))

    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)
    category = sanitize_string(request.args.get("category", ""), "Category", max_len=80)
    supplier_biz_id = request.args.get("supplier_id", "").strip()
    min_price = request.args.get("min_price", "").strip()
    max_price = request.args.get("max_price", "").strip()
    sort_by = request.args.get("sort_by", "name").strip()

    # Find eligible active supplier businesses matching demo isolation boundary
    sup_businesses = list(
        db.businesses.find({"business_type": "supplier", "is_demo": is_demo})
    )
    sup_map = {b["_id"]: b for b in sup_businesses}
    if not sup_map:
        return jsonify({"products": [], "suppliers": [], "categories": []})

    query = {
        "status": "active",
        "supplier_business_id": {"$in": list(sup_map.keys())},
    }
    if supplier_biz_id:
        sup_oid = parse_object_id(supplier_biz_id, "supplier ID")
        query["supplier_business_id"] = sup_oid
    if category:
        query["category_name"] = category
    if search:
        pat = escape_regex(search)
        query["$or"] = [
            {"name": {"$regex": pat, "$options": "i"}},
            {"brand": {"$regex": pat, "$options": "i"}},
            {"category_name": {"$regex": pat, "$options": "i"}},
            {"supplier_name": {"$regex": pat, "$options": "i"}},
            {"sku": {"$regex": pat, "$options": "i"}},
        ]

    price_filter = {}
    if min_price:
        price_filter["$gte"] = validate_number(min_price, "Minimum price", min_val=0, allow_zero=True)
    if max_price:
        price_filter["$lte"] = validate_number(max_price, "Maximum price", min_val=0, allow_zero=True)
    if price_filter:
        query["wholesale_price"] = price_filter

    sort_spec = {
        "price_asc": ("wholesale_price", ASCENDING),
        "price_desc": ("wholesale_price", DESCENDING),
        "stock": ("available_quantity", DESCENDING),
        "newest": ("created_at", DESCENDING),
    }.get(sort_by, ("name", ASCENDING))

    items = list(db.supplier_products.find(query).sort(*sort_spec))
    enriched = []
    categories_set = set()
    for item in items:
        doc = serialize_doc(item)
        sup_biz = sup_map.get(item["supplier_business_id"], {})
        doc["supplier_city"] = sup_biz.get("address", "")
        doc["supplier_has_upi"] = bool(sup_biz.get("upi_id"))
        doc["supplier_is_demo"] = bool(sup_biz.get("is_demo", False))
        categories_set.add(doc.get("category_name", "General"))
        enriched.append(doc)

    # Also return full category list across this marketplace segment
    all_cats = sorted(
        {
            d.get("category_name", "General")
            for d in db.supplier_products.find(
                {"status": "active", "supplier_business_id": {"$in": list(sup_map.keys())}},
                {"category_name": 1},
            )
        }
    )

    suppliers_list = [
        {
            "id": str(b["_id"]),
            "name": b["name"],
            "phone": b.get("phone", ""),
            "address": b.get("address", ""),
            "has_upi": bool(b.get("upi_id")),
        }
        for b in sup_businesses
    ]

    return jsonify(
        {
            "products": enriched,
            "suppliers": suppliers_list,
            "categories": all_cats or sorted(categories_set),
        }
    )


# =========================================================
# SUPPLIER PORTAL (Supplier Dashboard, Catalog & Reports)
# =========================================================
@supplier_portal_bp.route("/supplier-portal/dashboard", methods=["GET"])
@require_auth
@require_business_type("supplier")
def supplier_dashboard():
    """Return real-time operational KPIs for the authenticated Supplier workspace."""
    db = get_db()
    sup_id = g.business_id

    listings = list(db.supplier_products.find({"supplier_business_id": sup_id}))
    orders = list(
        db.purchase_orders.find({"supplier_business_id": sup_id}).sort("created_at", -1)
    )

    active_listings = [p for p in listings if p.get("status") == "active"]
    total_available = sum(int(p.get("available_quantity", 0)) for p in active_listings)
    total_reserved = sum(int(p.get("reserved_quantity", 0)) for p in active_listings)

    counts = {
        "pending": 0,
        "accepted": 0,
        "rejected": 0,
        "packed": 0,
        "dispatched": 0,
        "delivered": 0,
        "received": 0,
        "cancelled": 0,
    }
    total_revenue = 0.0
    pending_payments = 0.0
    shopkeepers = {}

    for o in orders:
        st = o.get("status", "pending")
        if st in counts:
            counts[st] += 1
        amt = float(o.get("total_amount", 0.0))
        if st not in ("rejected", "cancelled"):
            if o.get("payment_status") == "paid":
                total_revenue += amt
            else:
                pending_payments += amt
        sid = str(o.get("business_id"))
        if sid not in shopkeepers:
            shopkeepers[sid] = {
                "shop_id": sid,
                "shop_name": o.get("shop_name", "Shopkeeper"),
                "orders": 0,
                "total_value": 0.0,
            }
        shopkeepers[sid]["orders"] += 1
        if st not in ("rejected", "cancelled"):
            shopkeepers[sid]["total_value"] = round(
                shopkeepers[sid]["total_value"] + amt, 2
            )

    unread_notifications = db.notifications.count_documents(
        {"business_id": sup_id, "is_resolved": False, "is_read": False}
    )

    return jsonify(
        {
            "kpis": {
                "total_products": len(active_listings),
                "total_available_units": total_available,
                "total_reserved_units": total_reserved,
                "new_orders": counts["pending"],
                "in_progress_orders": counts["accepted"] + counts["packed"] + counts["dispatched"] + counts["delivered"],
                "completed_orders": counts["received"],
                "rejected_orders": counts["rejected"],
                "total_revenue": round(total_revenue, 2),
                "pending_payments": round(pending_payments, 2),
                "shopkeeper_count": len(shopkeepers),
                "unread_notifications": unread_notifications,
            },
            "status_counts": counts,
            "recent_orders": serialize_list(orders[:8]),
            "shopkeepers": list(shopkeepers.values()),
        }
    )


@supplier_portal_bp.route("/supplier-portal/products", methods=["GET"])
@require_auth
@require_business_type("supplier")
def list_supplier_own_products():
    """List wholesale catalog products belonging to the logged-in Supplier."""
    db = get_db()
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)
    query = {"supplier_business_id": g.business_id}
    if search:
        pat = escape_regex(search)
        query["$or"] = [
            {"name": {"$regex": pat, "$options": "i"}},
            {"brand": {"$regex": pat, "$options": "i"}},
            {"sku": {"$regex": pat, "$options": "i"}},
        ]
    products = list(db.supplier_products.find(query).sort("updated_at", -1))
    return jsonify({"products": serialize_list(products)})


@supplier_portal_bp.route("/supplier-portal/products", methods=["POST"])
@require_auth
@require_business_type("supplier")
@require_roles("Admin", "Manager")
def create_supplier_product():
    """Add a new wholesale product to the supplier's catalog."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    name = sanitize_string(data.get("name"), "Product name", min_len=2, max_len=140, required=True)
    brand = sanitize_string(data.get("brand", ""), "Brand", max_len=80)
    category_name = sanitize_string(data.get("category_name", "Beverages"), "Category", min_len=2, max_len=80, required=True)
    size_label = sanitize_string(data.get("size_label", "Standard"), "Product size", max_len=60)
    sku = sanitize_string(data.get("sku"), "SKU", min_len=2, max_len=40, required=True).upper()
    if not SKU_REGEX.match(sku):
        raise ApiError("SKU may only contain letters, numbers, hyphens, and underscores.", 400, "VALIDATION_ERROR")

    barcode = sanitize_string(data.get("barcode", ""), "Barcode", max_len=64)
    wholesale_price = validate_number(data.get("wholesale_price"), "Wholesale price", min_val=0, allow_zero=False)
    mrp = validate_number(data.get("mrp", wholesale_price * 1.15), "MRP", min_val=0, allow_zero=True)
    available_qty = validate_number(data.get("available_quantity", 0), "Available quantity", min_val=0, allow_zero=True, as_int=True)
    moq = validate_number(data.get("min_order_quantity", 1), "Minimum order quantity", min_val=0, allow_zero=False, as_int=True)
    image_url = sanitize_string(data.get("image_url", ""), "Image URL", max_len=400) or _default_product_image(category_name)
    description = sanitize_string(data.get("description", ""), "Description", max_len=500)

    db = get_db()
    now = utc_now()
    doc = {
        "_id": ObjectId(),
        "supplier_business_id": g.business_id,
        "supplier_name": g.business["name"],
        "name": name,
        "brand": brand,
        "category_name": category_name,
        "size_label": size_label,
        "sku": sku,
        "sku_upper": sku,
        "barcode": barcode or f"890200{str(ObjectId())[-6:]}",
        "wholesale_price": wholesale_price,
        "mrp": mrp,
        "available_quantity": available_qty,
        "reserved_quantity": 0,
        "min_order_quantity": moq,
        "image_url": image_url,
        "description": description,
        "status": "active",
        "created_at": now,
        "updated_at": now,
    }
    try:
        db.supplier_products.insert_one(doc)
    except DuplicateKeyError:
        raise ApiError(f"You already have a wholesale product with SKU '{sku}'.", 409, "DUPLICATE_SKU")

    log_audit(
        db,
        g.business_id,
        g.current_user,
        "supplier_product.created",
        "supplier_product",
        doc["_id"],
        f"Published wholesale product '{name}' (₹{wholesale_price}, Stock: {available_qty})",
    )
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Wholesale product published to Marketplace.", "product": serialize_doc(doc)}), 201


@supplier_portal_bp.route("/supplier-portal/products/<prod_id>", methods=["PUT", "PATCH"])
@require_auth
@require_business_type("supplier")
@require_roles("Admin", "Manager")
def update_supplier_product(prod_id):
    """Update wholesale pricing, available stock, MOQ, or status."""
    prod_oid = parse_object_id(prod_id, "product ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()

    existing = db.supplier_products.find_one(
        {"_id": prod_oid, "supplier_business_id": g.business_id}
    )
    if not existing:
        raise ApiError("Wholesale product not found.", 404, "PRODUCT_NOT_FOUND")

    updates = {"updated_at": utc_now()}
    if "name" in data:
        updates["name"] = sanitize_string(data["name"], "Product name", min_len=2, max_len=140, required=True)
    if "brand" in data:
        updates["brand"] = sanitize_string(data["brand"], "Brand", max_len=80)
    if "category_name" in data:
        updates["category_name"] = sanitize_string(data["category_name"], "Category", min_len=2, max_len=80, required=True)
    if "size_label" in data:
        updates["size_label"] = sanitize_string(data["size_label"], "Size", max_len=60)
    if "wholesale_price" in data:
        updates["wholesale_price"] = validate_number(data["wholesale_price"], "Wholesale price", min_val=0, allow_zero=False)
    if "mrp" in data:
        updates["mrp"] = validate_number(data["mrp"], "MRP", min_val=0, allow_zero=True)
    if "available_quantity" in data:
        updates["available_quantity"] = validate_number(data["available_quantity"], "Available quantity", min_val=0, allow_zero=True, as_int=True)
    if "min_order_quantity" in data:
        updates["min_order_quantity"] = validate_number(data["min_order_quantity"], "MOQ", min_val=0, allow_zero=False, as_int=True)
    if "image_url" in data:
        updates["image_url"] = sanitize_string(data["image_url"], "Image URL", max_len=400) or existing.get("image_url")
    if "description" in data:
        updates["description"] = sanitize_string(data["description"], "Description", max_len=500)
    if "status" in data:
        updates["status"] = validate_enum(data["status"], ("active", "inactive"), "Status")

    db.supplier_products.update_one({"_id": prod_oid}, {"$set": updates})
    updated = db.supplier_products.find_one({"_id": prod_oid})
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "supplier_product.updated",
        "supplier_product",
        prod_oid,
        f"Updated wholesale product '{updated['name']}'",
    )
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Wholesale product updated.", "product": serialize_doc(updated)})


@supplier_portal_bp.route("/supplier-portal/sales-reports", methods=["GET"])
@require_auth
@require_business_type("supplier")
def supplier_sales_reports():
    """Return wholesale sales breakdown by product, status, and payment state."""
    db = get_db()
    orders = list(
        db.purchase_orders.find({"supplier_business_id": g.business_id}).sort("created_at", -1)
    )

    product_totals = {}
    paid_total = 0.0
    unpaid_total = 0.0
    delivered_count = 0

    for o in orders:
        st = o.get("status")
        if st in ("rejected", "cancelled"):
            continue
        if st in ("delivered", "received"):
            delivered_count += 1
        amt = float(o.get("total_amount", 0.0))
        if o.get("payment_status") == "paid":
            paid_total += amt
        else:
            unpaid_total += amt

        for it in o.get("items", []):
            key = it.get("sku", it.get("product_name"))
            bucket = product_totals.setdefault(
                key,
                {
                    "sku": key,
                    "product_name": it.get("product_name", ""),
                    "units_ordered": 0,
                    "revenue": 0.0,
                },
            )
            bucket["units_ordered"] += int(it.get("quantity", 0))
            bucket["revenue"] = round(bucket["revenue"] + float(it.get("line_total", 0.0)), 2)

    return jsonify(
        {
            "summary": {
                "total_orders": len(orders),
                "completed_deliveries": delivered_count,
                "confirmed_payments": round(paid_total, 2),
                "pending_receivables": round(unpaid_total, 2),
            },
            "top_products": sorted(
                product_totals.values(), key=lambda x: x["revenue"], reverse=True
            ),
        }
    )
