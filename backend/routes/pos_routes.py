"""POS Billing Counter, Direct Merchant Cash/UPI/Card Payments & Printable Bills."""

from urllib.parse import quote
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo.errors import DuplicateKeyError

from backend.auth import require_auth, require_business_type
from backend.database import get_db, run_in_transaction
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

pos_bp = Blueprint("pos", __name__, url_prefix="/api/pos")


def _next_bill_number(db, business_id):
    year = utc_now().year
    count = db.sales.count_documents({"business_id": business_id}) + 1
    return f"BILL-{year}-{1000 + count}"


@pos_bp.route("/upi-qr-payload", methods=["POST"])
@require_auth
@require_business_type("shop")
def build_pos_upi_payload():
    """
    Build a properly URI-encoded UPI payment URI for the shopkeeper's configured UPI ID.
    Demo accounts NEVER expose real payable UPI URIs.
    """
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    amount = validate_number(data.get("amount"), "Bill amount", min_val=0, allow_zero=False)
    bill_ref = sanitize_string(data.get("reference", "POS-BILL"), "Reference", max_len=60)

    if g.business.get("is_demo"):
        return jsonify(
            {
                "is_simulated_demo": True,
                "shop_name": g.business["name"],
                "upi_id": "demo-shop@simulated.upi",
                "amount": amount,
                "upi_uri": f"DEMO-SIMULATED-UPI://pay?shop={quote(g.business['name'])}&amount={amount:.2f}&note=NOT-PAYABLE",
                "notice": "Demo mode uses a simulated non-payable QR code.",
            }
        )

    upi_id = (g.business.get("upi_id") or "").strip()
    if not upi_id:
        raise ApiError(
            "Shop UPI ID is not configured yet. Please set your UPI ID in Payment Settings first.",
            400,
            "UPI_NOT_CONFIGURED",
        )

    payee_name = quote(g.business.get("account_holder_name") or g.business["name"])
    note = quote(f"Bill {bill_ref}")
    uri = f"upi://pay?pa={quote(upi_id)}&pn={payee_name}&am={amount:.2f}&cu=INR&tn={note}"

    return jsonify(
        {
            "is_simulated_demo": False,
            "shop_name": g.business["name"],
            "upi_id": upi_id,
            "amount": amount,
            "upi_uri": uri,
            "notice": "Verify payment in your UPI/bank app before clicking Payment Received.",
        }
    )


