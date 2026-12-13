"""Product management CRUD, search, filter, sort, pagination, and barcode lookup."""

import random
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from backend.auth import require_auth, require_roles
from backend.database import get_db
from backend.services.alert_service import sync_product_alerts
from backend.services.audit_service import log_audit
from backend.services.inventory_service import bump_sync_version
from backend.utils.serializers import serialize_doc, serialize_list, utc_now
from backend.utils.validators import (
    ApiError,
    BARCODE_REGEX,
    SKU_REGEX,
    escape_regex,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
    validate_enum,
    validate_number,
)

product_bp = Blueprint("products", __name__, url_prefix="/api/products")


def _generate_unique_barcode(db, business_id):
    settings = db.settings.find_one({"business_id": business_id}) or {}
    prefix = re_digits(settings.get("barcode_prefix", "8901001")) or "8901001"
    for _ in range(15):
        candidate = f"{prefix}{random.randint(10000, 99999)}"
        if not db.products.find_one({"business_id": business_id, "barcode": candidate}):
            return candidate
    return f"{prefix}{str(ObjectId())[-6:]}"


def re_digits(val):
    return "".join(ch for ch in str(val) if ch.isdigit())[:7]


@product_bp.route("", methods=["GET"])
@require_auth
def list_products():
    """List products with search, category/supplier/status/stock filters, sorting, and pagination."""
    db = get_db()
    biz_id = g.business_id

    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)
    category_id = request.args.get("category_id", "").strip()
    supplier_id = request.args.get("supplier_id", "").strip()
    status = request.args.get("status", "active").strip()
    stock_state = request.args.get("stock_state", "all").strip()
    sort_by = request.args.get("sort_by", "updated_at").strip()
    sort_dir = request.args.get("sort_dir", "desc").strip().lower()

    try:
        page = max(1, int(request.args.get("page", 1)))
        limit = min(100, max(1, int(request.args.get("limit", 12))))
    except ValueError:
        raise ApiError("Invalid pagination parameters.", 400, "VALIDATION_ERROR")

    query = {"business_id": biz_id}
    if status in ("active", "archived"):
        query["status"] = status

    if category_id:
        query["category_id"] = parse_object_id(category_id, "category ID")
    if supplier_id:
        query["supplier_id"] = parse_object_id(supplier_id, "supplier ID")

    if search:
        pattern = escape_regex(search)
        query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"sku": {"$regex": pattern, "$options": "i"}},
            {"barcode": {"$regex": pattern, "$options": "i"}},
            {"category_name": {"$regex": pattern, "$options": "i"}},
            {"supplier_name": {"$regex": pattern, "$options": "i"}},
        ]

    if stock_state == "out_of_stock":
        query["quantity"] = {"$lte": 0}
    elif stock_state == "low_stock":
        query["$expr"] = {
            "$and": [
                {"$gt": ["$quantity", 0]},
                {"$lte": ["$quantity", "$min_stock_level"]},
            ]
        }
    elif stock_state == "in_stock":
        query["$expr"] = {"$gt": ["$quantity", "$min_stock_level"]}

    allowed_sorts = {
        "name": "name",
        "sku": "sku",
        "quantity": "quantity",
        "purchase_price": "purchase_price",
        "selling_price": "selling_price",
        "created_at": "created_at",
        "updated_at": "updated_at",
    }
    sort_field = allowed_sorts.get(sort_by, "updated_at")
    direction = ASCENDING if sort_dir == "asc" else DESCENDING

    total = db.products.count_documents(query)
    skip = (page - 1) * limit
    items = list(
        db.products.find(query)
        .sort(sort_field, direction)
        .skip(skip)
        .limit(limit)
    )

    return jsonify(
        {
            "products": serialize_list(items),
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "pages": max(1, (total + limit - 1) // limit),
            },
        }
    )


@product_bp.route("/barcode/<barcode_value>", methods=["GET"])
@require_auth
def lookup_by_barcode(barcode_value):
    """Look up an active or archived product by barcode or SKU."""
    cleaned = sanitize_string(barcode_value, "Barcode", min_len=2, max_len=64, required=True)
    db = get_db()
    product = db.products.find_one(
        {
            "business_id": g.business_id,
            "$or": [{"barcode": cleaned}, {"sku_upper": cleaned.upper()}],
        }
    )
    if not product:
        raise ApiError(f"No product found for barcode '{cleaned}'.", 404, "PRODUCT_NOT_FOUND")
    return jsonify({"product": serialize_doc(product)})


