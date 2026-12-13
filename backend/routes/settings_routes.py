"""Business profile, notification, theme, and inventory settings routes."""

from flask import Blueprint, g, jsonify, request

from backend.auth import require_auth, require_roles
from backend.database import get_db
from backend.services.audit_service import log_audit
from backend.services.inventory_service import bump_sync_version
from backend.utils.serializers import serialize_doc, utc_now
from backend.utils.validators import (
    reject_nosql_operators,
    sanitize_string,
    validate_email,
    validate_enum,
    validate_number,
    validate_phone,
)

settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")

CURRENCY_SYMBOLS = {
    "INR": "₹",
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
}


@settings_bp.route("", methods=["GET"])
@require_auth
def get_settings():
    """Return current business profile and application settings."""
    db = get_db()
    settings = db.settings.find_one({"business_id": g.business_id}) or {
        "business_id": g.business_id,
        "low_stock_default": 10,
        "auto_generate_alerts": True,
        "allow_negative_stock": False,
        "barcode_prefix": "8901001",
        "theme": "light",
        "notifications": {
            "low_stock_alerts": True,
            "out_of_stock_alerts": True,
            "pending_po_alerts": True,
            "daily_digest": False,
        },
    }
    return jsonify(
        {
            "business": serialize_doc(g.business),
            "settings": serialize_doc(settings),
        }
    )


@settings_bp.route("/business", methods=["PUT", "PATCH"])
@require_auth
@require_roles("Admin")
def update_business_profile():
    """Update business profile details (Admin only)."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    updates = {"updated_at": utc_now()}

    if "name" in data:
        updates["name"] = sanitize_string(data["name"], "Business name", min_len=2, max_len=120, required=True)
    if "industry" in data:
        updates["industry"] = sanitize_string(data["industry"], "Industry", max_len=80)
    if "email" in data and data["email"]:
        updates["email"] = validate_email(data["email"], "Business email")
    if "phone" in data:
        updates["phone"] = validate_phone(data["phone"], "Business phone")
    if "address" in data:
        updates["address"] = sanitize_string(data["address"], "Address", max_len=300)
    if "currency" in data:
        currency = validate_enum(data["currency"], tuple(CURRENCY_SYMBOLS.keys()), "Currency")
        updates["currency"] = currency
        updates["currency_symbol"] = CURRENCY_SYMBOLS[currency]

    db.businesses.update_one({"_id": g.business_id}, {"$set": updates})
    updated_biz = db.businesses.find_one({"_id": g.business_id})
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "settings.business_updated",
        "business",
        g.business_id,
        f"Updated business profile for {updated_biz['name']}",
    )
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Business profile updated.", "business": serialize_doc(updated_biz)})


@settings_bp.route("/payment", methods=["PUT", "PATCH"])
@require_auth
@require_roles("Admin")
def update_payment_settings():
    """Update direct merchant UPI & tax settings (Business Owner / Admin only, audited)."""
    if g.business.get("is_demo"):
        raise ApiError(
            "Demo workspaces keep simulated payment settings locked to protect against real UPI links.",
            403,
            "DEMO_PROTECTED",
        )
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    upi_id = sanitize_string(data.get("upi_id", ""), "UPI ID", max_len=100)
    if upi_id and "@" not in upi_id:
        raise ApiError("UPI ID must contain '@' (for example: myshop@okicici).", 400, "VALIDATION_ERROR")
    account_holder = sanitize_string(
        data.get("account_holder_name") or g.business["name"], "Account holder name", max_len=120
    )
    tax_rate = validate_number(data.get("tax_rate", 0), "Tax rate (%)", min_val=0, allow_zero=True)
    if tax_rate > 50:
        raise ApiError("Tax rate cannot exceed 50%.", 400, "VALIDATION_ERROR")

    db = get_db()
    db.businesses.update_one(
        {"_id": g.business_id},
        {
            "$set": {
                "upi_id": upi_id,
                "account_holder_name": account_holder,
                "tax_rate": tax_rate,
                "updated_at": utc_now(),
            }
        },
    )
    updated = db.businesses.find_one({"_id": g.business_id})
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "settings.payment_updated",
        "business",
        g.business_id,
        f"Updated merchant payment settings (UPI: {upi_id or 'cleared'}, Tax: {tax_rate}%)",
    )
    bump_sync_version(db, g.business_id)
    return jsonify({"message": "Payment settings saved.", "business": serialize_doc(updated)})


@settings_bp.route("/preferences", methods=["PUT", "PATCH"])
@require_auth
def update_preferences():
    """Update theme, notification preferences, and (Admin/Manager) inventory settings."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    now = utc_now()

    updates = {"updated_at": now}
    if "theme" in data:
        updates["theme"] = validate_enum(data["theme"], ("light", "dark"), "Theme")

    if "notifications" in data and isinstance(data["notifications"], dict):
        notif = data["notifications"]
        updates["notifications"] = {
            "low_stock_alerts": bool(notif.get("low_stock_alerts", True)),
            "out_of_stock_alerts": bool(notif.get("out_of_stock_alerts", True)),
            "pending_po_alerts": bool(notif.get("pending_po_alerts", True)),
            "daily_digest": bool(notif.get("daily_digest", False)),
        }

    # Inventory configuration requires Admin or Manager
    if any(k in data for k in ("low_stock_default", "auto_generate_alerts", "barcode_prefix")):
        if g.current_user["role"] in ("Admin", "Manager"):
            if "low_stock_default" in data:
                updates["low_stock_default"] = validate_number(
                    data["low_stock_default"], "Default low-stock threshold", min_val=0, allow_zero=True, as_int=True
                )
            if "auto_generate_alerts" in data:
                updates["auto_generate_alerts"] = bool(data["auto_generate_alerts"])
            if "barcode_prefix" in data:
                prefix = "".join(ch for ch in str(data["barcode_prefix"]) if ch.isdigit())[:7]
                if len(prefix) >= 3:
                    updates["barcode_prefix"] = prefix

    # Negative stock is strictly disallowed for inventory integrity
    updates["allow_negative_stock"] = False

    db.settings.update_one(
        {"business_id": g.business_id},
        {"$set": updates, "$setOnInsert": {"business_id": g.business_id}},
        upsert=True,
    )
    saved = db.settings.find_one({"business_id": g.business_id})
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "settings.preferences_updated",
        "settings",
        g.business_id,
        "Updated workspace preferences",
    )
    return jsonify({"message": "Preferences saved.", "settings": serialize_doc(saved)})
