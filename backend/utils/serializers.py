"""BSON and datetime JSON serialization helpers."""

from datetime import datetime, timezone
from bson import ObjectId


def utc_now():
    """Return a timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def serialize_value(val):
    """Recursively convert MongoDB BSON types into JSON-safe Python primitives."""
    if isinstance(val, ObjectId):
        return str(val)
    if isinstance(val, datetime):
        dt = val if val.tzinfo else val.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(val, list):
        return [serialize_value(item) for item in val]
    if isinstance(val, dict):
        return {k: serialize_value(v) for k, v in val.items() if k != "password_hash"}
    return val


def serialize_doc(doc):
    """Convert a MongoDB document into a JSON-serializable dict with string 'id'."""
    if doc is None:
        return None
    serialized = {}
    for key, val in doc.items():
        if key == "password_hash":
            continue
        if key == "_id":
            serialized["id"] = str(val)
        else:
            serialized[key] = serialize_value(val)
    return serialized


def serialize_list(docs):
    """Serialize an iterable of MongoDB documents."""
    return [serialize_doc(doc) for doc in docs]
