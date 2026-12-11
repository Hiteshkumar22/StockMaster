"""Audit and activity logging service."""

from backend.utils.serializers import utc_now


def log_audit(
    db,
    business_id,
    user,
    action,
    entity_type,
    entity_id,
    summary,
    details=None,
    session=None,
):
    """Persist an immutable audit log entry for traceability and compliance."""
    doc = {
        "business_id": business_id,
        "user_id": user["_id"] if user else None,
        "user_name": user.get("name", "System") if user else "System",
        "user_email": user.get("email", "") if user else "",
        "user_role": user.get("role", "System") if user else "System",
        "action": action,
        "entity_type": entity_type,
        "entity_id": str(entity_id) if entity_id is not None else "",
        "summary": summary,
        "details": details or {},
        "created_at": utc_now(),
    }
    db.audit_logs.insert_one(doc, session=session)
    return doc
