"""Authentication, user profile, role management, and demo access routes."""

import re
import secrets
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo.errors import DuplicateKeyError

from backend.auth import (
    create_access_token,
    hash_password,
    require_auth,
    require_roles,
    verify_password,
)
from backend.config import Config
from backend.database import get_db
from backend.seed import (
    DEMO_ADMIN_EMAIL,
    DEMO_SUPPLIER_EMAIL,
    DEMO_VIEWER_EMAIL,
    ensure_demo_workspace,
)
from backend.services.audit_service import log_audit
from backend.utils.serializers import serialize_doc, serialize_list, utc_now
from backend.utils.validators import (
    ApiError,
    parse_object_id,
    reject_nosql_operators,
    sanitize_string,
    validate_email,
    validate_enum,
    validate_password_strength,
    validate_phone,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _slugify(name):
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "workspace"
    return f"{base}-{str(ObjectId())[-6:]}"


@auth_bp.route("/register", methods=["POST"])
def register():
    """Register a new business workspace and its initial Admin user."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    name = sanitize_string(data.get("name"), "Full name", min_len=2, max_len=100, required=True)
    email = validate_email(data.get("email"), "Email")
    password = validate_password_strength(data.get("password"))
    business_name = sanitize_string(
        data.get("business_name"), "Business name", min_len=2, max_len=120, required=True
    )
    phone = validate_phone(data.get("phone", ""), "Phone number")
    industry = sanitize_string(data.get("industry", "Retail & Wholesale"), "Industry", max_len=80)
    account_type = validate_enum(
        data.get("account_type", "shopkeeper"), ("shopkeeper", "supplier"), "Account type"
    )
    address = sanitize_string(data.get("address", ""), "Address", max_len=300)
    upi_id = sanitize_string(data.get("upi_id", ""), "UPI ID", max_len=100)

    business_type = "supplier" if account_type == "supplier" else "shop"
    account_label = "Supplier" if account_type == "supplier" else "Shopkeeper"

    db = get_db()
    if db.users.find_one({"email": email}):
        raise ApiError("An account with this email already exists.", 409, "EMAIL_EXISTS")

    now = utc_now()
    biz_id = ObjectId()
    user_id = ObjectId()

    business_doc = {
        "_id": biz_id,
        "name": business_name,
        "slug": _slugify(business_name),
        "business_type": business_type,
        "industry": industry or ("Wholesale Distribution" if business_type == "supplier" else "Retail & Karyana Store"),
        "currency": "INR",
        "currency_symbol": "₹",
        "email": email,
        "phone": phone,
        "address": address,
        "upi_id": upi_id,
        "account_holder_name": business_name,
        "tax_rate": 0.0,
        "onboarding_completed": False,
        "onboarding_steps": {},
        "is_demo": False,
        "sync_version": 1,
        "last_synced_at": now,
        "created_at": now,
        "updated_at": now,
    }

    user_doc = {
        "_id": user_id,
        "business_id": biz_id,
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": "Admin",
        "account_label": account_label,
        "phone": phone,
        "is_active": True,
        "is_demo_account": False,
        "created_at": now,
        "updated_at": now,
    }

    settings_doc = {
        "business_id": biz_id,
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
        "updated_at": now,
    }

    try:
        db.businesses.insert_one(business_doc)
        db.users.insert_one(user_doc)
        db.settings.insert_one(settings_doc)
    except DuplicateKeyError:
        db.businesses.delete_one({"_id": biz_id})
        db.users.delete_one({"_id": user_id})
        raise ApiError("An account with this email already exists.", 409, "EMAIL_EXISTS")

    log_audit(
        db,
        biz_id,
        user_doc,
        "auth.register",
        "user",
        user_id,
        f"Registered business workspace '{business_name}' and Admin account",
    )

    token = create_access_token(user_doc)
    return (
        jsonify(
            {
                "message": "Account created successfully.",
                "token": token,
                "user": serialize_doc(user_doc),
                "business": serialize_doc(business_doc),
            }
        ),
        201,
    )


@auth_bp.route("/login", methods=["POST"])
def login():
    """Authenticate an existing user with email and password."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    email = validate_email(data.get("email"), "Email")
    password = data.get("password")
    if not isinstance(password, str) or not password:
        raise ApiError("Password is required.", 400, "VALIDATION_ERROR")

    db = get_db()
    if Config.ALLOW_DEMO_MODE and email in (DEMO_ADMIN_EMAIL, DEMO_VIEWER_EMAIL, DEMO_SUPPLIER_EMAIL):
        ensure_demo_workspace(db)

    user = db.users.find_one({"email": email})
    if not user or not verify_password(password, user.get("password_hash", "")):
        raise ApiError("Invalid email or password.", 401, "INVALID_CREDENTIALS")

    if not user.get("is_active", True):
        raise ApiError("This account has been deactivated by an administrator.", 403, "ACCOUNT_INACTIVE")

    business = db.businesses.find_one({"_id": user["business_id"]})
    if not business:
        raise ApiError("Business workspace not found.", 404, "BUSINESS_NOT_FOUND")

    log_audit(
        db,
        user["business_id"],
        user,
        "auth.login",
        "user",
        user["_id"],
        f"{user['name']} logged in",
    )

    token = create_access_token(user)
    return jsonify(
        {
            "message": "Login successful.",
            "token": token,
            "user": serialize_doc(user),
            "business": serialize_doc(business),
        }
    )


@auth_bp.route("/demo-login", methods=["POST"])
def demo_login():
    """Sign into isolated demo workspace (shopkeeper, supplier, or employee) for recruiter exploration."""
    if not Config.ALLOW_DEMO_MODE:
        raise ApiError("Demo mode is disabled.", 403, "DEMO_DISABLED")

    data = reject_nosql_operators(request.get_json(silent=True) or {})
    mode = str(data.get("mode", "shopkeeper")).lower()

    db = get_db()
    ensure_demo_workspace(db)

    if mode == "supplier":
        target_email = DEMO_SUPPLIER_EMAIL
    elif mode in ("viewer", "employee"):
        target_email = DEMO_VIEWER_EMAIL
    else:
        target_email = DEMO_ADMIN_EMAIL

    user = db.users.find_one({"email": target_email})
    if not user:
        ensure_demo_workspace(db, force_reset=True)
        user = db.users.find_one({"email": target_email})

    business = db.businesses.find_one({"_id": user["business_id"]})
    token = create_access_token(user)
    return jsonify(
        {
            "message": f"Signed into isolated demo account ({business['name']}).",
            "token": token,
            "user": serialize_doc(user),
            "business": serialize_doc(business),
        }
    )


@auth_bp.route("/logout", methods=["POST"])
@require_auth
def logout():
    """Record user logout event (client discards stateless JWT)."""
    db = get_db()
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "auth.logout",
        "user",
        g.current_user["_id"],
        f"{g.current_user['name']} logged out",
    )
    return jsonify({"message": "Logged out successfully."})


