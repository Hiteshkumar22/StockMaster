"""Category management routes with safe delete and product-count aggregation."""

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
)

category_bp = Blueprint("categories", __name__, url_prefix="/api/categories")


@category_bp.route("", methods=["GET"])
@require_auth
def list_categories():
    """List categories with search and live category-wise product counts."""
    db = get_db()
    biz_id = g.business_id
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=100)

    query = {"business_id": biz_id}
    if search:
        pattern = escape_regex(search)
        query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"description": {"$regex": pattern, "$options": "i"}},
        ]

    categories = list(db.categories.find(query).sort("name", 1))
    products = list(db.products.find({"business_id": biz_id}, {"category_id": 1, "quantity": 1, "purchase_price": 1, "status": 1}))

    stats = {}
    for p in products:
        cid = str(p.get("category_id"))
        if cid not in stats:
            stats[cid] = {"product_count": 0, "active_count": 0, "total_units": 0, "total_value": 0.0}
        stats[cid]["product_count"] += 1
        if p.get("status") == "active":
            qty = int(p.get("quantity", 0))
            stats[cid]["active_count"] += 1
            stats[cid]["total_units"] += qty
            stats[cid]["total_value"] = round(stats[cid]["total_value"] + qty * float(p.get("purchase_price", 0.0)), 2)

    enriched = []
    for cat in categories:
        item = serialize_doc(cat)
        cat_stats = stats.get(item["id"], {"product_count": 0, "active_count": 0, "total_units": 0, "total_value": 0.0})
        item.update(cat_stats)
        enriched.append(item)

    return jsonify({"categories": enriched})


@category_bp.route("/<category_id>", methods=["GET"])
@require_auth
def get_category_detail(category_id):
    """Return category details along with its associated products."""
    cat_oid = parse_object_id(category_id, "category ID")
    db = get_db()
    cat = db.categories.find_one({"_id": cat_oid, "business_id": g.business_id})
    if not cat:
        raise ApiError("Category not found.", 404, "CATEGORY_NOT_FOUND")

    products = list(
        db.products.find({"business_id": g.business_id, "category_id": cat_oid}).sort("name", 1)
    )
    item = serialize_doc(cat)
    item["product_count"] = len(products)
    return jsonify({"category": item, "products": serialize_list(products)})


@category_bp.route("", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def create_category():
    """Create a new product category."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    name = sanitize_string(data.get("name"), "Category name", min_len=2, max_len=80, required=True)
    description = sanitize_string(data.get("description", ""), "Description", max_len=300)
    color = sanitize_string(data.get("color", "#2563eb"), "Color", max_len=20) or "#2563eb"

    db = get_db()
    now = utc_now()
    cat_doc = {
        "_id": ObjectId(),
        "business_id": g.business_id,
        "name": name,
        "name_lower": name.lower(),
        "description": description,
        "color": color,
        "created_at": now,
        "updated_at": now,
    }
    try:
        db.categories.insert_one(cat_doc)
    except DuplicateKeyError:
        raise ApiError(f"Category '{name}' already exists.", 409, "DUPLICATE_CATEGORY")

    log_audit(
        db,
        g.business_id,
        g.current_user,
        "category.created",
        "category",
        cat_doc["_id"],
        f"Created category '{name}'",
    )
    bump_sync_version(db, g.business_id)
    res = serialize_doc(cat_doc)
    res["product_count"] = 0
    return jsonify({"message": "Category created.", "category": res}), 201


@category_bp.route("/<category_id>", methods=["PUT", "PATCH"])
@require_auth
@require_roles("Admin", "Manager")
def update_category(category_id):
    """Update a category and propagate category_name on linked products."""
    cat_oid = parse_object_id(category_id, "category ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    biz_id = g.business_id

    existing = db.categories.find_one({"_id": cat_oid, "business_id": biz_id})
    if not existing:
        raise ApiError("Category not found.", 404, "CATEGORY_NOT_FOUND")

    updates = {"updated_at": utc_now()}
    if "name" in data:
        name = sanitize_string(data["name"], "Category name", min_len=2, max_len=80, required=True)
        updates["name"] = name
        updates["name_lower"] = name.lower()
    if "description" in data:
        updates["description"] = sanitize_string(data["description"], "Description", max_len=300)
    if "color" in data:
        updates["color"] = sanitize_string(data["color"], "Color", max_len=20) or "#2563eb"

    try:
        db.categories.update_one({"_id": cat_oid, "business_id": biz_id}, {"$set": updates})
    except DuplicateKeyError:
        raise ApiError("Another category with this name already exists.", 409, "DUPLICATE_CATEGORY")

    if "name" in updates:
        db.products.update_many(
            {"business_id": biz_id, "category_id": cat_oid},
            {"$set": {"category_name": updates["name"]}},
        )

    updated = db.categories.find_one({"_id": cat_oid})
    log_audit(
        db,
        biz_id,
        g.current_user,
        "category.updated",
        "category",
        cat_oid,
        f"Updated category '{updated['name']}'",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": "Category updated.", "category": serialize_doc(updated)})


@category_bp.route("/<category_id>", methods=["DELETE"])
@require_auth
@require_roles("Admin", "Manager")
def delete_category(category_id):
    """
    Delete a category safely when unused, reassign products via `?reassign_to=<id>`,
    or force-delete (Admin only) via `?force=true` moving products to Uncategorized.
    """
    cat_oid = parse_object_id(category_id, "category ID")
    force = request.args.get("force", "false").lower() == "true"
    reassign_to = request.args.get("reassign_to", "").strip()
    db = get_db()
    biz_id = g.business_id

    cat = db.categories.find_one({"_id": cat_oid, "business_id": biz_id})
    if not cat:
        raise ApiError("Category not found.", 404, "CATEGORY_NOT_FOUND")

    linked_count = db.products.count_documents(
        {"business_id": biz_id, "category_id": cat_oid}
    )
    if linked_count > 0:
        if reassign_to:
            target_oid = parse_object_id(reassign_to, "target category ID")
            if target_oid == cat_oid:
                raise ApiError("Cannot reassign products to the same category being deleted.", 400, "VALIDATION_ERROR")
            target_cat = db.categories.find_one({"_id": target_oid, "business_id": biz_id})
            if not target_cat:
                raise ApiError("Target category not found.", 404, "CATEGORY_NOT_FOUND")
            db.products.update_many(
                {"business_id": biz_id, "category_id": cat_oid},
                {"$set": {"category_id": target_oid, "category_name": target_cat["name"], "updated_at": utc_now()}},
            )
        elif force:
            if g.current_user["role"] != "Admin":
                raise ApiError("Only Admins can force-delete a category with linked products.", 403, "FORBIDDEN")
            db.products.update_many(
                {"business_id": biz_id, "category_id": cat_oid},
                {"$set": {"category_id": None, "category_name": "Uncategorized", "updated_at": utc_now()}},
            )
        else:
            raise ApiError(
                f"Cannot delete category '{cat['name']}': {linked_count} product(s) are assigned to it. Reassign or remove them first.",
                409,
                "CATEGORY_IN_USE",
                {"product_count": linked_count},
            )

    db.categories.delete_one({"_id": cat_oid, "business_id": biz_id})
    log_audit(
        db,
        biz_id,
        g.current_user,
        "category.deleted",
        "category",
        cat_oid,
        f"Deleted category '{cat['name']}'",
    )
    bump_sync_version(db, biz_id)
    return jsonify({"message": f"Category '{cat['name']}' deleted."})
