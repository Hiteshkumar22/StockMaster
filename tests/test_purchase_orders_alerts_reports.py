"""Tests for Purchase Orders (double-receive prevention), Smart Alerts, Reports, and Audit Logs."""


def test_purchase_order_double_receive_and_alerts_and_reports(client, auth_headers):
    hdr = auth_headers["headers"]

    cat_id = client.post("/api/categories", headers=hdr, json={"name": "Packaging"}).get_json()["category"]["id"]
    sup_id = client.post(
        "/api/suppliers",
        headers=hdr,
        json={"name": "Horizon Pack", "phone": "+91 9999988888", "email": "po@horizon.com"},
    ).get_json()["supplier"]["id"]

    # Product starts at qty 0 (triggers out_of_stock + restock_required alerts)
    prod_id = client.post(
        "/api/products",
        headers=hdr,
        json={
            "name": "Shipping Box",
            "sku": "PKG-01",
            "category_id": cat_id,
            "supplier_id": sup_id,
            "purchase_price": 50,
            "selling_price": 90,
            "quantity": 0,
            "min_stock_level": 10,
        },
    ).get_json()["product"]["id"]

    alerts_before = client.get("/api/alerts", headers=hdr).get_json()["alerts"]
    assert any(a["type"] == "out_of_stock" for a in alerts_before)

    # Create PO for 25 units
    po_res = client.post(
        "/api/purchase-orders",
        headers=hdr,
        json={
            "supplier_id": sup_id,
            "notes": "Restock boxes",
            "items": [{"product_id": prod_id, "quantity": 25, "unit_cost": 50}],
        },
    )
    assert po_res.status_code == 201
    po_id = po_res.get_json()["purchase_order"]["id"]
    assert po_res.get_json()["purchase_order"]["total_amount"] == 1250.0

    # First receive succeeds -> stock becomes 25
    rec1 = client.post(f"/api/purchase-orders/{po_id}/receive", headers=hdr)
    assert rec1.status_code == 200
    assert rec1.get_json()["purchase_order"]["status"] == "received"

    qty_after_first = client.get(f"/api/products/{prod_id}", headers=hdr).get_json()["product"]["quantity"]
    assert qty_after_first == 25

    # Second receive MUST fail and NOT increase stock again
    rec2 = client.post(f"/api/purchase-orders/{po_id}/receive", headers=hdr)
    assert rec2.status_code == 409
    assert rec2.get_json()["code"] == "PO_ALREADY_PROCESSED"

    qty_after_second = client.get(f"/api/products/{prod_id}", headers=hdr).get_json()["product"]["quantity"]
    assert qty_after_second == 25

    # Alerts should now be auto-resolved since stock is 25 > min 10 and PO is received
    alerts_after = client.get("/api/alerts", headers=hdr).get_json()["alerts"]
    assert len(alerts_after) == 0

    # Dashboard calculates real MongoDB metrics
    dash = client.get("/api/dashboard", headers=hdr).get_json()
    assert dash["kpis"]["total_products"] == 1
    assert dash["kpis"]["total_inventory_value"] == 1250.0

    # All 9 report types return 200 + CSV export works
    for rtype in (
        "inventory",
        "products",
        "stock_in",
        "stock_out",
        "suppliers",
        "low_stock",
        "valuation",
        "date_wise",
        "category_wise",
    ):
        rep = client.get(f"/api/reports?type={rtype}", headers=hdr)
        assert rep.status_code == 200
        assert "rows" in rep.get_json()

    csv_res = client.get("/api/reports/export/csv?type=inventory", headers=hdr)
    assert csv_res.status_code == 200
    assert "PKG-01" in csv_res.get_data(as_text=True)

    # Audit logs recorded
    logs = client.get("/api/audit-logs", headers=hdr).get_json()["logs"]
    assert len(logs) >= 4
