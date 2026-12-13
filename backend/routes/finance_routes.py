"""Sales, Expenses, Gross/Net Profit analytics, and Payment ledger routes."""

from datetime import timedelta
from bson import ObjectId
from flask import Blueprint, g, jsonify, request

from backend.auth import require_auth, require_business_type, require_roles
from backend.database import get_db
from backend.services.audit_service import log_audit
from backend.services.inventory_service import bump_sync_version
from backend.utils.serializers import serialize_doc, serialize_list, utc_now
from backend.utils.validators import (
    ApiError,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
    validate_enum,
    validate_number,
)

finance_bp = Blueprint("finance", __name__, url_prefix="/api/finance")

EXPENSE_CATEGORIES = (
    "Electricity",
    "Shop Rent",
    "Transportation",
    "Employee Salary",
    "Maintenance",
    "Other",
)


@finance_bp.route("/summary", methods=["GET"])
@require_auth
@require_business_type("shop")
@require_roles("Admin", "Manager")
def get_finance_summary():
    """
    Calculate real Sales Revenue, Cost of Goods Sold (COGS), Gross Profit,
    Expenses, Estimated Net Profit, Best/Low sellers, and Pending Supplier Payments.
    """
    db = get_db()
    biz_id = g.business_id
    now = utc_now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=6)
    month_start = today_start - timedelta(days=29)

    sales = list(db.sales.find({"business_id": biz_id}))
    expenses = list(db.expenses.find({"business_id": biz_id}))
    products = list(db.products.find({"business_id": biz_id, "status": "active"}))
    pending_pos = list(
        db.purchase_orders.find(
            {
                "business_id": biz_id,
                "status": {"$nin": ["rejected", "cancelled"]},
                "payment_status": {"$ne": "paid"},
            }
        )
    )

    today_sales = 0.0
    today_profit = 0.0
    weekly_sales = 0.0
    monthly_sales = 0.0
    total_revenue = 0.0
    total_cogs = 0.0
    gross_profit = 0.0

    payment_breakdown = {"cash": 0.0, "upi": 0.0, "card": 0.0}
    product_sales_map = {}

    for s in sales:
        amt = float(s.get("total_amount", 0.0))
        cogs = float(s.get("total_cogs", 0.0))
        gp = float(s.get("gross_profit", amt - cogs))
        dt = s.get("created_at")

        total_revenue += amt
        total_cogs += cogs
        gross_profit += gp

        pm = s.get("payment_method", "cash")
        if pm in payment_breakdown:
            payment_breakdown[pm] = round(payment_breakdown[pm] + amt, 2)

        if dt:
            dt_cmp = dt if dt.tzinfo else dt.replace(tzinfo=today_start.tzinfo)
            if dt_cmp >= today_start:
                today_sales += amt
                today_profit += gp
            if dt_cmp >= week_start:
                weekly_sales += amt
            if dt_cmp >= month_start:
                monthly_sales += amt

        for it in s.get("items", []):
            pid = str(it.get("product_id"))
            entry = product_sales_map.setdefault(
                pid,
                {
                    "product_id": pid,
                    "name": it.get("name", ""),
                    "sku": it.get("sku", ""),
                    "units_sold": 0,
                    "revenue": 0.0,
                    "profit": 0.0,
                },
            )
            entry["units_sold"] += int(it.get("quantity", 0))
            entry["revenue"] = round(entry["revenue"] + float(it.get("line_total", 0.0)), 2)
            entry["profit"] = round(entry["profit"] + float(it.get("line_profit", 0.0)), 2)

    total_expenses = sum(float(e.get("amount", 0.0)) for e in expenses)
    net_profit = round(gross_profit - total_expenses, 2)
    pending_supplier_payables = sum(float(po.get("total_amount", 0.0)) for po in pending_pos)

    # Include zero-sales active products so low-selling items are accurate
    for p in products:
        pid = str(p["_id"])
        if pid not in product_sales_map:
            product_sales_map[pid] = {
                "product_id": pid,
                "name": p["name"],
                "sku": p["sku"],
                "units_sold": 0,
                "revenue": 0.0,
                "profit": 0.0,
            }

    all_product_perf = list(product_sales_map.values())
    best_selling = sorted(all_product_perf, key=lambda x: x["units_sold"], reverse=True)[:6]
    low_selling = sorted(all_product_perf, key=lambda x: x["units_sold"])[:6]

    return jsonify(
        {
            "metrics": {
                "today_sales": round(today_sales, 2),
                "today_gross_profit": round(today_profit, 2),
                "weekly_sales": round(weekly_sales, 2),
                "monthly_sales": round(monthly_sales, 2),
                "total_revenue": round(total_revenue, 2),
                "total_cogs": round(total_cogs, 2),
                "gross_profit": round(gross_profit, 2),
                "total_expenses": round(total_expenses, 2),
                "estimated_net_profit": net_profit,
                "pending_supplier_payments": round(pending_supplier_payables, 2),
                "total_bills": len(sales),
            },
            "payment_breakdown": [
                {"label": "Cash", "value": payment_breakdown["cash"]},
                {"label": "UPI", "value": payment_breakdown["upi"]},
                {"label": "Card", "value": payment_breakdown["card"]},
            ],
            "best_selling": best_selling,
            "low_selling": low_selling,
        }
    )


