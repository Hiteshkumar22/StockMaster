"""End-to-end tests for Supplier Portal, B2B Marketplace, PO lifecycle, POS Billing, UPI QR, Profit & Demo isolation."""


def _register_supplier(client, email="sup@beverages.com", biz_name="Rajat Beverages Distributor"):
    res = client.post(
        "/api/auth/register",
        json={
            "account_type": "supplier",
            "name": "Rajat Supplier",
            "email": email,
            "password": "Password123",
            "business_name": biz_name,
            "phone": "+91 9876511100",
            "upi_id": "rajatsupplier@okicici",
        },
    )
    assert res.status_code == 201
    data = res.get_json()
    return {"Authorization": f"Bearer {data['token']}"}, data


def _register_shop(client, email="shop@karyana.com", biz_name="Rajat Karyana Store"):
    res = client.post(
        "/api/auth/register",
        json={
            "account_type": "shopkeeper",
            "name": "Rajat Shopkeeper",
            "email": email,
            "password": "Password123",
            "business_name": biz_name,
            "phone": "+91 9876543210",
            "address": "Shop 14, Main Market",
            "upi_id": "rajatshop@okaxis",
        },
    )
    assert res.status_code == 201
    data = res.get_json()
    return {"Authorization": f"Bearer {data['token']}"}, data


