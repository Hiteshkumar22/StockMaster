"""Tests for stock-in, stock-out, negative stock guard, idempotency, and concurrent updates."""

from concurrent.futures import ThreadPoolExecutor


def _setup_product(client, hdr, qty=10):
    cat_id = client.post("/api/categories", headers=hdr, json={"name": "General"}).get_json()["category"]["id"]
    prod = client.post(
        "/api/products",
        headers=hdr,
        json={
            "name": "Thermal Printer",
            "sku": "PRT-100",
            "category_id": cat_id,
            "purchase_price": 4000,
            "selling_price": 6000,
            "quantity": qty,
            "min_stock_level": 3,
        },
    ).get_json()["product"]
    return prod["id"]


def test_stock_in_out_and_negative_stock_prevention(client, auth_headers):
    hdr = auth_headers["headers"]
    pid = _setup_product(client, hdr, qty=10)

    # Stock-in +5 => 15
    r_in = client.post(
        "/api/inventory/stock-in",
        headers=hdr,
        json={"product_id": pid, "quantity": 5, "reason": "Restock", "idempotency_key": "k-in-1"},
    )
    assert r_in.status_code == 201
    assert r_in.get_json()["product"]["quantity"] == 15

    # Duplicate idempotency key must be blocked
    r_dup = client.post(
        "/api/inventory/stock-in",
        headers=hdr,
        json={"product_id": pid, "quantity": 5, "reason": "Restock", "idempotency_key": "k-in-1"},
    )
    assert r_dup.status_code == 409
    assert r_dup.get_json()["code"] == "DUPLICATE_TRANSACTION"

    # Stock-out -8 => 7
    r_out = client.post(
        "/api/inventory/stock-out",
        headers=hdr,
        json={"product_id": pid, "quantity": 8, "reason": "Sale", "idempotency_key": "k-out-1"},
    )
    assert r_out.status_code == 201
    assert r_out.get_json()["product"]["quantity"] == 7

    # Attempt to stock-out 10 when only 7 remain => blocked with 409
    r_neg = client.post(
        "/api/inventory/stock-out",
        headers=hdr,
        json={"product_id": pid, "quantity": 10, "reason": "Oversell", "idempotency_key": "k-out-2"},
    )
    assert r_neg.status_code == 409
    assert r_neg.get_json()["code"] == "INSUFFICIENT_STOCK"

    # Stock remains exactly 7
    prod_after = client.get(f"/api/products/{pid}", headers=hdr).get_json()["product"]
    assert prod_after["quantity"] == 7


def test_concurrent_stock_out_never_goes_negative(client, auth_headers):
    hdr = auth_headers["headers"]
    pid = _setup_product(client, hdr, qty=10)

    # 5 threads each request 4 units from 10 available -> max 2 can succeed (8 units), 3 must fail
    def worker(i):
        with client.application.test_client() as local_client:
            return local_client.post(
                "/api/inventory/stock-out",
                headers=hdr,
                json={
                    "product_id": pid,
                    "quantity": 4,
                    "reason": f"Concurrent order {i}",
                    "idempotency_key": f"concurrent-{i}",
                },
            ).status_code

    with ThreadPoolExecutor(max_workers=5) as pool:
        statuses = list(pool.map(worker, range(5)))

    assert statuses.count(201) == 2
    assert statuses.count(409) == 3

    final_qty = client.get(f"/api/products/{pid}", headers=hdr).get_json()["product"]["quantity"]
    assert final_qty == 2
