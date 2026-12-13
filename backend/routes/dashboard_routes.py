"""Dashboard KPIs, analytics charts, recent activity, and real-time sync state routes."""

from datetime import timedelta
from flask import Blueprint, g, jsonify

from backend.auth import require_auth
from backend.database import get_db
from backend.utils.serializers import serialize_list, utc_now

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")


@dashboard_bp.route("/sync-state", methods=["GET"])
@require_auth
def get_sync_state():
    """
    Lightweight polling endpoint compatible with serverless deployment.
    Returns workspace sync_version and unread alert count in a minimal payload.
    """
    db = get_db()
    biz = db.businesses.find_one(
        {"_id": g.business_id}, {"sync_version": 1, "last_synced_at": 1}
    )
    unread_alerts = db.notifications.count_documents(
        {"business_id": g.business_id, "is_resolved": False, "is_read": False}
    )
    active_alerts = db.notifications.count_documents(
        {"business_id": g.business_id, "is_resolved": False}
    )
    return jsonify(
        {
            "sync_version": biz.get("sync_version", 1) if biz else 1,
            "unread_alerts": unread_alerts,
            "active_alerts": active_alerts,
            "server_time": utc_now().isoformat().replace("+00:00", "Z"),
        }
    )


@dashboard_bp.route("", methods=["GET"])
@require_auth
def get_dashboard():
    """Calculate real-time dashboard KPIs, charts, alerts, and activity from MongoDB."""
    db = get_db()
    biz_id = g.business_id
    now = utc_now()

    active_products = list(
        db.products.find({"business_id": biz_id, "status": "active"})
    )
    total_products = len(active_products)
    total_categories = db.categories.count_documents({"business_id": biz_id})
    total_suppliers = db.suppliers.count_documents(
        {"business_id": biz_id, "status": "active"}
    )

    total_units = 0
    total_inventory_value = 0.0
    total_retail_value = 0.0
    low_stock_products = []
    out_of_stock_products = []
    category_map = {}

    for p in active_products:
        qty = int(p.get("quantity", 0))
        min_lvl = int(p.get("min_stock_level", 0))
        cost = float(p.get("purchase_price", 0.0))
        sell = float(p.get("selling_price", 0.0))

        total_units += qty
        total_inventory_value += qty * cost
        total_retail_value += qty * sell

        cat_name = p.get("category_name") or "Uncategorized"
        if cat_name not in category_map:
            category_map[cat_name] = {"category": cat_name, "products": 0, "units": 0, "value": 0.0}
        category_map[cat_name]["products"] += 1
        category_map[cat_name]["units"] += qty
        category_map[cat_name]["value"] = round(category_map[cat_name]["value"] + qty * cost, 2)

        if qty <= 0:
            out_of_stock_products.append(p)
        elif qty <= min_lvl:
            low_stock_products.append(p)

    # 7-day Stock-In and Stock-Out statistics
    seven_days_ago = (now - timedelta(days=6)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    recent_tx_window = list(
        db.inventory_transactions.find(
            {"business_id": biz_id, "created_at": {"$gte": seven_days_ago}}
        )
    )

    daily_buckets = {}
    for offset in range(7):
        day = (seven_days_ago + timedelta(days=offset)).strftime("%Y-%m-%d")
        label = (seven_days_ago + timedelta(days=offset)).strftime("%b %d")
        daily_buckets[day] = {"date": day, "label": label, "stock_in": 0, "stock_out": 0}

    stock_in_total_units = 0
    stock_out_total_units = 0
    for tx in recent_tx_window:
        dt = tx.get("created_at")
        if dt:
            key = dt.strftime("%Y-%m-%d")
            delta = int(tx.get("quantity_change", 0))
            if delta > 0:
                stock_in_total_units += delta
                if key in daily_buckets:
                    daily_buckets[key]["stock_in"] += delta
            elif delta < 0:
                stock_out_total_units += abs(delta)
                if key in daily_buckets:
                    daily_buckets[key]["stock_out"] += abs(delta)

    recent_transactions = list(
        db.inventory_transactions.find({"business_id": biz_id})
        .sort("created_at", -1)
        .limit(8)
    )
    recent_activity = list(
        db.audit_logs.find({"business_id": biz_id})
        .sort("created_at", -1)
        .limit(8)
    )
    active_alerts = list(
        db.notifications.find({"business_id": biz_id, "is_resolved": False})
        .sort("created_at", -1)
        .limit(8)
    )
    pending_pos = db.purchase_orders.count_documents(
        {"business_id": biz_id, "status": {"$in": ["pending", "accepted", "packed", "dispatched", "delivered"]}}
    )

    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today_sales_docs = list(
        db.sales.find({"business_id": biz_id, "created_at": {"$gte": today_start}})
    )
    today_sales = round(sum(float(s.get("total_amount", 0.0)) for s in today_sales_docs), 2)
    today_gross_profit = round(sum(float(s.get("gross_profit", 0.0)) for s in today_sales_docs), 2)

    unpaid_pos = list(
        db.purchase_orders.find(
            {
                "business_id": biz_id,
                "status": {"$nin": ["rejected", "cancelled"]},
                "payment_status": {"$ne": "paid"},
            },
            {"total_amount": 1},
        )
    )
    pending_supplier_payments = round(sum(float(p.get("total_amount", 0.0)) for p in unpaid_pos), 2)

    biz = db.businesses.find_one({"_id": biz_id}, {"sync_version": 1})

    return jsonify(
        {
            "sync_version": biz.get("sync_version", 1) if biz else 1,
            "kpis": {
                "total_products": total_products,
                "total_units": total_units,
                "total_categories": total_categories,
                "total_suppliers": total_suppliers,
                "total_inventory_value": round(total_inventory_value, 2),
                "total_retail_value": round(total_retail_value, 2),
                "low_stock_count": len(low_stock_products),
                "out_of_stock_count": len(out_of_stock_products),
                "pending_purchase_orders": pending_pos,
                "today_sales": today_sales,
                "today_gross_profit": today_gross_profit,
                "pending_supplier_payments": pending_supplier_payments,
                "stock_in_7d": stock_in_total_units,
                "stock_out_7d": stock_out_total_units,
            },
            "charts": {
                "stock_movement_7d": list(daily_buckets.values()),
                "category_breakdown": sorted(
                    category_map.values(), key=lambda x: x["value"], reverse=True
                ),
                "stock_health": [
                    {
                        "label": "Healthy",
                        "value": max(0, total_products - len(low_stock_products) - len(out_of_stock_products)),
                    },
                    {"label": "Low Stock", "value": len(low_stock_products)},
                    {"label": "Out of Stock", "value": len(out_of_stock_products)},
                ],
            },
            "low_stock_products": serialize_list(
                sorted(low_stock_products + out_of_stock_products, key=lambda x: x.get("quantity", 0))[:8]
            ),
            "recent_transactions": serialize_list(recent_transactions),
            "recent_activity": serialize_list(recent_activity),
            "active_alerts": serialize_list(active_alerts),
        }
    )
