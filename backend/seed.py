"""Isolated demo workspaces seeder for Shopkeeper, Supplier, and Employee exploration."""

from datetime import timedelta
from bson import ObjectId

from backend.auth import hash_password
from backend.services.alert_service import sync_all_alerts
from backend.services.audit_service import log_audit
from backend.utils.serializers import utc_now


DEMO_BUSINESS_SLUG = "stockmaster-demo"
DEMO_SUPPLIER_SLUG = "rajat-beverages-demo"

DEMO_ADMIN_EMAIL = "demo@stockmaster.app"
DEMO_VIEWER_EMAIL = "viewer@stockmaster.app"
DEMO_SUPPLIER_EMAIL = "supplier.demo@stockmaster.app"


def ensure_demo_workspace(db, force_reset=False):
    """
    Create (or optionally reset) both isolated demo workspaces:
    1) Rajat Karyana Store (Shopkeeper + Employee)
    2) Rajat Beverages Distributor (Supplier with 5 beverage listings including Coca-Cola 750ml @ Rs.35)
    Demo data is strictly isolated by is_demo=True and never accesses real business data.
    """
    existing_shop = db.businesses.find_one({"slug": DEMO_BUSINESS_SLUG})
    existing_sup = db.businesses.find_one({"slug": DEMO_SUPPLIER_SLUG})
    if existing_shop and existing_sup and not force_reset:
        return existing_shop

    now = utc_now()
    if force_reset or (existing_shop and not existing_sup) or (existing_sup and not existing_shop):
        for slug in (DEMO_BUSINESS_SLUG, DEMO_SUPPLIER_SLUG):
            biz = db.businesses.find_one({"slug": slug})
            if biz:
                bid = biz["_id"]
                for coll in (
                    "users",
                    "categories",
                    "suppliers",
                    "products",
                    "supplier_products",
                    "inventory_transactions",
                    "purchase_orders",
                    "sales",
                    "expenses",
                    "payment_records",
                    "invitations",
                    "notifications",
                    "audit_logs",
                    "settings",
                ):
                    db[coll].delete_many({"$or": [{"business_id": bid}, {"supplier_business_id": bid}]})
                db.businesses.delete_one({"_id": bid})

    # =====================================================
    # 1. DEMO SUPPLIER: Rajat Beverages Distributor
    # =====================================================
    sup_biz_id = ObjectId()
    sup_biz_doc = {
        "_id": sup_biz_id,
        "name": "Rajat Beverages Distributor",
        "slug": DEMO_SUPPLIER_SLUG,
        "business_type": "supplier",
        "industry": "Wholesale Beverages & FMCG",
        "currency": "INR",
        "currency_symbol": "₹",
        "email": DEMO_SUPPLIER_EMAIL,
        "phone": "+91 98765 11100",
        "address": "Plot 18, Wholesale Market Yard, Sector 12, Gurugram",
        "upi_id": "demo-supplier@simulated.upi",
        "account_holder_name": "Rajat Beverages Distributor (DEMO)",
        "tax_rate": 0.0,
        "onboarding_completed": True,
        "onboarding_steps": {"profile": True, "payment": True, "catalog": True},
        "is_demo": True,
        "sync_version": 1,
        "last_synced_at": now,
        "created_at": now,
        "updated_at": now,
    }
    db.businesses.insert_one(sup_biz_doc)

    sup_user_id = ObjectId()
    sup_user = {
        "_id": sup_user_id,
        "business_id": sup_biz_id,
        "name": "Rajat Aggarwal (Demo Supplier)",
        "email": DEMO_SUPPLIER_EMAIL,
        "password_hash": hash_password("Demo@1234"),
        "role": "Admin",
        "account_label": "Supplier",
        "phone": "+91 98765 11100",
        "is_active": True,
        "is_demo_account": True,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_one(sup_user)
    db.settings.insert_one(
        {
            "business_id": sup_biz_id,
            "low_stock_default": 25,
            "auto_generate_alerts": True,
            "allow_negative_stock": False,
            "barcode_prefix": "8902001",
            "theme": "light",
            "notifications": {
                "low_stock_alerts": True,
                "out_of_stock_alerts": True,
                "pending_po_alerts": True,
                "daily_digest": False,
            },
            "updated_at": now,
        }
    )

    # Supplier Wholesale Product Listings (Section 18 & 19 exact items)
    sup_products = [
        ("Coca-Cola 750ml", "Coca-Cola", "Beverages", "750ml Bottle", "BEV-CC-750", "8901764011001", 35.0, 40.0, 500, 10, "/products/beverages.svg", "Chilled PET bottle wholesale pack from Rajat Beverages Distributor."),
        ("Pepsi 750ml", "Pepsi", "Beverages", "750ml Bottle", "BEV-PP-750", "8901491101002", 34.0, 40.0, 420, 10, "/products/beverages.svg", "Popular 750ml cola bottle for retail karyana counters."),
        ("Sprite 750ml", "Sprite", "Beverages", "750ml Bottle", "BEV-SP-750", "8901764011003", 35.0, 40.0, 380, 10, "/products/beverages.svg", "Clear lemon-lime sparkling beverage 750ml bottle."),
        ("Thums Up 750ml", "Thums Up", "Beverages", "750ml Bottle", "BEV-TU-750", "8901764011004", 36.0, 40.0, 450, 10, "/products/beverages.svg", "Strong sparkling cola 750ml bottle."),
        ("Maaza 600ml", "Maaza", "Beverages", "600ml Bottle", "BEV-MZ-600", "8901764011005", 32.0, 38.0, 360, 12, "/products/beverages.svg", "Alphonso mango fruit drink 600ml bottle."),
        ("Tata Salt 1kg", "Tata", "Groceries & Staples", "1kg Pack", "GRC-TS-001", "8904043901006", 22.0, 28.0, 600, 20, "/products/grocery.svg", "Vacuum evaporated iodized salt 1kg pouch."),
        ("Fortune Sunflower Oil 1L", "Fortune", "Groceries & Staples", "1 Litre Pouch", "GRC-FO-001", "8901317501007", 122.0, 145.0, 240, 10, "/products/grocery.svg", "Refined sunflower cooking oil 1L retail pouch."),
    ]
    sup_prod_map = {}
    for name, brand, cat_name, size_lbl, sku, bc, w_price, mrp, avail, moq, img, desc in sup_products:
        sp_id = ObjectId()
        doc = {
            "_id": sp_id,
            "supplier_business_id": sup_biz_id,
            "supplier_name": sup_biz_doc["name"],
            "name": name,
            "brand": brand,
            "category_name": cat_name,
            "size_label": size_lbl,
            "sku": sku,
            "sku_upper": sku,
            "barcode": bc,
            "wholesale_price": w_price,
            "mrp": mrp,
            "available_quantity": avail,
            "reserved_quantity": 0,
            "min_order_quantity": moq,
            "image_url": img,
            "description": desc,
            "status": "active",
            "created_at": now,
            "updated_at": now,
        }
        db.supplier_products.insert_one(doc)
        sup_prod_map[sku] = doc

    # =====================================================
    # 2. DEMO SHOPKEEPER: Rajat Karyana Store
    # =====================================================
    shop_biz_id = ObjectId()
    shop_biz_doc = {
        "_id": shop_biz_id,
        "name": "Rajat Karyana Store",
        "slug": DEMO_BUSINESS_SLUG,
        "business_type": "shop",
        "industry": "Retail & Karyana Store",
        "currency": "INR",
        "currency_symbol": "₹",
        "email": "operations@rajatkaryana.demo",
        "phone": "+91 98765 43210",
        "address": "Shop 14, Main Market Road, Sector 18, Gurugram",
        "upi_id": "demo-shop@simulated.upi",
        "account_holder_name": "Rajat Karyana Store (DEMO)",
        "tax_rate": 0.0,
        "onboarding_completed": True,
        "onboarding_steps": {"profile": True, "payment": True, "products": True, "sell": True, "bill": True},
        "is_demo": True,
        "sync_version": 1,
        "last_synced_at": now,
        "created_at": now,
        "updated_at": now,
    }
    db.businesses.insert_one(shop_biz_doc)

    admin_id = ObjectId()
    viewer_id = ObjectId()
    demo_admin = {
        "_id": admin_id,
        "business_id": shop_biz_id,
        "name": "Rajat Sharma (Demo Shopkeeper)",
        "email": DEMO_ADMIN_EMAIL,
        "password_hash": hash_password("Demo@1234"),
        "role": "Admin",
        "account_label": "Shopkeeper",
        "phone": "+91 98765 43210",
        "is_active": True,
        "is_demo_account": True,
        "created_at": now,
        "updated_at": now,
    }
    demo_viewer = {
        "_id": viewer_id,
        "business_id": shop_biz_id,
        "name": "Riya Verma (Demo Employee)",
        "email": DEMO_VIEWER_EMAIL,
        "password_hash": hash_password("Viewer@1234"),
        "role": "Employee",
        "account_label": "Employee",
        "phone": "+91 98111 22334",
        "is_active": True,
        "is_demo_account": True,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_many([demo_admin, demo_viewer])

    db.settings.insert_one(
        {
            "business_id": shop_biz_id,
            "low_stock_default": 12,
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
    )

    cat_specs = [
        ("Beverages", "Cold drinks, juices, and packaged refreshments", "#2563eb"),
        ("Groceries & Staples", "Daily karyana essentials, flour, salt, oil, and pulses", "#059669"),
        ("Snacks & Biscuits", "Packaged chips, biscuits, and instant snacks", "#d97706"),
        ("Personal Care", "Soaps, shampoos, and household hygiene essentials", "#7c3aed"),
        ("Office & Supplies", "POS paper rolls, carry bags, and counter supplies", "#475569"),
    ]
    cat_ids = {}
    for cname, desc, color in cat_specs:
        cid = ObjectId()
        cat_ids[cname] = cid
        db.categories.insert_one(
            {
                "_id": cid,
                "business_id": shop_biz_id,
                "name": cname,
                "name_lower": cname.lower(),
                "description": desc,
                "color": color,
                "created_at": now,
                "updated_at": now,
            }
        )

    sup_specs = [
        ("Rajat Beverages Distributor", "Rajat Aggarwal", "+91 98765 11100", DEMO_SUPPLIER_EMAIL, "Plot 18, Wholesale Market Yard, Gurugram"),
        ("Metro FMCG Wholesale", "Neha Kapoor", "+91 98102 33445", "supply@metrofmcg.demo", "B-22 Okhla Industrial Area, New Delhi"),
    ]
    sup_ids = {}
    for sname, contact, phone, email, addr in sup_specs:
        sid = ObjectId()
        sup_ids[sname] = sid
        db.suppliers.insert_one(
            {
                "_id": sid,
                "business_id": shop_biz_id,
                "linked_supplier_business_id": sup_biz_id if sname == "Rajat Beverages Distributor" else None,
                "name": sname,
                "contact_person": contact,
                "phone": phone,
                "email": email,
                "email_lower": email.lower(),
                "address": addr,
                "status": "active",
                "created_at": now,
                "updated_at": now,
            }
        )

    # Shop products (starts with realistic retail stock including Coca-Cola 750ml = 45 bottles post-example-sale, plus low-stock & out-of-stock SKUs)
    product_specs = [
        ("Coca-Cola 750ml", "Coca-Cola", "750ml Bottle", "/products/beverages.svg", "BEV-CC-750", "8901764011001", "Beverages", "Rajat Beverages Distributor", 35.0, 40.0, 45, 15, "bottles"),
        ("Pepsi 750ml", "Pepsi", "750ml Bottle", "/products/beverages.svg", "BEV-PP-750", "8901491101002", "Beverages", "Rajat Beverages Distributor", 34.0, 40.0, 32, 12, "bottles"),
        ("Sprite 750ml", "Sprite", "750ml Bottle", "/products/beverages.svg", "BEV-SP-750", "8901764011003", "Beverages", "Rajat Beverages Distributor", 35.0, 40.0, 9, 12, "bottles"),
        ("Thums Up 750ml", "Thums Up", "750ml Bottle", "/products/beverages.svg", "BEV-TU-750", "8901764011004", "Beverages", "Rajat Beverages Distributor", 36.0, 40.0, 28, 12, "bottles"),
        ("Maaza 600ml", "Maaza", "600ml Bottle", "/products/beverages.svg", "BEV-MZ-600", "8901764011005", "Beverages", "Rajat Beverages Distributor", 32.0, 38.0, 0, 10, "bottles"),
        ("Tata Salt 1kg", "Tata", "1kg Pack", "/products/grocery.svg", "GRC-TS-001", "8904043901006", "Groceries & Staples", "Metro FMCG Wholesale", 22.0, 28.0, 64, 20, "packs"),
        ("Fortune Sunflower Oil 1L", "Fortune", "1L Pouch", "/products/grocery.svg", "GRC-FO-001", "8901317501007", "Groceries & Staples", "Metro FMCG Wholesale", 122.0, 145.0, 18, 10, "pouches"),
        ("Aashirvaad Atta 5kg", "Aashirvaad", "5kg Bag", "/products/grocery.svg", "GRC-AA-005", "8901725101008", "Groceries & Staples", "Metro FMCG Wholesale", 215.0, 255.0, 7, 10, "bags"),
        ("Parle-G Gold Biscuits", "Parle", "250g Pack", "/products/grocery.svg", "SNK-PG-250", "8901719101009", "Snacks & Biscuits", "Metro FMCG Wholesale", 20.0, 25.0, 52, 15, "packs"),
        ("Lay's Classic Salted", "Lay's", "50g Pack", "/products/grocery.svg", "SNK-LY-050", "8901491101010", "Snacks & Biscuits", "Metro FMCG Wholesale", 16.0, 20.0, 8, 15, "packs"),
        ("Dettol Original Soap (Pack/4)", "Dettol", "4 x 125g", "/products/grocery.svg", "PER-DT-004", "8901396101011", "Personal Care", "Metro FMCG Wholesale", 128.0, 160.0, 22, 8, "packs"),
        ("Thermal Receipt Rolls 80mm", "StockMaster", "Roll", "/products/office.svg", "OFF-TR-080", "8901001000012", "Office & Supplies", "Metro FMCG Wholesale", 45.0, 70.0, 30, 10, "rolls"),
    ]
    products_by_sku = {}
    for name, brand, size_lbl, img, sku, bc, cat_name, sup_name, p_price, s_price, qty, min_lvl, unit in product_specs:
        pid = ObjectId()
        p_doc = {
            "_id": pid,
            "business_id": shop_biz_id,
            "name": name,
            "brand": brand,
            "size_label": size_lbl,
            "image_url": img,
            "sku": sku,
            "sku_upper": sku,
            "barcode": bc,
            "category_id": cat_ids[cat_name],
            "category_name": cat_name,
            "supplier_id": sup_ids[sup_name],
            "supplier_name": sup_name,
            "purchase_price": p_price,
            "selling_price": s_price,
            "quantity": qty,
            "min_stock_level": min_lvl,
            "unit": unit,
            "description": f"{brand} {size_lbl}",
            "status": "active",
            "created_at": now - timedelta(days=10),
            "updated_at": now,
        }
        db.products.insert_one(p_doc)
        products_by_sku[sku] = p_doc

    # Seed B2B Order 1: Received Coca-Cola 750ml (50 bottles @ ₹35 = ₹1,750)
    po_received_id = ObjectId()
    db.purchase_orders.insert_one(
        {
            "_id": po_received_id,
            "business_id": shop_biz_id,
            "order_mode": "b2b",
            "shop_name": shop_biz_doc["name"],
            "shop_phone": shop_biz_doc["phone"],
            "delivery_address": shop_biz_doc["address"],
            "po_number": "PO-2026-1001",
            "supplier_business_id": sup_biz_id,
            "supplier_name": sup_biz_doc["name"],
            "supplier_upi_id": sup_biz_doc["upi_id"],
            "supplier_account_holder": sup_biz_doc["account_holder_name"],
            "status": "received",
            "status_history": [
                {"status": "pending", "note": "Order placed by Rajat Karyana Store", "updated_by": demo_admin["name"], "timestamp": now - timedelta(days=2)},
                {"status": "accepted", "note": "Accepted by Rajat Beverages Distributor", "updated_by": sup_user["name"], "timestamp": now - timedelta(days=2, hours=-1)},
                {"status": "dispatched", "note": "Dispatched via delivery van", "updated_by": sup_user["name"], "timestamp": now - timedelta(days=1)},
                {"status": "received", "note": "All 50 bottles received into shop stock", "updated_by": demo_admin["name"], "timestamp": now - timedelta(hours=12)},
            ],
            "payment_method": "upi",
            "payment_status": "paid",
            "payment_reference": "DEMO-UPI-1001",
            "is_simulated_demo": True,
            "notes": "Beverage counter replenishment (50 bottles Coca-Cola 750ml)",
            "items": [
                {
                    "supplier_product_id": sup_prod_map["BEV-CC-750"]["_id"],
                    "product_id": products_by_sku["BEV-CC-750"]["_id"],
                    "product_name": "Coca-Cola 750ml",
                    "brand": "Coca-Cola",
                    "category_name": "Beverages",
                    "size_label": "750ml Bottle",
                    "sku": "BEV-CC-750",
                    "barcode": "8901764011001",
                    "image_url": "/products/beverages.svg",
                    "mrp": 40.0,
                    "quantity": 50,
                    "unit_cost": 35.0,
                    "line_total": 1750.0,
                }
            ],
            "total_amount": 1750.0,
            "created_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "received_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "received_at": now - timedelta(hours=12),
            "created_at": now - timedelta(days=2),
            "updated_at": now - timedelta(hours=12),
        }
    )

    # Seed B2B Order 2: Pending order from Rajat Karyana Store -> Rajat Beverages Distributor
    po_pending_id = ObjectId()
    db.purchase_orders.insert_one(
        {
            "_id": po_pending_id,
            "business_id": shop_biz_id,
            "order_mode": "b2b",
            "shop_name": shop_biz_doc["name"],
            "shop_phone": shop_biz_doc["phone"],
            "delivery_address": shop_biz_doc["address"],
            "po_number": "PO-2026-1002",
            "supplier_business_id": sup_biz_id,
            "supplier_name": sup_biz_doc["name"],
            "supplier_upi_id": sup_biz_doc["upi_id"],
            "supplier_account_holder": sup_biz_doc["account_holder_name"],
            "status": "pending",
            "status_history": [
                {"status": "pending", "note": "Order placed via B2B Marketplace; awaiting supplier confirmation", "updated_by": demo_admin["name"], "timestamp": now - timedelta(hours=2)},
            ],
            "payment_method": "cod",
            "payment_status": "unpaid",
            "payment_reference": "",
            "is_simulated_demo": True,
            "notes": "Restock for Sprite 750ml and Maaza 600ml",
            "items": [
                {
                    "supplier_product_id": sup_prod_map["BEV-SP-750"]["_id"],
                    "product_name": "Sprite 750ml",
                    "brand": "Sprite",
                    "category_name": "Beverages",
                    "size_label": "750ml Bottle",
                    "sku": "BEV-SP-750",
                    "barcode": "8901764011003",
                    "image_url": "/products/beverages.svg",
                    "mrp": 40.0,
                    "quantity": 20,
                    "unit_cost": 35.0,
                    "line_total": 700.0,
                },
                {
                    "supplier_product_id": sup_prod_map["BEV-MZ-600"]["_id"],
                    "product_name": "Maaza 600ml",
                    "brand": "Maaza",
                    "category_name": "Beverages",
                    "size_label": "600ml Bottle",
                    "sku": "BEV-MZ-600",
                    "barcode": "8901764011005",
                    "image_url": "/products/beverages.svg",
                    "mrp": 38.0,
                    "quantity": 24,
                    "unit_cost": 32.0,
                    "line_total": 768.0,
                },
            ],
            "total_amount": 1468.0,
            "created_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "received_by": None,
            "received_at": None,
            "created_at": now - timedelta(hours=2),
            "updated_at": now - timedelta(hours=2),
        }
    )

    # Reserve stock for pending B2B order
    db.supplier_products.update_one({"_id": sup_prod_map["BEV-SP-750"]["_id"]}, {"$inc": {"available_quantity": -20, "reserved_quantity": 20}})
    db.supplier_products.update_one({"_id": sup_prod_map["BEV-MZ-600"]["_id"]}, {"$inc": {"available_quantity": -24, "reserved_quantity": 24}})

    # Seed Customer POS Sale matching Section 18 example: 5 bottles Coca-Cola 750ml @ ₹40 = ₹200 (COGS ₹175, Profit ₹25)
    sale_id = ObjectId()
    coca_prod = products_by_sku["BEV-CC-750"]
    db.sales.insert_one(
        {
            "_id": sale_id,
            "business_id": shop_biz_id,
            "bill_number": "BILL-2026-1001",
            "shop_name": shop_biz_doc["name"],
            "shop_address": shop_biz_doc["address"],
            "shop_phone": shop_biz_doc["phone"],
            "cashier_id": admin_id,
            "cashier_name": demo_admin["name"],
            "customer_name": "Walk-in Customer",
            "customer_phone": "",
            "items": [
                {
                    "product_id": coca_prod["_id"],
                    "name": "Coca-Cola 750ml",
                    "sku": "BEV-CC-750",
                    "barcode": "8901764011001",
                    "size_label": "750ml Bottle",
                    "quantity": 5,
                    "selling_price": 40.0,
                    "cost_price_at_sale": 35.0,
                    "line_total": 200.0,
                    "line_cogs": 175.0,
                    "line_profit": 25.0,
                }
            ],
            "subtotal": 200.0,
            "discount": 0.0,
            "tax_rate": 0.0,
            "tax_amount": 0.0,
            "total_amount": 200.0,
            "total_cogs": 175.0,
            "gross_profit": 25.0,
            "payment_method": "cash",
            "payment_status": "paid_cash",
            "cash_received": 200.0,
            "change_returned": 0.0,
            "payment_reference": "",
            "is_simulated_demo": True,
            "created_at": now - timedelta(hours=1),
        }
    )

    # Seed realistic 7-day transactions
    tx_seed = [
        (5, "GRC-TS-001", "stock_in", 64, "Wholesale delivery", "PO-2026-0990"),
        (4, "SNK-PG-250", "stock_in", 60, "Snack restock", "PO-2026-0992"),
        (3, "SNK-PG-250", "stock_out", 8, "POS Billing Counter", "BILL-2026-0995"),
        (2, "BEV-CC-750", "stock_in", 50, "Received Order PO-2026-1001 (Rajat Beverages Distributor)", "PO-2026-1001"),
        (1, "GRC-FO-001", "stock_out", 4, "POS Billing Counter", "BILL-2026-0998"),
        (0, "BEV-CC-750", "stock_out", 5, "POS Sale BILL-2026-1001", "BILL-2026-1001"),
    ]
    for days_ago, sku, tx_type, qty, reason, ref in tx_seed:
        prod = products_by_sku[sku]
        tx_time = now - timedelta(days=days_ago, hours=1)
        delta = qty if tx_type == "stock_in" else -qty
        db.inventory_transactions.insert_one(
            {
                "business_id": shop_biz_id,
                "product_id": prod["_id"],
                "product_name": prod["name"],
                "product_sku": prod["sku"],
                "type": tx_type,
                "quantity_change": delta,
                "quantity_abs": qty,
                "previous_quantity": max(0, prod["quantity"] - delta),
                "new_quantity": prod["quantity"],
                "unit_cost": prod["purchase_price"],
                "total_value": round(qty * prod["purchase_price"], 2),
                "reason": reason,
                "reference": ref,
                "purchase_order_id": po_received_id if ref == "PO-2026-1001" else None,
                "performed_by": {
                    "user_id": admin_id,
                    "name": demo_admin["name"],
                    "email": demo_admin["email"],
                    "role": demo_admin["role"],
                },
                "created_at": tx_time,
            }
        )

    # Seed sample expense & payment records
    db.expenses.insert_one(
        {
            "_id": ObjectId(),
            "business_id": shop_biz_id,
            "title": "Shop Electricity Bill",
            "category": "Electricity",
            "amount": 1200.0,
            "expense_date": now.strftime("%Y-%m-%d"),
            "notes": "Monthly refrigerator & lighting power bill",
            "recorded_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "created_at": now - timedelta(days=1),
        }
    )
    db.payment_records.insert_many(
        [
            {
                "_id": ObjectId(),
                "business_id": shop_biz_id,
                "counterparty_business_id": sup_biz_id,
                "related_type": "purchase_order",
                "related_id": po_received_id,
                "reference_number": "PO-2026-1001",
                "direction": "outgoing_b2b",
                "method": "upi",
                "amount": 1750.0,
                "status": "confirmed",
                "upi_id": sup_biz_doc["upi_id"],
                "is_simulated_demo": True,
                "note": "Demo B2B payment to Rajat Beverages Distributor",
                "recorded_by": {"user_id": admin_id, "name": demo_admin["name"]},
                "verified_by": {"user_id": sup_user_id, "name": sup_user["name"]},
                "created_at": now - timedelta(days=1),
                "verified_at": now - timedelta(days=1),
            },
            {
                "_id": ObjectId(),
                "business_id": shop_biz_id,
                "counterparty_business_id": None,
                "related_type": "sale",
                "related_id": sale_id,
                "reference_number": "BILL-2026-1001",
                "direction": "incoming_pos",
                "method": "cash",
                "amount": 200.0,
                "status": "confirmed",
                "is_simulated_demo": True,
                "note": "Customer cash bill BILL-2026-1001",
                "recorded_by": {"user_id": admin_id, "name": demo_admin["name"]},
                "verified_by": {"user_id": admin_id, "name": demo_admin["name"]},
                "created_at": now - timedelta(hours=1),
                "verified_at": now - timedelta(hours=1),
            },
        ]
    )

    # Notify supplier about pending order PO-2026-1002
    db.notifications.insert_one(
        {
            "business_id": sup_biz_id,
            "alert_key": f"new_b2b_order:{str(po_pending_id)}",
            "type": "new_b2b_order",
            "severity": "info",
            "title": "New Order PO-2026-1002 from Rajat Karyana Store",
            "message": "2 product(s) ordered totaling ₹1,468.00. Accept or reject in New Orders.",
            "entity_type": "purchase_order",
            "entity_id": str(po_pending_id),
            "is_read": False,
            "is_resolved": False,
            "created_at": now - timedelta(hours=2),
            "updated_at": now - timedelta(hours=2),
        }
    )

    sync_all_alerts(db, shop_biz_id)
    log_audit(
        db,
        shop_biz_id,
        demo_admin,
        "workspace.seeded",
        "business",
        shop_biz_id,
        "Initialized isolated Rajat Karyana Store & Rajat Beverages Distributor demo workspaces",
    )
    return shop_biz_doc
