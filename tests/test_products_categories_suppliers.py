"""Tests for Product, Category, Supplier CRUD, search/filtering, and barcode lookup."""


def test_category_crud_and_safe_delete(client, auth_headers):
    hdr = auth_headers["headers"]

    # Create category
    c_res = client.post("/api/categories", headers=hdr, json={"name": "Electronics", "description": "Tech gear"})
    assert c_res.status_code == 201
    cat_id = c_res.get_json()["category"]["id"]

    # Create a product under this category
    p_res = client.post(
        "/api/products",
        headers=hdr,
        json={
            "name": "USB Scanner",
            "sku": "ELC-101",
            "category_id": cat_id,
            "purchase_price": 1000,
            "selling_price": 1500,
            "quantity": 10,
            "min_stock_level": 3,
        },
    )
    assert p_res.status_code == 201

    # Safe delete must reject while product references category
    del_blocked = client.delete(f"/api/categories/{cat_id}", headers=hdr)
    assert del_blocked.status_code == 409
    assert del_blocked.get_json()["code"] == "CATEGORY_IN_USE"

    # Empty category deletes cleanly
    c2_res = client.post("/api/categories", headers=hdr, json={"name": "Empty Group"})
    cat2_id = c2_res.get_json()["category"]["id"]
    assert client.delete(f"/api/categories/{cat2_id}", headers=hdr).status_code == 200


def test_product_supplier_crud_search_filter_and_barcode(client, auth_headers):
    hdr = auth_headers["headers"]

    cat_id = client.post("/api/categories", headers=hdr, json={"name": "Beverages"}).get_json()["category"]["id"]
    sup_res = client.post(
        "/api/suppliers",
        headers=hdr,
        json={
            "name": "Summit Traders",
            "contact_person": "Rohan",
            "phone": "+91 9811122233",
            "email": "orders@summit.com",
            "address": "Mumbai",
        },
    )
    assert sup_res.status_code == 201
    sup_id = sup_res.get_json()["supplier"]["id"]

    # Create two products (one healthy, one low stock)
    p1 = client.post(
        "/api/products",
        headers=hdr,
        json={
            "name": "Arabica Cold Brew",
            "sku": "BEV-001",
            "barcode": "890999000001",
            "category_id": cat_id,
            "supplier_id": sup_id,
            "purchase_price": 120,
            "selling_price": 200,
            "quantity": 50,
            "min_stock_level": 10,
        },
    )
    assert p1.status_code == 201
    p1_id = p1.get_json()["product"]["id"]

    p2 = client.post(
        "/api/products",
        headers=hdr,
        json={
            "name": "Matcha Tin",
            "sku": "BEV-002",
            "barcode": "890999000002",
            "category_id": cat_id,
            "supplier_id": sup_id,
            "purchase_price": 300,
            "selling_price": 499,
            "quantity": 4,
            "min_stock_level": 10,
        },
    )
    assert p2.status_code == 201

    # Search
    search_res = client.get("/api/products?search=Arabica", headers=hdr).get_json()
    assert len(search_res["products"]) == 1
    assert search_res["products"][0]["sku"] == "BEV-001"

    # Low stock filter
    low_res = client.get("/api/products?stock_state=low_stock", headers=hdr).get_json()
    assert len(low_res["products"]) == 1
    assert low_res["products"][0]["sku"] == "BEV-002"

    # Barcode lookup
    bc_res = client.get("/api/products/barcode/890999000001", headers=hdr)
    assert bc_res.status_code == 200
    assert bc_res.get_json()["product"]["name"] == "Arabica Cold Brew"

    # Update & Archive product
    upd = client.put(f"/api/products/{p1_id}", headers=hdr, json={"selling_price": 225})
    assert upd.status_code == 200
    assert upd.get_json()["product"]["selling_price"] == 225

    arch = client.delete(f"/api/products/{p1_id}", headers=hdr)
    assert arch.status_code == 200
    assert arch.get_json()["product"]["status"] == "archived"

    # Supplier detail includes supplied products
    sup_detail = client.get(f"/api/suppliers/{sup_id}", headers=hdr)
    assert sup_detail.status_code == 200
    assert len(sup_detail.get_json()["products"]) == 2