@finance_bp.route("/expenses", methods=["GET"])
@require_auth
@require_business_type("shop")
@require_roles("Admin", "Manager")
def list_expenses():
    """List recorded business expenses."""
    db = get_db()
    expenses = list(db.expenses.find({"business_id": g.business_id}).sort("expense_date", -1))
    return jsonify({"expenses": serialize_list(expenses)})


@finance_bp.route("/expenses", methods=["POST"])
@require_auth
@require_business_type("shop")
@require_roles("Admin", "Manager")
def create_expense():
    """Record a business operating expense (Electricity, Rent, Salary, Transport, etc.)."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    title = sanitize_string(data.get("title"), "Expense title", min_len=2, max_len=140, required=True)
    category = validate_enum(data.get("category", "Other"), EXPENSE_CATEGORIES, "Expense category")
    amount = validate_number(data.get("amount"), "Expense amount", min_val=0, allow_zero=False)
    expense_date = sanitize_string(data.get("expense_date", utc_now().strftime("%Y-%m-%d")), "Date", max_len=20)
    notes = sanitize_string(data.get("notes", ""), "Notes", max_len=300)

    db = get_db()
    now = utc_now()
    doc = {
        "_id": ObjectId(),
        "business_id": g.business_id,
        "title": title,
        "category": category,
        "amount": amount,
        "expense_date": expense_date,
        "notes": notes,
        "recorded_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
        "created_at": now,
    }
    db.expenses.insert_one(doc)
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "expense.recorded",
        "expense",
        doc["_id"],
        f"Recorded {category} expense '{title}' (₹{amount:.2f})",
    )
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Expense recorded.", "expense": serialize_doc(doc)}), 201


@finance_bp.route("/expenses/<expense_id>", methods=["DELETE"])
@require_auth
@require_business_type("shop")
@require_roles("Admin")
def delete_expense(expense_id):
    """Remove an expense entry (Admin only)."""
    exp_oid = parse_object_id(expense_id, "expense ID")
    db = get_db()
    res = db.expenses.delete_one({"_id": exp_oid, "business_id": g.business_id})
    if res.deleted_count == 0:
        raise ApiError("Expense not found.", 404, "EXPENSE_NOT_FOUND")
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Expense deleted."})


@finance_bp.route("/payments", methods=["GET"])
@require_auth
@require_roles("Admin", "Manager")
def list_payments():
    """List payment records involving the current shopkeeper or supplier business."""
    db = get_db()
    biz_id = g.business_id
    records = list(
        db.payment_records.find(
            {"$or": [{"business_id": biz_id}, {"counterparty_business_id": biz_id}]}
        )
        .sort("created_at", -1)
        .limit(100)
    )
    return jsonify({"payments": serialize_list(records)})
