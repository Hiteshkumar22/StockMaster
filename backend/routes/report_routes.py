"""Reports and analytics endpoints supporting 9 report modes and CSV export."""

import csv
import io
from datetime import datetime, timedelta, timezone
from flask import Blueprint, Response, g, jsonify, request

from backend.auth import require_auth
from backend.database import get_db
from backend.utils.serializers import serialize_value, utc_now
from backend.utils.validators import ApiError, parse_object_id

report_bp = Blueprint("reports", __name__, url_prefix="/api/reports")

REPORT_TYPES = (
    "inventory",
    "products",
    "stock_in",
    "stock_out",
    "suppliers",
    "low_stock",
    "valuation",
    "date_wise",
    "category_wise",
)


def _parse_date_range():
    start_str = request.args.get("start_date", "").strip()
    end_str = request.args.get("end_date", "").strip()

    now = utc_now()
    if start_str:
        try:
            start_dt = datetime.strptime(start_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            raise ApiError("Invalid start_date format. Use YYYY-MM-DD.", 400, "VALIDATION_ERROR")
    else:
        start_dt = (now - timedelta(days=30)).replace(hour=0, minute=0, second=0, microsecond=0)

    if end_str:
        try:
            end_dt = datetime.strptime(end_str, "%Y-%m-%d").replace(
                hour=23, minute=59, second=59, microsecond=999999, tzinfo=timezone.utc
            )
        except ValueError:
            raise ApiError("Invalid end_date format. Use YYYY-MM-DD.", 400, "VALIDATION_ERROR")
    else:
        end_dt = now

    if start_dt > end_dt:
        raise ApiError("Start date cannot be after end date.", 400, "VALIDATION_ERROR")
    return start_dt, end_dt


def _build_report(db, biz_id, report_type, start_dt, end_dt, category_id=""):
    if report_type not in REPORT_TYPES:
        raise ApiError(f"Unsupported report type '{report_type}'.", 400, "VALIDATION_ERROR")

    prod_query = {"business_id": biz_id, "status": "active"}
    if category_id:
        prod_query["category_id"] = parse_object_id(category_id, "category ID")

    products = list(db.products.find(prod_query).sort("name", 1))
    tx_query = {
        "business_id": biz_id,
        "created_at": {"$gte": start_dt, "$lte": end_dt},
    }
    transactions = list(db.inventory_transactions.find(tx_query).sort("created_at", -1))

    if report_type in ("inventory", "products"):
        rows = [
            {
                "sku": p["sku"],
                "name": p["name"],
                "category": p.get("category_name", ""),
                "supplier": p.get("supplier_name", "-"),
                "quantity": int(p.get("quantity", 0)),
                "min_stock_level": int(p.get("min_stock_level", 0)),
                "purchase_price": float(p.get("purchase_price", 0.0)),
                "selling_price": float(p.get("selling_price", 0.0)),
                "stock_value": round(int(p.get("quantity", 0)) * float(p.get("purchase_price", 0.0)), 2),
                "stock_status": "Out of Stock"
                if p.get("quantity", 0) <= 0
                else ("Low Stock" if p.get("quantity", 0) <= p.get("min_stock_level", 0) else "Healthy"),
            }
            for p in products
        ]
        summary = {
            "total_skus": len(rows),
            "total_units": sum(r["quantity"] for r in rows),
            "total_cost_value": round(sum(r["stock_value"] for r in rows), 2),
        }
        return {"title": "Inventory & Product Status Report", "columns": ["sku", "name", "category", "supplier", "quantity", "min_stock_level", "purchase_price", "selling_price", "stock_value", "stock_status"], "rows": rows, "summary": summary}

    if report_type == "stock_in":
        filtered = [t for t in transactions if int(t.get("quantity_change", 0)) > 0]
        rows = [
            {
                "date": serialize_value(t["created_at"])[:19].replace("T", " "),
                "sku": t.get("product_sku", ""),
                "product": t.get("product_name", ""),
                "type": t.get("type", ""),
                "quantity_added": int(t.get("quantity_abs", 0)),
                "unit_cost": float(t.get("unit_cost", 0.0)),
                "total_value": float(t.get("total_value", 0.0)),
                "reference": t.get("reference", "-"),
                "performed_by": t.get("performed_by", {}).get("name", ""),
            }
            for t in filtered
        ]
        summary = {
            "total_entries": len(rows),
            "total_units_added": sum(r["quantity_added"] for r in rows),
            "total_value": round(sum(r["total_value"] for r in rows), 2),
        }
        return {"title": "Stock-In Report", "columns": ["date", "sku", "product", "type", "quantity_added", "unit_cost", "total_value", "reference", "performed_by"], "rows": rows, "summary": summary}

    if report_type == "stock_out":
        filtered = [t for t in transactions if int(t.get("quantity_change", 0)) < 0]
        rows = [
            {
                "date": serialize_value(t["created_at"])[:19].replace("T", " "),
                "sku": t.get("product_sku", ""),
                "product": t.get("product_name", ""),
                "type": t.get("type", ""),
                "quantity_removed": int(t.get("quantity_abs", 0)),
                "unit_cost": float(t.get("unit_cost", 0.0)),
                "total_value": float(t.get("total_value", 0.0)),
                "reason": t.get("reason", "-"),
                "performed_by": t.get("performed_by", {}).get("name", ""),
            }
            for t in filtered
        ]
        summary = {
            "total_entries": len(rows),
            "total_units_removed": sum(r["quantity_removed"] for r in rows),
            "total_value": round(sum(r["total_value"] for r in rows), 2),
        }
        return {"title": "Stock-Out Report", "columns": ["date", "sku", "product", "type", "quantity_removed", "unit_cost", "total_value", "reason", "performed_by"], "rows": rows, "summary": summary}

    if report_type == "low_stock":
        low = [p for p in products if int(p.get("quantity", 0)) <= int(p.get("min_stock_level", 0))]
        rows = [
            {
                "sku": p["sku"],
                "name": p["name"],
                "category": p.get("category_name", ""),
                "supplier": p.get("supplier_name", "-"),
                "current_qty": int(p.get("quantity", 0)),
                "min_stock_level": int(p.get("min_stock_level", 0)),
                "shortfall": max(0, int(p.get("min_stock_level", 0)) - int(p.get("quantity", 0))),
                "suggested_reorder": max(10, int(p.get("min_stock_level", 0)) * 2 - int(p.get("quantity", 0))),
                "status": "Out of Stock" if int(p.get("quantity", 0)) <= 0 else "Low Stock",
            }
            for p in sorted(low, key=lambda x: int(x.get("quantity", 0)))
        ]
        summary = {
            "low_stock_skus": sum(1 for r in rows if r["current_qty"] > 0),
            "out_of_stock_skus": sum(1 for r in rows if r["current_qty"] <= 0),
            "total_suggested_units": sum(r["suggested_reorder"] for r in rows),
        }
        return {"title": "Low-Stock & Restock Report", "columns": ["sku", "name", "category", "supplier", "current_qty", "min_stock_level", "shortfall", "suggested_reorder", "status"], "rows": rows, "summary": summary}

    if report_type == "suppliers":
        suppliers = list(db.suppliers.find({"business_id": biz_id}).sort("name", 1))
        pos = list(db.purchase_orders.find({"business_id": biz_id, "created_at": {"$gte": start_dt, "$lte": end_dt}}))
        rows = []
        for s in suppliers:
            s_prods = [p for p in products if p.get("supplier_id") == s["_id"]]
            s_pos = [po for po in pos if po.get("supplier_id") == s["_id"]]
            rows.append(
                {
                    "supplier_name": s["name"],
                    "contact_person": s.get("contact_person", "-"),
                    "phone": s.get("phone", ""),
                    "email": s.get("email", ""),
                    "status": s.get("status", "active"),
                    "products_supplied": len(s_prods),
                    "purchase_orders": len(s_pos),
                    "total_order_value": round(sum(float(po.get("total_amount", 0.0)) for po in s_pos), 2),
                }
            )
        summary = {
            "total_suppliers": len(rows),
            "total_orders": sum(r["purchase_orders"] for r in rows),
            "total_spend": round(sum(r["total_order_value"] for r in rows), 2),
        }
        return {"title": "Supplier Performance Report", "columns": ["supplier_name", "contact_person", "phone", "email", "status", "products_supplied", "purchase_orders", "total_order_value"], "rows": rows, "summary": summary}

    if report_type == "valuation":
        rows = []
        total_cost = 0.0
        total_retail = 0.0
        for p in products:
            qty = int(p.get("quantity", 0))
            cost_val = round(qty * float(p.get("purchase_price", 0.0)), 2)
            retail_val = round(qty * float(p.get("selling_price", 0.0)), 2)
            total_cost += cost_val
            total_retail += retail_val
            rows.append(
                {
                    "sku": p["sku"],
                    "name": p["name"],
                    "category": p.get("category_name", ""),
                    "quantity": qty,
                    "purchase_price": float(p.get("purchase_price", 0.0)),
                    "selling_price": float(p.get("selling_price", 0.0)),
                    "cost_valuation": cost_val,
                    "retail_valuation": retail_val,
                    "potential_profit": round(retail_val - cost_val, 2),
                }
            )
        summary = {
            "total_cost_valuation": round(total_cost, 2),
            "total_retail_valuation": round(total_retail, 2),
            "total_potential_profit": round(total_retail - total_cost, 2),
        }
        return {"title": "Inventory Valuation Report", "columns": ["sku", "name", "category", "quantity", "purchase_price", "selling_price", "cost_valuation", "retail_valuation", "potential_profit"], "rows": rows, "summary": summary}

    if report_type == "date_wise":
        buckets = {}
        for t in transactions:
            day = t["created_at"].strftime("%Y-%m-%d")
            b = buckets.setdefault(day, {"date": day, "transactions": 0, "stock_in_units": 0, "stock_out_units": 0, "net_change": 0, "movement_value": 0.0})
            delta = int(t.get("quantity_change", 0))
            b["transactions"] += 1
            if delta > 0:
                b["stock_in_units"] += delta
            elif delta < 0:
                b["stock_out_units"] += abs(delta)
            b["net_change"] += delta
            b["movement_value"] = round(b["movement_value"] + float(t.get("total_value", 0.0)), 2)
        rows = sorted(buckets.values(), key=lambda r: r["date"], reverse=True)
        summary = {
            "days_active": len(rows),
            "total_stock_in": sum(r["stock_in_units"] for r in rows),
            "total_stock_out": sum(r["stock_out_units"] for r in rows),
        }
        return {"title": "Date-Wise Stock Movement Report", "columns": ["date", "transactions", "stock_in_units", "stock_out_units", "net_change", "movement_value"], "rows": rows, "summary": summary}

    # category_wise
    cat_buckets = {}
    for p in products:
        cname = p.get("category_name") or "Uncategorized"
        b = cat_buckets.setdefault(cname, {"category": cname, "product_count": 0, "total_units": 0, "low_stock_items": 0, "cost_value": 0.0, "retail_value": 0.0})
        qty = int(p.get("quantity", 0))
        b["product_count"] += 1
        b["total_units"] += qty
        if qty <= int(p.get("min_stock_level", 0)):
            b["low_stock_items"] += 1
        b["cost_value"] = round(b["cost_value"] + qty * float(p.get("purchase_price", 0.0)), 2)
        b["retail_value"] = round(b["retail_value"] + qty * float(p.get("selling_price", 0.0)), 2)
    rows = sorted(cat_buckets.values(), key=lambda r: r["cost_value"], reverse=True)
    summary = {
        "categories_count": len(rows),
        "total_units": sum(r["total_units"] for r in rows),
        "total_cost_value": round(sum(r["cost_value"] for r in rows), 2),
    }
    return {"title": "Category-Wise Inventory Report", "columns": ["category", "product_count", "total_units", "low_stock_items", "cost_value", "retail_value"], "rows": rows, "summary": summary}


@report_bp.route("", methods=["GET"])
@require_auth
def generate_report():
    """Return structured JSON report data for UI charts, tables, and PDF export."""
    report_type = request.args.get("type", "inventory").strip()
    category_id = request.args.get("category_id", "").strip()
    start_dt, end_dt = _parse_date_range()

    report = _build_report(get_db(), g.business_id, report_type, start_dt, end_dt, category_id)
    report["type"] = report_type
    report["start_date"] = start_dt.strftime("%Y-%m-%d")
    report["end_date"] = end_dt.strftime("%Y-%m-%d")
    return jsonify(report)


@report_bp.route("/export/csv", methods=["GET"])
@require_auth
def export_report_csv():
    """Stream the requested report as a downloadable UTF-8 CSV file."""
    report_type = request.args.get("type", "inventory").strip()
    category_id = request.args.get("category_id", "").strip()
    start_dt, end_dt = _parse_date_range()

    report = _build_report(get_db(), g.business_id, report_type, start_dt, end_dt, category_id)
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=report["columns"])
    writer.writeheader()
    for row in report["rows"]:
        writer.writerow(row)

    filename = f"stockmaster_{report_type}_report_{utc_now().strftime('%Y%m%d')}.csv"
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
