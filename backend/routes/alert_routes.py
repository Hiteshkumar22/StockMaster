"""Smart inventory alert center routes."""

from flask import Blueprint, g, jsonify, request

from backend.auth import require_auth
from backend.database import get_db
from backend.services.alert_service import sync_all_alerts
from backend.utils.serializers import serialize_list, utc_now
from backend.utils.validators import ApiError, parse_object_id

alert_bp = Blueprint("alerts", __name__, url_prefix="/api/alerts")


@alert_bp.route("", methods=["GET"])
@require_auth
def list_alerts():
    """List smart alerts with optional type and resolved state filters."""
    db = get_db()
    biz_id = g.business_id
    alert_type = request.args.get("type", "all").strip()
    include_resolved = request.args.get("include_resolved", "false").lower() == "true"

    query = {"business_id": biz_id}
    if not include_resolved:
        query["is_resolved"] = False
    if alert_type != "all":
        query["type"] = alert_type

    alerts = list(db.notifications.find(query).sort("created_at", -1).limit(100))
    unread_count = db.notifications.count_documents(
        {"business_id": biz_id, "is_resolved": False, "is_read": False}
    )

    counts = {
        "out_of_stock": db.notifications.count_documents({"business_id": biz_id, "is_resolved": False, "type": "out_of_stock"}),
        "low_stock": db.notifications.count_documents({"business_id": biz_id, "is_resolved": False, "type": "low_stock"}),
        "restock_required": db.notifications.count_documents({"business_id": biz_id, "is_resolved": False, "type": "restock_required"}),
        "pending_po": db.notifications.count_documents({"business_id": biz_id, "is_resolved": False, "type": "pending_po"}),
    }

    return jsonify(
        {
            "alerts": serialize_list(alerts),
            "unread_count": unread_count,
            "counts": counts,
        }
    )


@alert_bp.route("/<alert_id>/read", methods=["PATCH", "POST"])
@require_auth
def mark_alert_read(alert_id):
    """Mark a single alert notification as read."""
    alert_oid = parse_object_id(alert_id, "alert ID")
    db = get_db()
    res = db.notifications.update_one(
        {"_id": alert_oid, "business_id": g.business_id},
        {"$set": {"is_read": True, "updated_at": utc_now()}},
    )
    if res.matched_count == 0:
        raise ApiError("Alert not found.", 404, "ALERT_NOT_FOUND")
    return jsonify({"message": "Alert marked as read."})


@alert_bp.route("/read-all", methods=["POST", "PATCH"])
@require_auth
def mark_all_read():
    """Mark all active alerts for this business as read."""
    db = get_db()
    db.notifications.update_many(
        {"business_id": g.business_id, "is_read": False},
        {"$set": {"is_read": True, "updated_at": utc_now()}},
    )
    return jsonify({"message": "All alerts marked as read."})


@alert_bp.route("/refresh", methods=["POST"])
@require_auth
def refresh_alerts():
    """Re-evaluate all products and pending purchase orders to refresh alerts."""
    db = get_db()
    sync_all_alerts(db, g.business_id)
    return jsonify({"message": "Smart inventory alerts refreshed."})