@auth_bp.route("/me", methods=["GET"])
@require_auth
def get_me():
    """Return current authenticated user, business profile, and settings."""
    db = get_db()
    settings = db.settings.find_one({"business_id": g.business_id}) or {}
    return jsonify(
        {
            "user": serialize_doc(g.current_user),
            "business": serialize_doc(g.business),
            "settings": serialize_doc(settings),
        }
    )


@auth_bp.route("/profile", methods=["PUT", "PATCH"])
@require_auth
def update_profile():
    """Update the authenticated user's profile details (including verified email change)."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    name = sanitize_string(data.get("name"), "Full name", min_len=2, max_len=100, required=True)
    phone = validate_phone(data.get("phone", ""), "Phone number")

    db = get_db()
    current_email = (g.current_user.get("email") or "").lower()
    updates = {"name": name, "phone": phone, "updated_at": utc_now()}
    email_changed = False

    if "email" in data and str(data.get("email") or "").strip():
        new_email = validate_email(data.get("email"), "Email")
        if new_email != current_email:
            if g.current_user.get("is_demo_account"):
                raise ApiError(
                    "Email cannot be changed on the shared demo account.",
                    403,
                    "DEMO_PROTECTED",
                )
            current_pw = data.get("current_password", "")
            if not current_pw or not verify_password(current_pw, g.current_user.get("password_hash")):
                raise ApiError(
                    "Current password is incorrect. Please enter your password to change your email.",
                    401,
                    "INVALID_PASSWORD",
                )
            if db.users.find_one({"email": new_email, "_id": {"$ne": g.current_user["_id"]}}):
                raise ApiError("An account with this email already exists.", 409, "EMAIL_EXISTS")
            updates["email"] = new_email
            email_changed = True

    try:
        db.users.update_one(
            {"_id": g.current_user["_id"], "business_id": g.business_id},
            {"$set": updates},
        )
    except DuplicateKeyError:
        raise ApiError("An account with this email already exists.", 409, "EMAIL_EXISTS")

    updated = db.users.find_one({"_id": g.current_user["_id"]})
    log_audit(
        db,
        g.business_id,
        updated,
        "user.profile_updated",
        "user",
        updated["_id"],
        f"Updated profile for {updated['name']}" + (f" (email changed to {updated['email']})" if email_changed else ""),
    )
    payload = {"message": "Profile updated.", "user": serialize_doc(updated)}
    if email_changed:
        payload["token"] = create_access_token(updated)
    return jsonify(payload)


@auth_bp.route("/change-password", methods=["POST"])
@require_auth
def change_password():
    """Verify current password and update to a new strong password."""
    if g.current_user.get("is_demo_account"):
        raise ApiError(
            "Password cannot be changed on the shared demo account.",
            403,
            "DEMO_PROTECTED",
        )

    data = reject_nosql_operators(request.get_json(silent=True) or {})
    current_pw = data.get("current_password", "")
    new_pw = validate_password_strength(data.get("new_password"))

    if not verify_password(current_pw, g.current_user.get("password_hash", "")):
        raise ApiError("Current password is incorrect.", 400, "INVALID_PASSWORD")

    db = get_db()
    db.users.update_one(
        {"_id": g.current_user["_id"]},
        {"$set": {"password_hash": hash_password(new_pw), "updated_at": utc_now()}},
    )
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "user.password_changed",
        "user",
        g.current_user["_id"],
        "Changed account password",
    )
    return jsonify({"message": "Password updated successfully."})


@auth_bp.route("/users", methods=["GET"])
@require_auth
@require_roles("Admin", "Manager")
def list_team_users():
    """List team members within the current business workspace."""
    db = get_db()
    users = list(
        db.users.find({"business_id": g.business_id}).sort("created_at", -1)
    )
    return jsonify({"users": serialize_list(users)})


@auth_bp.route("/users", methods=["POST"])
@require_auth
@require_roles("Admin")
def create_team_user():
    """Create a Manager or Employee account inside the current business (Admin only)."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    name = sanitize_string(data.get("name"), "Name", min_len=2, max_len=100, required=True)
    email = validate_email(data.get("email"), "Email")
    password = validate_password_strength(data.get("password"))
    role = validate_enum(data.get("role", "Employee"), Config.ROLES, "Role")
    phone = validate_phone(data.get("phone", ""), "Phone number")

    db = get_db()
    if db.users.find_one({"email": email}):
        raise ApiError("A user with this email already exists.", 409, "EMAIL_EXISTS")

    now = utc_now()
    new_user = {
        "_id": ObjectId(),
        "business_id": g.business_id,
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": role,
        "phone": phone,
        "is_active": True,
        "is_demo_account": False,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_one(new_user)
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "user.created",
        "user",
        new_user["_id"],
        f"Added team member {name} ({role})",
    )
    return jsonify({"message": "Team member added.", "user": serialize_doc(new_user)}), 201


