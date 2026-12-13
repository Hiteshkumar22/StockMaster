"""Authentication, bcrypt password hashing, JWT tokens, and RBAC decorators."""

from datetime import timedelta
from functools import wraps
import bcrypt
import jwt
from flask import request, g

from backend.config import Config
from backend.database import get_db
from backend.utils.serializers import utc_now
from backend.utils.validators import ApiError, parse_object_id


def hash_password(plain_password):
    """Hash a plaintext password using bcrypt with an auto-generated salt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password, password_hash):
    """Verify a plaintext password against a stored bcrypt hash."""
    if not plain_password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except ValueError:
        return False


def _require_jwt_secret():
    """Ensure production serverless deployments never sign/verify with an ephemeral secret."""
    if Config.IS_PRODUCTION and not Config.JWT_SECRET_CONFIGURED:
        raise ApiError(
            "Server JWT_SECRET environment variable is not configured.",
            503,
            "JWT_NOT_CONFIGURED",
        )
    return Config.JWT_SECRET


def create_access_token(user_doc):
    """Issue a signed JWT containing user ID, business ID, and role."""
    secret = _require_jwt_secret()
    now = utc_now()
    payload = {
        "sub": str(user_doc["_id"]),
        "business_id": str(user_doc["business_id"]),
        "role": user_doc["role"],
        "email": user_doc["email"],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=Config.JWT_EXPIRES_HOURS)).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=Config.JWT_ALGORITHM)


def decode_access_token(token):
    """Decode and validate a JWT access token."""
    secret = _require_jwt_secret()
    try:
        return jwt.decode(
            token,
            secret,
            algorithms=[Config.JWT_ALGORITHM],
        )
    except jwt.ExpiredSignatureError:
        raise ApiError("Session expired. Please log in again.", 401, "TOKEN_EXPIRED")
    except jwt.InvalidTokenError:
        raise ApiError("Invalid authentication token.", 401, "INVALID_TOKEN")


def _extract_bearer_token():
    """Extract JWT token from the Authorization header."""
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise ApiError("Authentication required.", 401, "UNAUTHORIZED")
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        raise ApiError("Authentication token missing.", 401, "UNAUTHORIZED")
    return token


def require_auth(fn):
    """Protect an endpoint by verifying JWT and loading the active user."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = _extract_bearer_token()
        payload = decode_access_token(token)

        user_id = parse_object_id(payload.get("sub"), "user ID")
        business_id = parse_object_id(payload.get("business_id"), "business ID")

        db = get_db()
        user = db.users.find_one({"_id": user_id, "business_id": business_id})
        if not user or not user.get("is_active", True):
            raise ApiError("User account not found or deactivated.", 401, "UNAUTHORIZED")

        business = db.businesses.find_one({"_id": business_id})
        if not business:
            raise ApiError("Associated business workspace not found.", 401, "UNAUTHORIZED")

        g.current_user = user
        g.business = business
        g.business_id = business_id
        g.business_type = business.get("business_type", "shop")
        return fn(*args, **kwargs)

    return wrapper


def require_business_type(*allowed_types):
    """Ensure endpoint is accessed only by authorized business type ('shop' or 'supplier')."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            btype = getattr(g, "business_type", "shop")
            if btype not in allowed_types:
                raise ApiError(
                    f"This action is only available for {', '.join(allowed_types)} accounts.",
                    403,
                    "WRONG_ACCOUNT_TYPE",
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def require_roles(*allowed_roles):
    """Enforce backend role-based access control on a protected route."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = getattr(g, "current_user", None)
            if not user:
                raise ApiError("Authentication required.", 401, "UNAUTHORIZED")
            if user.get("role") not in allowed_roles:
                raise ApiError(
                    f"Access denied. Required role: {', '.join(allowed_roles)}.",
                    403,
                    "FORBIDDEN",
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator
