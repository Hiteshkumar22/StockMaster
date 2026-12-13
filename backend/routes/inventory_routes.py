"""Inventory operations (stock-in, stock-out, adjustment, history, valuation)."""

from flask import Blueprint, g, jsonify, request

from backend.auth import require_auth, require_roles
from backend.database import get_db
from backend.services.inventory_service import record_stock_movement
from backend.utils.serializers import serialize_doc, serialize_list
from backend.utils.validators import (
    ApiError,
    escape_regex,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
)

inventory_bp = Blueprint("inventory", __name__, url_prefix="/api/inventory")


@inventory_bp.route("/stock-in", methods=["POST"])
@require_auth
def stock_in():
    """Add stock to an active product."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    tx, product = record_stock_movement(
        db=get_db(),
        business_id=g.business_id,
        user=g.current_user,
        product_id=data.get("product_id"),
        movement_type="stock_in",
        quantity=data.get("quantity"),
        reason=data.get("reason", "Stock replenishment"),
        reference=data.get("reference", ""),
        unit_cost=data.get("unit_cost"),
        idempotency_key=data.get("idempotency_key"),
    )
    return (
        jsonify(
            {
                "message": f"Stock-in recorded for {product['name']}.",
                "transaction": serialize_doc(tx),
                "product": serialize_doc(product),
            }
        ),
        201,
    )


@inventory_bp.route("/stock-out", methods=["POST"])
@require_auth
def stock_out():
    """Deduct stock from an active product while preventing negative inventory."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    tx, product = record_stock_movement(
        db=get_db(),
        business_id=g.business_id,
        user=g.current_user,
        product_id=data.get("product_id"),
        movement_type="stock_out",
        quantity=data.get("quantity"),
        reason=data.get("reason", "Sales / dispatch"),
        reference=data.get("reference", ""),
        unit_cost=data.get("unit_cost"),
        idempotency_key=data.get("idempotency_key"),
    )
    return (
        jsonify(
            {
                "message": f"Stock-out recorded for {product['name']}.",
                "transaction": serialize_doc(tx),
                "product": serialize_doc(product),
            }
        ),
        201,
    )


@inventory_bp.route("/adjust", methods=["POST"])
@require_auth
@require_roles("Admin", "Manager")
def adjust_stock():
    """Perform a stock audit adjustment (Manager/Admin only)."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    adj_mode = sanitize_string(data.get("mode", "adjustment_set"), "Adjustment mode", required=True)
    if adj_mode not in ("adjustment_add", "adjustment_sub", "adjustment_set", "damaged", "expired"):
        raise ApiError("Invalid adjustment mode.", 400, "VALIDATION_ERROR")

    tx, product = record_stock_movement(
        db=get_db(),
        business_id=g.business_id,
        user=g.current_user,
        product_id=data.get("product_id"),
        movement_type=adj_mode,
        quantity=data.get("quantity"),
        reason=data.get("reason", "Inventory count reconciliation"),
        reference=data.get("reference", "ADJ"),
        idempotency_key=data.get("idempotency_key"),
    )
    return (
        jsonify(
            {
                "message": f"Stock adjusted for {product['name']}.",
                "transaction": serialize_doc(tx),
                "product": serialize_doc(product),
            }
        ),
        201,
    )


@inventory_bp.route("/transactions", methods=["GET"])
@require_auth
def list_transactions():
    """List inventory movement history with filtering and pagination."""
    db = get_db()
    biz_id = g.business_id

    tx_type = request.args.get("type", "").strip()
    product_id = request.args.get("product_id", "").strip()
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)

    try:
        page = max(1, int(request.args.get("page", 1)))
        limit = min(100, max(1, int(request.args.get("limit", 15))))
    except ValueError:
        raise ApiError("Invalid pagination parameters.", 400, "VALIDATION_ERROR")

    query = {"business_id": biz_id}
    if tx_type:
        query["type"] = tx_type
    if product_id:
        query["product_id"] = parse_object_id(product_id, "product ID")
    if search:
        pattern = escape_regex(search)
        query["$or"] = [
            {"product_name": {"$regex": pattern, "$options": "i"}},
            {"product_sku": {"$regex": pattern, "$options": "i"}},
            {"reason": {"$regex": pattern, "$options": "i"}},
            {"reference": {"$regex": pattern, "$options": "i"}},
            {"performed_by.name": {"$regex": pattern, "$options": "i"}},
        ]

    total = db.inventory_transactions.count_documents(query)
    items = list(
        db.inventory_transactions.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    return jsonify(
        {
            "transactions": serialize_list(items),
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "pages": max(1, (total + limit - 1) // limit),
            },
        }
    )


@inventory_bp.route("/valuation", methods=["GET"])
@require_auth
def get_valuation():
    """Return total cost valuation, retail valuation, and potential profit margin."""
    db = get_db()
    products = list(
        db.products.find({"business_id": g.business_id, "status": "active"})
    )
    total_cost = 0.0
    total_retail = 0.0
    total_units = 0
    for p in products:
        qty = int(p.get("quantity", 0))
        total_units += qty
        total_cost += qty * float(p.get("purchase_price", 0.0))
        total_retail += qty * float(p.get("selling_price", 0.0))

    return jsonify(
        {
            "total_skus": len(products),
            "total_units": total_units,
            "total_cost_value": round(total_cost, 2),
            "total_retail_value": round(total_retail, 2),
            "potential_margin": round(total_retail - total_cost, 2),
        }
    )