@pos_bp.route("/sales", methods=["POST"])
@require_auth
@require_business_type("shop")
def complete_pos_sale():
    """
    Complete a customer POS sale:
    - Deducts shop inventory atomically (never negative)
    - Prevents duplicate submissions via idempotency_key
    - Freezes historical selling price & cost price (COGS) on the bill
    - Requires manual confirmation for UPI & Card payments
    """
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    raw_items = data.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise ApiError("Add at least one product to the customer cart.", 400, "VALIDATION_ERROR")

    payment_method = validate_enum(
        data.get("payment_method", "cash"), ("cash", "upi", "card"), "Payment method"
    )
    discount = validate_number(data.get("discount", 0), "Discount", min_val=0, allow_zero=True)
    tax_rate = validate_number(
        data.get("tax_rate", g.business.get("tax_rate", 0.0)),
        "Tax rate (%)",
        min_val=0,
        allow_zero=True,
    )
    payment_confirmed = bool(data.get("payment_confirmed", False))
    customer_name = sanitize_string(data.get("customer_name", ""), "Customer name", max_len=100)
    customer_phone = sanitize_string(data.get("customer_phone", ""), "Customer phone", max_len=25)
    payment_reference = sanitize_string(data.get("payment_reference", ""), "Payment reference", max_len=100)
    idem_key = sanitize_string(data.get("idempotency_key", ""), "Idempotency key", max_len=120)

    if payment_method in ("upi", "card") and not payment_confirmed:
        raise ApiError(
            "Please verify the payment in your UPI app or card terminal and confirm Payment Received first.",
            400,
            "PAYMENT_NOT_CONFIRMED",
        )

    db = get_db()
    biz_id = g.business_id

    if idem_key:
        existing_sale = db.sales.find_one({"business_id": biz_id, "idempotency_key": idem_key})
        if existing_sale:
            raise ApiError(
                "Duplicate sale blocked: this bill has already been completed.",
                409,
                "DUPLICATE_SALE",
                {"bill": serialize_doc(existing_sale)},
            )

    def _execute_sale(session):
        now = utc_now()
        sale_id = ObjectId()
        bill_number = _next_bill_number(db, biz_id)

        bill_items = []
        subtotal = 0.0
        total_cogs = 0.0

        for idx, entry in enumerate(raw_items):
            if not isinstance(entry, dict):
                raise ApiError("Invalid cart item.", 400, "VALIDATION_ERROR")
            prod_oid = parse_object_id(entry.get("product_id"), "product ID")
            qty = validate_number(entry.get("quantity"), "Quantity", min_val=0, allow_zero=False, as_int=True)

            product = db.products.find_one(
                {"_id": prod_oid, "business_id": biz_id, "status": "active"},
                session=session,
            )
            if not product:
                raise ApiError("One or more products were not found or are archived.", 404, "PRODUCT_NOT_FOUND")

            unit_sell = float(product.get("selling_price", 0.0))
            unit_cost = float(product.get("purchase_price", 0.0))
            line_total = round(qty * unit_sell, 2)
            line_cogs = round(qty * unit_cost, 2)
            subtotal = round(subtotal + line_total, 2)
            total_cogs = round(total_cogs + line_cogs, 2)

            # Atomic stock-out inside transaction (prevents overselling)
            tx_idem = f"pos-{idem_key}-{idx}" if idem_key else f"pos-{str(sale_id)}-{idx}"
            record_stock_movement(
                db=db,
                business_id=biz_id,
                user=g.current_user,
                product_id=prod_oid,
                movement_type="stock_out",
                quantity=qty,
                reason=f"POS Sale {bill_number}",
                reference=bill_number,
                unit_cost=unit_cost,
                idempotency_key=tx_idem,
                external_session=session,
            )

            bill_items.append(
                {
                    "product_id": prod_oid,
                    "name": product["name"],
                    "sku": product["sku"],
                    "barcode": product.get("barcode", ""),
                    "size_label": product.get("size_label", ""),
                    "quantity": qty,
                    "selling_price": unit_sell,
                    "cost_price_at_sale": unit_cost,
                    "line_total": line_total,
                    "line_cogs": line_cogs,
                    "line_profit": round(line_total - line_cogs, 2),
                }
            )

        if discount > subtotal:
            raise ApiError("Discount cannot exceed bill subtotal.", 400, "VALIDATION_ERROR")

        taxable = round(subtotal - discount, 2)
        tax_amount = round(taxable * (tax_rate / 100.0), 2) if tax_rate > 0 else 0.0
        total_amount = round(taxable + tax_amount, 2)
        gross_profit = round(taxable - total_cogs, 2)

        if payment_method == "cash":
            cash_received = validate_number(
                data.get("cash_received", total_amount),
                "Cash received",
                min_val=0,
                allow_zero=True,
            )
            if cash_received < total_amount:
                raise ApiError(
                    f"Cash received ({cash_received:.2f}) is less than total bill ({total_amount:.2f}).",
                    400,
                    "INSUFFICIENT_CASH",
                )
            change_returned = round(cash_received - total_amount, 2)
            payment_status = "paid_cash"
        elif payment_method == "upi":
            cash_received = total_amount
            change_returned = 0.0
            payment_status = "paid_upi_confirmed"
        else:
            cash_received = total_amount
            change_returned = 0.0
            payment_status = "paid_card_confirmed"

        sale_doc = {
            "_id": sale_id,
            "business_id": biz_id,
            "bill_number": bill_number,
            "shop_name": g.business["name"],
            "shop_address": g.business.get("address", ""),
            "shop_phone": g.business.get("phone", ""),
            "cashier_id": g.current_user["_id"],
            "cashier_name": g.current_user["name"],
            "customer_name": customer_name,
            "customer_phone": customer_phone,
            "items": bill_items,
            "subtotal": subtotal,
            "discount": discount,
            "tax_rate": tax_rate,
            "tax_amount": tax_amount,
            "total_amount": total_amount,
            "total_cogs": total_cogs,
            "gross_profit": gross_profit,
            "payment_method": payment_method,
            "payment_status": payment_status,
            "cash_received": cash_received,
            "change_returned": change_returned,
            "payment_reference": payment_reference,
            "is_simulated_demo": bool(g.business.get("is_demo", False)),
            "created_at": now,
        }
        if idem_key:
            sale_doc["idempotency_key"] = idem_key

        try:
            db.sales.insert_one(sale_doc, session=session)
        except DuplicateKeyError:
            raise ApiError("Duplicate sale blocked.", 409, "DUPLICATE_SALE")

        db.payment_records.insert_one(
            {
                "_id": ObjectId(),
                "business_id": biz_id,
                "counterparty_business_id": None,
                "related_type": "sale",
                "related_id": sale_id,
                "reference_number": bill_number,
                "direction": "incoming_pos",
                "method": payment_method,
                "amount": total_amount,
                "status": "confirmed",
                "upi_id": g.business.get("upi_id", "") if payment_method == "upi" else "",
                "is_simulated_demo": bool(g.business.get("is_demo", False)),
                "note": f"Customer bill {bill_number} ({payment_method.upper()})",
                "recorded_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "verified_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
                "created_at": now,
                "verified_at": now,
            },
            session=session,
        )

        log_audit(
            db,
            biz_id,
            g.current_user,
            "pos.sale_completed",
            "sale",
            sale_id,
            f"Completed bill {bill_number} for ₹{total_amount:.2f} via {payment_method.upper()} (Profit: ₹{gross_profit:.2f})",
            session=session,
        )
        bump_sync_version(db, biz_id, session=session)
        return sale_doc

    sale_doc = run_in_transaction(_execute_sale)
    return jsonify({"message": f"Bill {sale_doc['bill_number']} completed.", "sale": serialize_doc(sale_doc)}), 201