def test_complete_coca_cola_b2b_to_pos_profit_cycle(client):
    """Verify the exact Section 18 business workflow from Supplier listing to POS bill & Profit."""
    sup_hdr, _ = _register_supplier(client)
    shop_hdr, _ = _register_shop(client)

    # Step 1: Supplier lists Coca-Cola 750ml (500 bottles @ Rs.35 wholesale, MRP Rs.40)
    sp_res = client.post(
        "/api/supplier-portal/products",
        headers=sup_hdr,
        json={
            "name": "Coca-Cola 750ml",
            "brand": "Coca-Cola",
            "category_name": "Beverages",
            "size_label": "750ml Bottle",
            "sku": "BEV-CC-750",
            "barcode": "8901764011001",
            "wholesale_price": 35,
            "mrp": 40,
            "available_quantity": 500,
            "min_order_quantity": 10,
        },
    )
    assert sp_res.status_code == 201
    sp_id = sp_res.get_json()["product"]["id"]

    # Step 2: Shopkeeper browses B2B Marketplace & places order for 50 bottles (Rs.1,750)
    mkt = client.get("/api/marketplace/products?search=Coca-Cola", headers=shop_hdr).get_json()
    assert len(mkt["products"]) == 1
    assert mkt["products"][0]["wholesale_price"] == 35.0

    po_res = client.post(
        "/api/purchase-orders/b2b",
        headers=shop_hdr,
        json={
            "delivery_address": "Shop 14, Main Market",
            "payment_method": "upi",
            "items": [{"supplier_product_id": sp_id, "quantity": 50}],
        },
    )
    assert po_res.status_code == 201
    po = po_res.get_json()["purchase_orders"][0]
    assert po["total_amount"] == 1750.0
    po_id = po["id"]

    # Verify supplier stock was reserved (450 available, 50 reserved) & supplier notified
    sup_prods = client.get("/api/supplier-portal/products", headers=sup_hdr).get_json()["products"]
    assert sup_prods[0]["available_quantity"] == 450
    assert sup_prods[0]["reserved_quantity"] == 50
    sup_alerts = client.get("/api/alerts", headers=sup_hdr).get_json()["alerts"]
    assert any(a["type"] == "new_b2b_order" for a in sup_alerts)

    # Invalid transition: cannot jump directly pending -> delivered
    bad_trans = client.post(
        f"/api/purchase-orders/{po_id}/supplier-action",
        headers=sup_hdr,
        json={"status": "delivered"},
    )
    assert bad_trans.status_code == 409

    # Shopkeeper cannot receive before supplier dispatches
    early_recv = client.post(f"/api/purchase-orders/{po_id}/receive", headers=shop_hdr)
    assert early_recv.status_code == 409

    # Step 3: Supplier accepts -> packs -> dispatches
    assert client.post(f"/api/purchase-orders/{po_id}/supplier-action", headers=sup_hdr, json={"status": "accepted"}).status_code == 200
    assert client.post(f"/api/purchase-orders/{po_id}/supplier-action", headers=sup_hdr, json={"status": "packed"}).status_code == 200
    assert client.post(f"/api/purchase-orders/{po_id}/supplier-action", headers=sup_hdr, json={"status": "dispatched"}).status_code == 200

    # Direct-to-supplier UPI QR & manual payment verification
    qr = client.get(f"/api/purchase-orders/{po_id}/upi-qr", headers=shop_hdr)
    assert qr.status_code == 200
    assert "pa=rajatsupplier%40okicici" in qr.get_json()["upi_uri"]
    assert "am=1750.00" in qr.get_json()["upi_uri"]

    # Submitting payment sets payment_submitted (NOT auto-paid!)
    sub_pay = client.post(
        f"/api/purchase-orders/{po_id}/submit-payment",
        headers=shop_hdr,
        json={"payment_method": "upi", "payment_reference": "UTR998877"},
    )
    assert sub_pay.status_code == 200
    assert sub_pay.get_json()["purchase_order"]["payment_status"] == "payment_submitted"

    # Supplier manually confirms payment received
    conf_pay = client.post(f"/api/purchase-orders/{po_id}/confirm-payment", headers=sup_hdr)
    assert conf_pay.status_code == 200
    assert conf_pay.get_json()["purchase_order"]["payment_status"] == "paid"

    # Step 4: Shopkeeper confirms delivery -> stock becomes 50 & duplicate receive blocked
    recv1 = client.post(f"/api/purchase-orders/{po_id}/receive", headers=shop_hdr)
    assert recv1.status_code == 200
    recv2 = client.post(f"/api/purchase-orders/{po_id}/receive", headers=shop_hdr)
    assert recv2.status_code == 409

    shop_prods = client.get("/api/products", headers=shop_hdr).get_json()["products"]
    coca = next(p for p in shop_prods if p["sku"] == "BEV-CC-750")
    assert coca["quantity"] == 50
    assert coca["purchase_price"] == 35.0
    coca_id = coca["id"]

    # Step 5: Shopkeeper sets retail selling price to Rs.40
    assert client.put(f"/api/products/{coca_id}", headers=shop_hdr, json={"selling_price": 40}).status_code == 200

    # Step 6: Walk-in customer buys 5 bottles at POS (Total Rs.200) via Cash
    # First check UPI QR & manual confirmation enforcement on POS
    upi_unconfirmed = client.post(
        "/api/pos/sales",
        headers=shop_hdr,
        json={
            "items": [{"product_id": coca_id, "quantity": 5}],
            "payment_method": "upi",
            "payment_confirmed": False,
        },
    )
    assert upi_unconfirmed.status_code == 400
    assert upi_unconfirmed.get_json()["code"] == "PAYMENT_NOT_CONFIRMED"

    sale_res = client.post(
        "/api/pos/sales",
        headers=shop_hdr,
        json={
            "items": [{"product_id": coca_id, "quantity": 5}],
            "payment_method": "cash",
            "cash_received": 500,
            "customer_name": "Walk-in",
            "idempotency_key": "pos-coca-sale-1",
        },
    )
    assert sale_res.status_code == 201
    sale = sale_res.get_json()["sale"]
    assert sale["total_amount"] == 200.0
    assert sale["change_returned"] == 300.0
    assert sale["total_cogs"] == 175.0
    assert sale["gross_profit"] == 25.0

    # Duplicate sale with same idempotency key blocked
    dup_sale = client.post(
        "/api/pos/sales",
        headers=shop_hdr,
        json={
            "items": [{"product_id": coca_id, "quantity": 5}],
            "payment_method": "cash",
            "cash_received": 200,
            "idempotency_key": "pos-coca-sale-1",
        },
    )
    assert dup_sale.status_code == 409

    # Insufficient stock blocked (remaining is 45, requesting 50 fails)
    oversell = client.post(
        "/api/pos/sales",
        headers=shop_hdr,
        json={
            "items": [{"product_id": coca_id, "quantity": 50}],
            "payment_method": "cash",
            "cash_received": 2000,
            "idempotency_key": "pos-coca-oversell",
        },
    )
    assert oversell.status_code == 409

    # Remaining inventory == 45
    coca_after = client.get(f"/api/products/{coca_id}", headers=shop_hdr).get_json()["product"]
    assert coca_after["quantity"] == 45

    # Reprinting saved bill (GET) never deducts stock
    reprint = client.get(f"/api/pos/sales/{sale['id']}", headers=shop_hdr)
    assert reprint.status_code == 200
    assert client.get(f"/api/products/{coca_id}", headers=shop_hdr).get_json()["product"]["quantity"] == 45

    # Changing product price later must NOT change historical bill or profit
    client.put(f"/api/products/{coca_id}", headers=shop_hdr, json={"selling_price": 55, "purchase_price": 42})

    # Record Rs.10 expense -> Net Profit = 25 - 10 = 15
    exp = client.post(
        "/api/finance/expenses",
        headers=shop_hdr,
        json={"title": "Electricity", "category": "Electricity", "amount": 10},
    )
    assert exp.status_code == 201

    fin = client.get("/api/finance/summary", headers=shop_hdr).get_json()["metrics"]
    assert fin["today_sales"] == 200.0
    assert fin["today_gross_profit"] == 25.0
    assert fin["total_cogs"] == 175.0
    assert fin["gross_profit"] == 25.0
    assert fin["total_expenses"] == 10.0
    assert fin["estimated_net_profit"] == 15.0


def test_supplier_rejection_releases_stock_and_employee_invite_permissions(client):
    sup_hdr, _ = _register_supplier(client, email="sup2@dist.com", biz_name="Dist Two")
    shop_hdr, _ = _register_shop(client, email="shop2@store.com", biz_name="Store Two")

    # Supplier adds item with 100 units
    sp_id = client.post(
        "/api/supplier-portal/products",
        headers=sup_hdr,
        json={
            "name": "Sprite 750ml",
            "sku": "BEV-SP-750",
            "category_name": "Beverages",
            "wholesale_price": 35,
            "available_quantity": 100,
            "min_order_quantity": 5,
        },
    ).get_json()["product"]["id"]

    # Shop orders 20 -> available drops to 80
    po_id = client.post(
        "/api/purchase-orders/b2b",
        headers=shop_hdr,
        json={"delivery_address": "Main Rd", "items": [{"supplier_product_id": sp_id, "quantity": 20}]},
    ).get_json()["purchase_orders"][0]["id"]
    assert client.get("/api/supplier-portal/products", headers=sup_hdr).get_json()["products"][0]["available_quantity"] == 80

    # Supplier rejects -> available restored to 100
    rej = client.post(f"/api/purchase-orders/{po_id}/supplier-action", headers=sup_hdr, json={"status": "rejected", "note": "Out of route"})
    assert rej.status_code == 200
    assert client.get("/api/supplier-portal/products", headers=sup_hdr).get_json()["products"][0]["available_quantity"] == 100

    # Shopkeeper invites an employee via code; employee cannot access owner payment settings or finance
    inv = client.post("/api/auth/invitations", headers=shop_hdr, json={"role": "Employee"}).get_json()["invitation"]
    join = client.post(
        "/api/auth/join-shop",
        json={
            "invite_code": inv["invite_code"],
            "name": "Cashier Amit",
            "email": "amit@store2.com",
            "password": "Password123",
        },
    )
    assert join.status_code == 201
    emp_hdr = {"Authorization": f"Bearer {join.get_json()['token']}"}
    assert join.get_json()["user"]["role"] == "Employee"

    # Employee blocked from owner-only payment settings & finance summary, and from supplier portal
    assert client.put("/api/settings/payment", headers=emp_hdr, json={"upi_id": "hack@upi"}).status_code == 403
    assert client.get("/api/finance/summary", headers=emp_hdr).status_code == 403
    assert client.get("/api/supplier-portal/dashboard", headers=emp_hdr).status_code == 403


def test_demo_accounts_and_simulated_qr_isolation(client):
    # Test all 3 demo login modes
    shop_demo = client.post("/api/auth/demo-login", json={"mode": "shopkeeper"})
    sup_demo = client.post("/api/auth/demo-login", json={"mode": "supplier"})
    emp_demo = client.post("/api/auth/demo-login", json={"mode": "employee"})

    assert shop_demo.status_code == 200
    assert sup_demo.status_code == 200
    assert emp_demo.status_code == 200

    assert shop_demo.get_json()["business"]["name"] == "Rajat Karyana Store"
    assert sup_demo.get_json()["business"]["name"] == "Rajat Beverages Distributor"
    assert emp_demo.get_json()["user"]["role"] == "Employee"

    shop_hdr = {"Authorization": f"Bearer {shop_demo.get_json()['token']}"}
    # Demo POS QR must NEVER return a real payable upi://pay URI
    qr = client.post("/api/pos/upi-qr-payload", headers=shop_hdr, json={"amount": 200})
    assert qr.status_code == 200
    assert qr.get_json()["is_simulated_demo"] is True
    assert qr.get_json()["upi_uri"].startswith("DEMO-SIMULATED-UPI://")

    # Real user cannot see demo supplier in marketplace
    real_shop_hdr, _ = _register_shop(client, email="realshop@market.com", biz_name="Real Store")
    real_mkt = client.get("/api/marketplace/products", headers=real_shop_hdr).get_json()["products"]
    assert len(real_mkt) == 0