@auth_bp.route("/users/<user_id>", methods=["PATCH", "PUT"])
@require_auth
@require_roles("Admin")
def update_team_user(user_id):
    """Update a team member's role or active status (Admin only)."""
    target_oid = parse_object_id(user_id, "user ID")
    data = reject_nosql_operators(request.get_json(silent=True) or {})

    db = get_db()
    target = db.users.find_one({"_id": target_oid, "business_id": g.business_id})
    if not target:
        raise ApiError("Team member not found.", 404, "USER_NOT_FOUND")
    if target.get("is_demo_account"):
        raise ApiError("Default demo accounts cannot be modified.", 403, "DEMO_PROTECTED")

    updates = {"updated_at": utc_now()}
    if "role" in data:
        new_role = validate_enum(data["role"], Config.ROLES, "Role")
        if str(target["_id"]) == str(g.current_user["_id"]) and new_role != "Admin":
            raise ApiError("You cannot demote your own Admin role.", 400, "SELF_DEMOTE_FORBIDDEN")
        updates["role"] = new_role
    if "is_active" in data:
        if str(target["_id"]) == str(g.current_user["_id"]) and not bool(data["is_active"]):
            raise ApiError("You cannot deactivate your own account.", 400, "SELF_DEACTIVATE_FORBIDDEN")
        updates["is_active"] = bool(data["is_active"])
    if "name" in data:
        updates["name"] = sanitize_string(data["name"], "Name", min_len=2, max_len=100, required=True)

    db.users.update_one({"_id": target_oid}, {"$set": updates})
    updated = db.users.find_one({"_id": target_oid})
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "user.updated",
        "user",
        target_oid,
        f"Updated team member {updated['name']} (role: {updated['role']}, active: {updated['is_active']})",
    )
    return jsonify({"message": "Team member updated.", "user": serialize_doc(updated)})