@pos_bp.route("/sales", methods=["GET"])
@require_auth
@require_business_type("shop")
def list_pos_sales():
    """List completed POS bills with search and payment method filter (safe for reprinting)."""
    db = get_db()
    biz_id = g.business_id
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=100)
    method = request.args.get("payment_method", "all").strip()

    try:
        page = max(1, int(request.args.get("page", 1)))
        limit = min(100, max(1, int(request.args.get("limit", 15))))
    except ValueError:
        raise ApiError("Invalid pagination parameters.", 400, "VALIDATION_ERROR")

    query = {"business_id": biz_id}
    if method in ("cash", "upi", "card"):
        query["payment_method"] = method
    if search:
        pat = escape_regex(search)
        query["$or"] = [
            {"bill_number": {"$regex": pat, "$options": "i"}},
            {"customer_name": {"$regex": pat, "$options": "i"}},
            {"customer_phone": {"$regex": pat, "$options": "i"}},
            {"cashier_name": {"$regex": pat, "$options": "i"}},
        ]

    total = db.sales.count_documents(query)
    items = list(
        db.sales.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    return jsonify(
        {
            "sales": serialize_list(items),
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "pages": max(1, (total + limit - 1) // limit),
            },
        }
    )


@pos_bp.route("/sales/<sale_id>", methods=["GET"])
@require_auth
@require_business_type("shop")
def get_pos_sale(sale_id):
    """Fetch a single completed customer bill (read-only reprint never modifies stock)."""
    sale_oid = parse_object_id(sale_id, "bill ID")
    db = get_db()
    sale = db.sales.find_one({"_id": sale_oid, "business_id": g.business_id})
    if not sale:
        raise ApiError("Customer bill not found.", 404, "BILL_NOT_FOUND")
    return jsonify({"sale": serialize_doc(sale)})
