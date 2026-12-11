"""Input validation, sanitization, and NoSQL injection protection helpers."""

import re
from bson import ObjectId
from bson.errors import InvalidId


class ApiError(Exception):
    """Structured application exception mapped cleanly to JSON HTTP responses."""

    def __init__(self, message, status_code=400, code="BAD_REQUEST", details=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.details = details or {}


EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
PHONE_REGEX = re.compile(r"^[0-9+\-\s()]{7,20}$")
SKU_REGEX = re.compile(r"^[A-Za-z0-9\-_]{2,40}$")
BARCODE_REGEX = re.compile(r"^[A-Za-z0-9\-_]{3,64}$")


def reject_nosql_operators(data, path="body"):
    """
    Recursively scan incoming JSON payloads and reject MongoDB operator keys
    (keys starting with '$') or dotted keys to prevent NoSQL injection.
    """
    if isinstance(data, dict):
        for key, value in data.items():
            if not isinstance(key, str):
                raise ApiError(f"Invalid key type at {path}.", 400, "VALIDATION_ERROR")
            if key.startswith("$") or "." in key or "\x00" in key:
                raise ApiError(
                    f"Disallowed key '{key}' detected in request payload.",
                    400,
                    "INVALID_INPUT_KEY",
                )
            reject_nosql_operators(value, f"{path}.{key}")
    elif isinstance(data, list):
        for idx, item in enumerate(data):
            reject_nosql_operators(item, f"{path}[{idx}]")
    return data


def sanitize_string(value, field_name="field", min_len=0, max_len=255, required=False):
    """Validate and trim a scalar string value safely."""
    if value is None:
        if required:
            raise ApiError(f"{field_name} is required.", 400, "VALIDATION_ERROR")
        return ""
    if not isinstance(value, str):
        raise ApiError(f"{field_name} must be a text string.", 400, "VALIDATION_ERROR")
    cleaned = value.replace("\x00", "").strip()
    if required and not cleaned:
        raise ApiError(f"{field_name} is required.", 400, "VALIDATION_ERROR")
    if cleaned and len(cleaned) < min_len:
        raise ApiError(
            f"{field_name} must be at least {min_len} characters.",
            400,
            "VALIDATION_ERROR",
        )
    if len(cleaned) > max_len:
        raise ApiError(
            f"{field_name} must be at most {max_len} characters.",
            400,
            "VALIDATION_ERROR",
        )
    return cleaned


def validate_email(email, field_name="Email"):
    """Validate and normalize an email address."""
    cleaned = sanitize_string(email, field_name=field_name, min_len=5, max_len=160, required=True).lower()
    if not EMAIL_REGEX.match(cleaned):
        raise ApiError(f"Please enter a valid {field_name.lower()}.", 400, "VALIDATION_ERROR")
    return cleaned


def validate_phone(phone, field_name="Contact number", required=False):
    """Validate a phone number when provided."""
    cleaned = sanitize_string(phone, field_name=field_name, max_len=25, required=required)
    if cleaned and not PHONE_REGEX.match(cleaned):
        raise ApiError(f"Please enter a valid {field_name.lower()}.", 400, "VALIDATION_ERROR")
    return cleaned


def validate_password_strength(password):
    """Enforce strong password rules (min 8 chars, upper, lower, digit)."""
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        raise ApiError("Password must be between 8 and 128 characters.", 400, "WEAK_PASSWORD")
    if not any(c.isupper() for c in password):
        raise ApiError("Password must contain at least one uppercase letter.", 400, "WEAK_PASSWORD")
    if not any(c.islower() for c in password):
        raise ApiError("Password must contain at least one lowercase letter.", 400, "WEAK_PASSWORD")
    if not any(c.isdigit() for c in password):
        raise ApiError("Password must contain at least one number.", 400, "WEAK_PASSWORD")
    return password


def validate_number(value, field_name="value", min_val=0.0, allow_zero=True, as_int=False):
    """Validate numeric inputs safely while rejecting booleans or NaN/Inf."""
    if isinstance(value, bool) or value is None or value == "":
        raise ApiError(f"{field_name} must be a valid number.", 400, "VALIDATION_ERROR")
    try:
        num = int(value) if as_int else float(value)
    except (TypeError, ValueError):
        raise ApiError(f"{field_name} must be a valid number.", 400, "VALIDATION_ERROR")

    if not as_int and (num != num or num in (float("inf"), float("-inf"))):
        raise ApiError(f"{field_name} must be a finite number.", 400, "VALIDATION_ERROR")

    if allow_zero:
        if num < min_val:
            raise ApiError(f"{field_name} cannot be less than {min_val}.", 400, "VALIDATION_ERROR")
    else:
        if num <= min_val:
            raise ApiError(f"{field_name} must be greater than {min_val}.", 400, "VALIDATION_ERROR")

    return num if as_int else round(num, 2)


def validate_enum(value, allowed, field_name="value"):
    """Validate that a value belongs to an allowed set of strings."""
    cleaned = sanitize_string(value, field_name=field_name, required=True)
    if cleaned not in allowed:
        raise ApiError(
            f"Invalid {field_name}. Allowed values: {', '.join(allowed)}.",
            400,
            "VALIDATION_ERROR",
        )
    return cleaned


def parse_object_id(value, field_name="ID"):
    """Parse a MongoDB ObjectId string safely."""
    if isinstance(value, ObjectId):
        return value
    if not isinstance(value, str) or not value.strip():
        raise ApiError(f"Invalid {field_name}.", 400, "INVALID_ID")
    try:
        return ObjectId(value.strip())
    except (InvalidId, TypeError):
        raise ApiError(f"Invalid {field_name} format.", 400, "INVALID_ID")


def escape_regex(text):
    """Escape regex metacharacters to prevent regex injection in MongoDB $regex."""
    return re.escape(text.strip())