@auth_bp.route("/reset-demo", methods=["POST"])
@require_auth
@require_roles("Admin")
def reset_demo():
    """Reset the isolated demo workspaces (Shopkeeper & Supplier) back to clean initial state."""
    if not g.business.get("is_demo"):
        raise ApiError("Workspace reset is only available for the demo environment.", 403, "FORBIDDEN")

    db = get_db()
    ensure_demo_workspace(db, force_reset=True)
    current_email = g.current_user["email"]
    user = db.users.find_one({"email": current_email})
    business = db.businesses.find_one({"_id": user["business_id"]})
    token = create_access_token(user)
    return jsonify(
        {
            "message": "Demo workspaces reset to initial state.",
            "token": token,
            "user": serialize_doc(user),
            "business": serialize_doc(business),
        }
    )


@auth_bp.route("/invitations", methods=["GET"])
@require_auth
@require_roles("Admin", "Manager")
def list_invitations():
    """List employee invitations created by the current business."""
    db = get_db()
    invites = list(
        db.invitations.find({"business_id": g.business_id}).sort("created_at", -1)
    )
    return jsonify({"invitations": serialize_list(invites)})


@auth_bp.route("/invitations", methods=["POST"])
@require_auth
@require_roles("Admin")
def create_invitation():
    """Create an authorized invitation code so an employee can join this shop/supplier."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    role = validate_enum(data.get("role", "Employee"), ("Employee", "Manager"), "Invited role")
    email = data.get("email", "")
    cleaned_email = validate_email(email, "Email") if email and str(email).strip() else ""
    note = sanitize_string(data.get("note", ""), "Note", max_len=140)

    db = get_db()
    code = f"SM-{secrets.token_hex(3).upper()}"
    now = utc_now()
    invite_doc = {
        "_id": ObjectId(),
        "business_id": g.business_id,
        "business_name": g.business["name"],
        "business_type": g.business.get("business_type", "shop"),
        "invite_code": code,
        "email": cleaned_email,
        "role": role,
        "note": note,
        "status": "pending",
        "created_by": {"user_id": g.current_user["_id"], "name": g.current_user["name"]},
        "accepted_by": None,
        "created_at": now,
    }
    db.invitations.insert_one(invite_doc)
    log_audit(
        db,
        g.business_id,
        g.current_user,
        "invitation.created",
        "user",
        invite_doc["_id"],
        f"Created employee invite code {code} ({role})",
    )
    return jsonify({"message": "Invitation code created.", "invitation": serialize_doc(invite_doc)}), 201


@auth_bp.route("/invitations/<invite_id>", methods=["DELETE"])
@require_auth
@require_roles("Admin")
def revoke_invitation(invite_id):
    """Revoke a pending employee invitation."""
    inv_oid = parse_object_id(invite_id, "invitation ID")
    db = get_db()
    res = db.invitations.update_one(
        {"_id": inv_oid, "business_id": g.business_id, "status": "pending"},
        {"$set": {"status": "revoked"}},
    )
    if res.matched_count == 0:
        raise ApiError("Pending invitation not found.", 404, "INVITATION_NOT_FOUND")
    return jsonify({"message": "Invitation revoked."})


@auth_bp.route("/join-shop", methods=["POST"])
def join_shop_via_invite():
    """Allow a shop employee to join an existing business using an authorized invite code."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    invite_code = sanitize_string(data.get("invite_code"), "Invite code", min_len=4, max_len=24, required=True).upper()
    name = sanitize_string(data.get("name"), "Full name", min_len=2, max_len=100, required=True)
    email = validate_email(data.get("email"), "Email")
    password = validate_password_strength(data.get("password"))
    phone = validate_phone(data.get("phone", ""), "Phone number")

    db = get_db()
    invite = db.invitations.find_one({"invite_code": invite_code, "status": "pending"})
    if not invite:
        raise ApiError("Invalid or already-used invite code.", 404, "INVALID_INVITE")

    if invite.get("email") and invite["email"] != email:
        raise ApiError(
            "This invite code is restricted to a different email address.",
            403,
            "INVITE_EMAIL_MISMATCH",
        )

    if db.users.find_one({"email": email}):
        raise ApiError("An account with this email already exists.", 409, "EMAIL_EXISTS")

    business = db.businesses.find_one({"_id": invite["business_id"]})
    if not business:
        raise ApiError("Target business workspace no longer exists.", 404, "BUSINESS_NOT_FOUND")

    # Invited users NEVER receive owner-level Admin role
    assigned_role = invite.get("role", "Employee")
    if assigned_role not in ("Employee", "Manager"):
        assigned_role = "Employee"

    now = utc_now()
    user_doc = {
        "_id": ObjectId(),
        "business_id": business["_id"],
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": assigned_role,
        "account_label": "Employee",
        "phone": phone,
        "is_active": True,
        "is_demo_account": False,
        "joined_via_invite": invite_code,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_one(user_doc)
    db.invitations.update_one(
        {"_id": invite["_id"]},
        {
            "$set": {
                "status": "accepted",
                "accepted_by": {"user_id": user_doc["_id"], "name": name, "email": email},
                "accepted_at": now,
            }
        },
    )
    log_audit(
        db,
        business["_id"],
        user_doc,
        "auth.joined_via_invite",
        "user",
        user_doc["_id"],
        f"{name} joined {business['name']} as {assigned_role}",
    )
    token = create_access_token(user_doc)
    return (
        jsonify(
            {
                "message": f"Joined {business['name']} as {assigned_role}.",
                "token": token,
                "user": serialize_doc(user_doc),
                "business": serialize_doc(business),
            }
        ),
        201,
    )


@auth_bp.route("/onboarding", methods=["POST", "PATCH"])
@require_auth
def update_onboarding():
    """Save onboarding wizard checklist progress for the current business."""
    data = reject_nosql_operators(request.get_json(silent=True) or {})
    db = get_db()
    updates = {"updated_at": utc_now()}
    if "completed" in data:
        updates["onboarding_completed"] = bool(data["completed"])
    if isinstance(data.get("steps"), dict):
        updates["onboarding_steps"] = {
            str(k): bool(v) for k, v in data["steps"].items()
        }
    db.businesses.update_one({"_id": g.business_id}, {"$set": updates})
    biz = db.businesses.find_one({"_id": g.business_id})
    return jsonify({"business": serialize_doc(biz)})