@product_bp.route("/<product_id>", methods=["GET"])
@require_auth
def get_product_detail(product_id):
    """Return full product details plus its recent inventory transactions."""
    prod_oid = parse_object_id(product_id, "product ID")
    db = get_db()
    product = db.products.find_one({"_id": prod_oid, "business_id": g.business_id})
    if not product:
        raise ApiError("Product not found.", 404, "PRODUCT_NOT_FOUND")

    transactions = list(
        db.inventory_transactions.find(
            {"business_id": g.business_id, "product_id": prod_oid}
        )
        .sort("created_at", -1)
        .limit(15)
    )
    return jsonify(
        {
            "product": serialize_doc(product),
            "transactions": serialize_list(transactions),
        }
    )


@product_bp.route("", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def create_product():
    """Create a new product with unique SKU and barcode validation."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    biz_id = g.business_id

    name = sanitize_string(data.get("name"), "Product name", min_len=2, max_len=140, required=True)
    sku = sanitize_string(data.get("sku"), "SKU", min_len=2, max_len=40, required=True).upper()
    if not SKU_REGEX.match(sku):
        raise ApiError("SKU may only contain letters, numbers, hyphens, and underscores.", 400, "VALIDATION_ERROR")

    barcode = sanitize_string(data.get("barcode", ""), "Barcode", max_len=64)
    if barcode:
        if not BARCODE_REGEX.match(barcode):
            raise ApiError("Barcode must be 3-64 alphanumeric/hyphen/underscore characters.", 400, "VALIDATION_ERROR")
    else:
        barcode = _generate_unique_barcode(db, biz_id)

    category_oid = parse_object_id(data.get("category_id"), "category")
    category = db.categories.find_one({"_id": category_oid, "business_id": biz_id})
    if not category:
        raise ApiError("Selected category not found.", 404, "CATEGORY_NOT_FOUND")

    supplier_oid = None
    supplier_name = ""
    if data.get("supplier_id"):
        supplier_oid = parse_object_id(data.get("supplier_id"), "supplier")
        supplier = db.suppliers.find_one({"_id": supplier_oid, "business_id": biz_id})
        if not supplier:
            raise ApiError("Selected supplier not found.", 404, "SUPPLIER_NOT_FOUND")
        supplier_name = supplier["name"]

    purchase_price = validate_number(data.get("purchase_price"), "Purchase price", min_val=0, allow_zero=True)
    selling_price = validate_number(data.get("selling_price"), "Selling price", min_val=0, allow_zero=True)
    quantity = validate_number(data.get("quantity", 0), "Available quantity", min_val=0, allow_zero=True, as_int=True)
    min_stock_level = validate_number(data.get("min_stock_level", 10), "Minimum stock level", min_val=0, allow_zero=True, as_int=True)
    unit = sanitize_string(data.get("unit", "units"), "Unit", max_len=30) or "units"
    brand = sanitize_string(data.get("brand", ""), "Brand", max_len=80)
    size_label = sanitize_string(data.get("size_label", ""), "Product size", max_len=60)
    image_url = sanitize_string(data.get("image_url", ""), "Image URL", max_len=400)
    description = sanitize_string(data.get("description", ""), "Description", max_len=500)
    status = validate_enum(data.get("status", "active"), ("active", "archived"), "Status")

    now = utc_now()
    prod_id = ObjectId()
    product_doc = {
        "_id": prod_id,
        "business_id": biz_id,
        "name": name,
        "brand": brand,
        "size_label": size_label,
        "image_url": image_url,
        "sku": sku,
        "sku_upper": sku,
        "barcode": barcode,
        "category_id": category_oid,
        "category_name": category["name"],
        "supplier_id": supplier_oid,
        "supplier_name": supplier_name,
        "purchase_price": purchase_price,
        "selling_price": selling_price,
        "quantity": quantity,
        "min_stock_level": min_stock_level,
        "unit": unit,
        "description": description,
        "status": status,
        "created_at": now,
        "updated_at": now,
    }

    try:
        db.products.insert_one(product_doc)
    except DuplicateKeyError as exc:
        msg = str(exc).lower()
        if "barcode" in msg:
            raise ApiError(f"Barcode '{barcode}' is already assigned to another product.", 409, "DUPLICATE_BARCODE")
        raise ApiError(f"SKU '{sku}' already exists.", 409, "DUPLICATE_SKU")

    if quantity > 0:
        db.inventory_transactions.insert_one(
            {
                "business_id": biz_id,
                "product_id": prod_id,
                "product_name": name,
                "product_sku": sku,
                "type": "stock_in",
                "quantity_change": quantity,
                "quantity_abs": quantity,
                "previous_quantity": 0,
                "new_quantity": quantity,
                "unit_cost": purchase_price,
                "total_value": round(quantity * purchase_price, 2),
                "reason": "Initial opening stock",
                "reference": "OPENING",
                "purchase_order_id": None,
                "performed_by": {
                    "user_id": g.current_user["_id"],
                    "name": g.current_user["name"],
                    "email": g.current_user["email"],
                    "role": g.current_user["role"],
                },
                "created_at": now,
            }
        )

    sync_product_alerts(db, biz_id, product_doc)
    log_audit(
        db,
        biz_id,
        g.current_user,
        "product.created",
        "product",
        prod_id,
        f"Created product '{name}' (SKU: {sku}, Qty: {quantity})",
    )
    bump_sync_version(db, biz_id)

    return jsonify({"message": "Product added successfully.", "product": serialize_doc(product_doc)}), 201


@product_bp.route("/<product_id>", methods=["PUT", "PATCH"])
@require_auth
@require_roles("Admin", "Manager")
def update_product(product_id):
    """Update product metadata, pricing, category, supplier, or status."""
    prod_oid = parse_object_id(product_id, "product ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    biz_id = g.business_id

    existing = db.products.find_one({"_id": prod_oid, "business_id": biz_id})
    if not existing:
        raise ApiError("Product not found.", 404, "PRODUCT_NOT_FOUND")

    updates = {"updated_at": utc_now()}
    if "name" in data:
        updates["name"] = sanitize_string(data["name"], "Product name", min_len=2, max_len=140, required=True)
    if "sku" in data:
        sku = sanitize_string(data["sku"], "SKU", min_len=2, max_len=40, required=True).upper()
        if not SKU_REGEX.match(sku):
            raise ApiError("Invalid SKU format.", 400, "VALIDATION_ERROR")
        updates["sku"] = sku
        updates["sku_upper"] = sku
    if "barcode" in data:
        barcode = sanitize_string(data["barcode"], "Barcode", max_len=64)
        if barcode and not BARCODE_REGEX.match(barcode):
            raise ApiError("Invalid barcode format.", 400, "VALIDATION_ERROR")
        updates["barcode"] = barcode or existing.get("barcode", "")
    if "category_id" in data:
        cat_oid = parse_object_id(data["category_id"], "category")
        cat = db.categories.find_one({"_id": cat_oid, "business_id": biz_id})
        if not cat:
            raise ApiError("Category not found.", 404, "CATEGORY_NOT_FOUND")
        updates["category_id"] = cat_oid
        updates["category_name"] = cat["name"]
    if "supplier_id" in data:
        if data["supplier_id"]:
            sup_oid = parse_object_id(data["supplier_id"], "supplier")
            sup = db.suppliers.find_one({"_id": sup_oid, "business_id": biz_id})
            if not sup:
                raise ApiError("Supplier not found.", 404, "SUPPLIER_NOT_FOUND")
            updates["supplier_id"] = sup_oid
            updates["supplier_name"] = sup["name"]
        else:
            updates["supplier_id"] = None
            updates["supplier_name"] = ""
    if "purchase_price" in data:
        updates["purchase_price"] = validate_number(data["purchase_price"], "Purchase price", min_val=0, allow_zero=True)
    if "selling_price" in data:
        updates["selling_price"] = validate_number(data["selling_price"], "Selling price", min_val=0, allow_zero=True)
    if "min_stock_level" in data:
        updates["min_stock_level"] = validate_number(data["min_stock_level"], "Minimum stock level", min_val=0, allow_zero=True, as_int=True)
    if "unit" in data:
        updates["unit"] = sanitize_string(data["unit"], "Unit", max_len=30) or "units"
    if "brand" in data:
        updates["brand"] = sanitize_string(data["brand"], "Brand", max_len=80)
    if "size_label" in data:
        updates["size_label"] = sanitize_string(data["size_label"], "Product size", max_len=60)
    if "image_url" in data:
        updates["image_url"] = sanitize_string(data["image_url"], "Image URL", max_len=400)
    if "description" in data:
        updates["description"] = sanitize_string(data["description"], "Description", max_len=500)
    if "status" in data:
        updates["status"] = validate_enum(data["status"], ("active", "archived"), "Status")

    try:
        db.products.update_one({"_id": prod_oid, "business_id": biz_id}, {"$set": updates})
    except DuplicateKeyError as exc:
        msg = str(exc).lower()
        if "barcode" in msg:
            raise ApiError("Barcode already assigned to another product.", 409, "DUPLICATE_BARCODE")
        raise ApiError("SKU already exists.", 409, "DUPLICATE_SKU")

    updated = db.products.find_one({"_id": prod_oid})
    sync_product_alerts(db, biz_id, updated)
    action_name = "product.archived" if updates.get("status") == "archived" else "product.updated"
    log_audit(
        db,
        biz_id,
        g.current_user,
        action_name,
        "product",
        prod_oid,
        f"Updated product '{updated['name']}' (SKU: {updated['sku']})",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Product updated successfully.", "product": serialize_doc(updated)})


@product_bp.route("/<product_id>", methods=["DELETE"])
@require_auth
@require_roles("Admin", "Manager")
def archive_or_delete_product(product_id):
    """
    Archive a product by default, or permanently delete (Admin only) when
    `?permanent=true` is requested. Newly added products with only opening stock
    delete directly; products with sales/PO/movement history require `?force=true`.
    """
    prod_oid = parse_object_id(product_id, "product ID")
    permanent = request.args.get("permanent", "false").lower() == "true"
    force = request.args.get("force", "false").lower() == "true"
    db = get_db()
    biz_id = g.business_id

    product = db.products.find_one({"_id": prod_oid, "business_id": biz_id})
    if not product:
        raise ApiError("Product not found.", 404, "PRODUCT_NOT_FOUND")

    if permanent:
        if g.current_user["role"] != "Admin":
            raise ApiError("Only Admins can permanently delete products.", 403, "FORBIDDEN")

        open_po_count = db.purchase_orders.count_documents(
            {
                "business_id": biz_id,
                "items.product_id": prod_oid,
                "status": {"$in": ["pending", "accepted", "packed", "dispatched", "delivered"]},
            }
        )
        if open_po_count > 0:
            raise ApiError(
                "Cannot permanently delete a product linked to an active/pending purchase order. Cancel or complete the order first.",
                409,
                "PRODUCT_IN_OPEN_ORDER",
            )

        real_tx_count = db.inventory_transactions.count_documents(
            {"business_id": biz_id, "product_id": prod_oid, "reference": {"$ne": "OPENING"}}
        )
        sale_count = db.sale_items.count_documents({"business_id": biz_id, "product_id": prod_oid})
        po_count = db.purchase_orders.count_documents({"business_id": biz_id, "items.product_id": prod_oid})

        if (real_tx_count > 0 or sale_count > 0 or po_count > 0) and not force:
            raise ApiError(
                "This product has sales, purchase order, or stock movement history. Archive it instead or confirm Force Delete.",
                409,
                "PRODUCT_HAS_HISTORY",
            )

        db.products.delete_one({"_id": prod_oid, "business_id": biz_id})
        db.inventory_transactions.delete_many(
            {"business_id": biz_id, "product_id": prod_oid, "reference": "OPENING"}
        )
        db.notifications.update_many(
            {"business_id": biz_id, "entity_id": str(prod_oid), "is_resolved": False},
            {"$set": {"is_resolved": True, "resolved_at": utc_now()}},
        )
        log_audit(
            db,
            biz_id,
            g.current_user,
            "product.deleted",
            "product",
            prod_oid,
            f"Permanently deleted product '{product['name']}' (SKU: {product['sku']})",
        )
        bump_sync_version(db, biz_id)
        return jsonify({"message": "Product permanently deleted."})

    db.products.update_one(
        {"_id": prod_oid, "business_id": biz_id},
        {"$set": {"status": "archived", "updated_at": utc_now()}},
    )
    archived = db.products.find_one({"_id": prod_oid})
    sync_product_alerts(db, biz_id, archived)
    log_audit(
        db,
        biz_id,
        g.current_user,
        "product.archived",
        "product",
        prod_oid,
        f"Archived product '{product['name']}' (SKU: {product['sku']})",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Product archived successfully.", "product": serialize_doc(archived)})


@product_bp.route("/bulk-import", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def bulk_import_products():
    """Import multiple products safely while skipping duplicate SKUs."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    rows = data.get("products")
    if not isinstance(rows, list) or len(rows) == 0:
        raise ApiError("Provide a non-empty list of products to import.", 400, "VALIDATION_ERROR")
    if len(rows) > 100:
        raise ApiError("Maximum 100 products can be imported per batch.", 400, "VALIDATION_ERROR")

    db = get_db()
    biz_id = g.business_id
    now = utc_now()
    imported = 0
    skipped = []

    for idx, row in enumerate(rows):
        if not isinstance(row, dict):
            skipped.append({"row": idx + 1, "reason": "Invalid row format"})
            continue
        try:
            name = sanitize_string(row.get("name"), "Name", min_len=2, max_len=140, required=True)
            sku = sanitize_string(row.get("sku"), "SKU", min_len=2, max_len=40, required=True).upper()
            if not SKU_REGEX.match(sku):
                raise ApiError("Invalid SKU format", 400)
            cat_name = sanitize_string(row.get("category_name", "General"), "Category", max_len=80) or "General"
            cat = db.categories.find_one({"business_id": biz_id, "name_lower": cat_name.lower()})
            if not cat:
                cat = {
                    "_id": ObjectId(),
                    "business_id": biz_id,
                    "name": cat_name,
                    "name_lower": cat_name.lower(),
                    "description": "Imported category",
                    "color": "#2563eb",
                    "created_at": now,
                    "updated_at": now,
                }
                db.categories.insert_one(cat)

            p_price = validate_number(row.get("purchase_price", 0), "Purchase price", min_val=0, allow_zero=True)
            s_price = validate_number(row.get("selling_price", 0), "Selling price", min_val=0, allow_zero=True)
            qty = validate_number(row.get("quantity", 0), "Quantity", min_val=0, allow_zero=True, as_int=True)
            min_lvl = validate_number(row.get("min_stock_level", 10), "Min stock", min_val=0, allow_zero=True, as_int=True)
            barcode = sanitize_string(row.get("barcode", ""), "Barcode", max_len=64) or _generate_unique_barcode(db, biz_id)

            doc = {
                "_id": ObjectId(),
                "business_id": biz_id,
                "name": name,
                "brand": sanitize_string(row.get("brand", ""), "Brand", max_len=80),
                "size_label": sanitize_string(row.get("size_label", ""), "Size", max_len=60),
                "image_url": "",
                "sku": sku,
                "sku_upper": sku,
                "barcode": barcode,
                "category_id": cat["_id"],
                "category_name": cat["name"],
                "supplier_id": None,
                "supplier_name": "",
                "purchase_price": p_price,
                "selling_price": s_price,
                "quantity": qty,
                "min_stock_level": min_lvl,
                "unit": sanitize_string(row.get("unit", "units"), "Unit", max_len=30) or "units",
                "description": sanitize_string(row.get("description", ""), "Description", max_len=300),
                "status": "active",
                "created_at": now,
                "updated_at": now,
            }
            db.products.insert_one(doc)
            sync_product_alerts(db, biz_id, doc)
            imported += 1
        except (ApiError, DuplicateKeyError) as exc:
            skipped.append({"row": idx + 1, "sku": row.get("sku", ""), "reason": getattr(exc, "message", "Duplicate SKU or barcode")})

    if imported > 0:
        log_audit(
            db,
            biz_id,
            g.current_user,
            "product.bulk_imported",
            "product",
            biz_id,
            f"Bulk imported {imported} product(s) ({len(skipped)} skipped)",
        )
        bump_sync_version(db, biz_id)

    return jsonify(
        {
            "message": f"Imported {imported} product(s).",
            "imported_count": imported,
            "skipped": skipped,
        }
    )
