"""Tests for registration, login, invalid credentials, JWT protection, RBAC, and tenant isolation."""


def test_register_login_and_me(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Hitesh Admin",
            "email": "hitesh@example.com",
            "password": "Password123",
            "business_name": "Hitesh Mart",
        },
    )
    assert reg.status_code == 201
    body = reg.get_json()
    assert "token" in body
    assert "password_hash" not in body["user"]
    assert body["user"]["role"] == "Admin"

    login = client.post(
        "/api/auth/login",
        json={"email": "hitesh@example.com", "password": "Password123"},
    )
    assert login.status_code == 200
    token = login.get_json()["token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.get_json()["business"]["name"] == "Hitesh Mart"


def test_invalid_credentials_and_protected_routes(client):
    # Missing token
    res = client.get("/api/products")
    assert res.status_code == 401

    # Invalid token
    res = client.get("/api/dashboard", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert res.status_code == 401

    # Wrong password
    client.post(
        "/api/auth/register",
        json={
            "name": "User One",
            "email": "user1@example.com",
            "password": "Password123",
            "business_name": "Store One",
        },
    )
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "user1@example.com", "password": "WrongPassword1"},
    )
    assert bad_login.status_code == 401
    assert bad_login.get_json()["code"] == "INVALID_CREDENTIALS"


def test_nosql_injection_blocked(client):
    res = client.post(
        "/api/auth/login",
        json={"email": {"$ne": ""}, "password": "Password123"},
    )
    assert res.status_code == 400
    assert res.get_json()["code"] == "INVALID_INPUT_KEY"


def test_rbac_enforcement_across_roles(client, auth_headers):
    admin_hdr = auth_headers["headers"]

    # Admin creates Employee and Manager
    emp_res = client.post(
        "/api/auth/users",
        headers=admin_hdr,
        json={
            "name": "Staff Employee",
            "email": "staff@teststore.com",
            "password": "Password123",
            "role": "Employee",
        },
    )
    assert emp_res.status_code == 201

    mgr_res = client.post(
        "/api/auth/users",
        headers=admin_hdr,
        json={
            "name": "Store Manager",
            "email": "manager@teststore.com",
            "password": "Password123",
            "role": "Manager",
        },
    )
    assert mgr_res.status_code == 201

    emp_token = client.post(
        "/api/auth/login",
        json={"email": "staff@teststore.com", "password": "Password123"},
    ).get_json()["token"]
    mgr_token = client.post(
        "/api/auth/login",
        json={"email": "manager@teststore.com", "password": "Password123"},
    ).get_json()["token"]

    emp_hdr = {"Authorization": f"Bearer {emp_token}"}
    mgr_hdr = {"Authorization": f"Bearer {mgr_token}"}

    # Employee cannot create categories or products
    assert client.post("/api/categories", headers=emp_hdr, json={"name": "Tech"}).status_code == 403
    assert client.post("/api/auth/users", headers=emp_hdr, json={}).status_code == 403

    # Manager can create category, cannot create Admin/team user or update business profile
    assert client.post("/api/categories", headers=mgr_hdr, json={"name": "Tech"}).status_code == 201
    assert client.post("/api/auth/users", headers=mgr_hdr, json={"name": "X", "email": "x@x.com", "password": "Password123"}).status_code == 403
    assert client.put("/api/settings/business", headers=mgr_hdr, json={"name": "Hacked"}).status_code == 403


def test_demo_workspace_isolation(client, auth_headers):
    demo = client.post("/api/auth/demo-login", json={"mode": "admin"})
    assert demo.status_code == 200
    demo_hdr = {"Authorization": f"Bearer {demo.get_json()['token']}"}

    # Demo workspace has 14 seeded products; newly registered business has 0
    demo_products = client.get("/api/products", headers=demo_hdr).get_json()["products"]
    user_products = client.get("/api/products", headers=auth_headers["headers"]).get_json()["products"]

    assert len(demo_products) > 0
    assert len(user_products) == 0


def test_profile_email_change_verification_and_demo_protection(client, auth_headers):
    hdr = auth_headers["headers"]

    # Updating name/phone without changing email works without password
    same_email_res = client.put(
        "/api/auth/profile",
        headers=hdr,
        json={"name": "Parveen Kumar", "email": "admin@teststore.com", "phone": "+91 9878671487"},
    )
    assert same_email_res.status_code == 200
    assert same_email_res.get_json()["user"]["name"] == "Parveen Kumar"

    # Changing email without valid current password must be rejected
    no_pw_res = client.put(
        "/api/auth/profile",
        headers=hdr,
        json={"name": "Parveen Kumar", "email": "newadmin@teststore.com", "phone": "+91 9878671487"},
    )
    assert no_pw_res.status_code == 401
    assert no_pw_res.get_json()["code"] == "INVALID_PASSWORD"

    # Changing email with valid current password succeeds and allows login with new email
    ok_res = client.put(
        "/api/auth/profile",
        headers=hdr,
        json={
            "name": "Parveen Kumar",
            "email": "newadmin@teststore.com",
            "phone": "+91 9878671487",
            "current_password": "Password123",
        },
    )
    assert ok_res.status_code == 200
    ok_data = ok_res.get_json()
    assert ok_data["user"]["email"] == "newadmin@teststore.com"
    assert ok_data.get("token")

    new_login = client.post(
        "/api/auth/login",
        json={"email": "newadmin@teststore.com", "password": "Password123"},
    )
    assert new_login.status_code == 200

    # Shared demo account cannot change email
    demo = client.post("/api/auth/demo-login", json={"mode": "shopkeeper"}).get_json()
    demo_hdr = {"Authorization": f"Bearer {demo['token']}"}
    demo_res = client.put(
        "/api/auth/profile",
        headers=demo_hdr,
        json={"name": "Demo Changed", "email": "hacked@demo.com", "current_password": "DemoPassword123!"},
    )
    assert demo_res.status_code == 403
    assert demo_res.get_json()["code"] == "DEMO_PROTECTED"
