"""Activity and audit logs query routes."""

from flask import Blueprint, g, jsonify, request

from backend.auth import require_auth
from backend.database import get_db
from backend.utils.serializers import serialize_list
from backend.utils.validators import ApiError, escape_regex, sanitize_string

audit_bp = Blueprint("audit", __name__, url_prefix="/api/audit-logs")


@audit_bp.route("", methods=["GET"])
@require_auth
def list_audit_logs():
    """Return paginated activity & audit logs scoped to the current business."""
    db = get_db()
    biz_id = g.business_id

    entity_type = request.args.get("entity_type", "all").strip()
    search = sanitize_string(request.args.get("search", ""), "Search", max_len=120)

    try:
        page = max(1, int(request.args.get("page", 1)))
        limit = min(100, max(1, int(request.args.get("limit", 20))))
    except ValueError:
        raise ApiError("Invalid pagination parameters.", 400, "VALIDATION_ERROR")

    query = {"business_id": biz_id}
    if entity_type != "all":
        query["entity_type"] = entity_type
    if search:
        pattern = escape_regex(search)
        query["$or"] = [
            {"summary": {"$regex": pattern, "$options": "i"}},
            {"action": {"$regex": pattern, "$options": "i"}},
            {"user_name": {"$regex": pattern, "$options": "i"}},
            {"user_email": {"$regex": pattern, "$options": "i"}},
        ]

    total = db.audit_logs.count_documents(query)
    logs = list(
        db.audit_logs.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    return jsonify(
        {
            "logs": serialize_list(logs),
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "pages": max(1, (total + limit - 1) // limit),
            },
        }
    )
