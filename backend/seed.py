"""Isolated demo workspace seeder for safe recruiter & evaluator exploration."""

from datetime import timedelta
from bson import ObjectId

from backend.auth import hash_password
from backend.services.alert_service import sync_all_alerts
from backend.services.audit_service import log_audit
from backend.utils.serializers import utc_now


DEMO_BUSINESS_SLUG = "stockmaster-demo"
DEMO_ADMIN_EMAIL = "demo@stockmaster.app"
DEMO_VIEWER_EMAIL = "viewer@stockmaster.app"


def ensure_demo_workspace(db, force_reset=False):
    """
    Create (or optionally reset) the isolated demo business workspace.
    Demo data lives under its own business_id and never touches real user workspaces.
    """
    existing_biz = db.businesses.find_one({"slug": DEMO_BUSINESS_SLUG})
    if existing_biz and not force_reset:
        return existing_biz

    now = utc_now()
    if existing_biz and force_reset:
        biz_id = existing_biz["_id"]
        for coll_name in (
            "users",
            "categories",
            "suppliers",
            "products",
            "inventory_transactions",
            "purchase_orders",
            "notifications",
            "audit_logs",
            "settings",
        ):
            db[coll_name].delete_many({"business_id": biz_id})
        db.businesses.delete_one({"_id": biz_id})

    biz_id = ObjectId()
    biz_doc = {
        "_id": biz_id,
        "name": "StockMaster Demo Store",
        "slug": DEMO_BUSINESS_SLUG,
        "industry": "Retail & Wholesale Distribution",
        "currency": "INR",
        "currency_symbol": "₹",
        "email": "operations@stockmaster-demo.app",
        "phone": "+91 98765 43210",
        "address": "42 Commerce Park, Sector 18, Gurugram, Haryana",
        "is_demo": True,
        "sync_version": 1,
        "last_synced_at": now,
        "created_at": now,
        "updated_at": now,
    }
    db.businesses.insert_one(biz_doc)

    # Demo accounts (isolated to DEMO_BUSINESS_SLUG)
    admin_id = ObjectId()
    viewer_id = ObjectId()
    demo_admin = {
        "_id": admin_id,
        "business_id": biz_id,
        "name": "Aarav Mehta (Demo Admin)",
        "email": DEMO_ADMIN_EMAIL,
        "password_hash": hash_password("Demo@1234"),
        "role": "Admin",
        "phone": "+91 98765 43210",
        "is_active": True,
        "is_demo_account": True,
        "created_at": now,
        "updated_at": now,
    }
    demo_viewer = {
        "_id": viewer_id,
        "business_id": biz_id,
        "name": "Riya Sharma (Demo Staff)",
        "email": DEMO_VIEWER_EMAIL,
        "password_hash": hash_password("Viewer@1234"),
        "role": "Employee",
        "phone": "+91 98111 22334",
        "is_active": True,
        "is_demo_account": True,
        "created_at": now,
        "updated_at": now,
    }
    db.users.insert_many([demo_admin, demo_viewer])

    # Default settings
    db.settings.insert_one(
        {
            "business_id": biz_id,
            "low_stock_default": 15,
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

    # Categories
    cat_specs = [
        ("Electronics", "Barcode scanners, POS terminals, smart peripherals and accessories", "#2563eb"),
        ("Office Supplies", "Thermal paper rolls, labels, stationery and filing essentials", "#0d9488"),
        ("Beverages & Pantry", "Packaged coffee, energy drinks and retail pantry staples", "#d97706"),
        ("Packaging", "Corrugated shipping boxes, bubble wrap and packing tapes", "#7c3aed"),
        ("Hardware & Tools", "Shelving brackets, utility cutters and warehouse tools", "#475569"),
    ]
    cat_ids = {}
    for cname, desc, color in cat_specs:
        cid = ObjectId()
        cat_ids[cname] = cid
        db.categories.insert_one(
            {
                "_id": cid,
                "business_id": biz_id,
                "name": cname,
                "name_lower": cname.lower(),
                "description": desc,
                "color": color,
                "created_at": now,
                "updated_at": now,
            }
        )

    # Suppliers
    sup_specs = [
        ("Apex Global Tech", "Vikram Kapoor", "+91 98201 11223", "orders@apexglobaltech.in", "Plot 14, Electronics City, Bengaluru"),
        ("Metro Wholesale Supply", "Neha Verma", "+91 98102 33445", "supply@metrowholesale.in", "B-22 Okhla Industrial Area, New Delhi"),
        ("Horizon Packaging Co.", "Rohan Kulkarni", "+91 97654 88990", "sales@horizonpack.in", "MIDC Chakan Phase II, Pune"),
        ("Summit Beverage Traders", "Ananya Nair", "+91 98450 55667", "dispatch@summittraders.in", "Harbour Link Road, Kochi"),
    ]
    sup_ids = {}
    for sname, contact_person, phone, email, addr in sup_specs:
        sid = ObjectId()
        sup_ids[sname] = sid
        db.suppliers.insert_one(
            {
                "_id": sid,
                "business_id": biz_id,
                "name": sname,
                "contact_person": contact_person,
                "phone": phone,
                "email": email,
                "email_lower": email.lower(),
                "address": addr,
                "status": "active",
                "created_at": now,
                "updated_at": now,
            }
        )

    # Products (includes healthy, low-stock, and out-of-stock SKUs)
    product_specs = [
        ("Wireless 2D Barcode Scanner", "SM-ELC-001", "890100100001", "Electronics", "Apex Global Tech", 2100.0, 3299.0, 42, 12, "Handheld 2.4GHz + USB laser & QR scanner"),
        ("Thermal Receipt Printer 80mm", "SM-ELC-002", "890100100002", "Electronics", "Apex Global Tech", 4200.0, 6490.0, 8, 10, "High-speed USB/LAN POS thermal printer"),
        ("USB-C Docking Hub 8-in-1", "SM-ELC-003", "890100100003", "Electronics", "Apex Global Tech", 1350.0, 2199.0, 27, 10, "Aluminum multiport adapter with HDMI & PD"),
        ("RFID Inventory Handheld Reader", "SM-ELC-004", "890100100004", "Electronics", "Apex Global Tech", 6800.0, 9950.0, 0, 5, "UHF warehouse tag reader with Bluetooth"),
        ("Thermal Label Rolls (50x25mm)", "SM-OFF-001", "890100100005", "Office Supplies", "Metro Wholesale Supply", 140.0, 249.0, 120, 30, "1000 adhesive barcode labels per roll"),
        ("A4 Copier Paper Ream (500 Sheets)", "SM-OFF-002", "890100100006", "Office Supplies", "Metro Wholesale Supply", 220.0, 340.0, 14, 20, "75 GSM multipurpose office paper"),
        ("Permanent Warehouse Markers (Box/12)", "SM-OFF-003", "890100100007", "Office Supplies", "Metro Wholesale Supply", 180.0, 299.0, 56, 15, "Waterproof quick-dry industrial markers"),
        ("Corrugated Box 12x10x8 (Pack/25)", "SM-PKG-001", "890100100008", "Packaging", "Horizon Packaging Co.", 620.0, 950.0, 34, 15, "5-ply heavy-duty e-commerce shipping cartons"),
        ("BOPP Packing Tape 48mm (Pack/6)", "SM-PKG-002", "890100100009", "Packaging", "Horizon Packaging Co.", 240.0, 390.0, 9, 15, "Transparent high-tack carton sealing tape"),
        ("Bubble Wrap Roll 100m", "SM-PKG-003", "890100100010", "Packaging", "Horizon Packaging Co.", 890.0, 1399.0, 19, 8, "Dual-layer protective cushioning wrap"),
        ("Artisan Cold Brew Can 250ml (Case/24)", "SM-BEV-001", "890100100011", "Beverages & Pantry", "Summit Beverage Traders", 1440.0, 2160.0, 22, 10, "Ready-to-drink zero-sugar arabica cold brew"),
        ("Organic Green Tea Sachets (100ct)", "SM-BEV-002", "890100100012", "Beverages & Pantry", "Summit Beverage Traders", 380.0, 599.0, 6, 12, "Individually wrapped antioxidant tea bags"),
        ("Heavy-Duty Utility Cutter", "SM-HRD-001", "890100100013", "Hardware & Tools", "Metro Wholesale Supply", 160.0, 279.0, 48, 15, "Auto-lock stainless steel warehouse knife"),
        ("Steel Pallet Strapping Tensioner", "SM-HRD-002", "890100100014", "Hardware & Tools", "Horizon Packaging Co.", 1950.0, 2890.0, 11, 5, "Manual PET/PP strapping sealer tool"),
    ]

    products_by_sku = {}
    for name, sku, barcode, cat_name, sup_name, p_price, s_price, qty, min_lvl, desc in product_specs:
        pid = ObjectId()
        p_doc = {
            "_id": pid,
            "business_id": biz_id,
            "name": name,
            "sku": sku,
            "sku_upper": sku.upper(),
            "barcode": barcode,
            "category_id": cat_ids[cat_name],
            "category_name": cat_name,
            "supplier_id": sup_ids[sup_name],
            "supplier_name": sup_name,
            "purchase_price": p_price,
            "selling_price": s_price,
            "quantity": qty,
            "min_stock_level": min_lvl,
            "unit": "units",
            "description": desc,
            "status": "active",
            "created_at": now - timedelta(days=10),
            "updated_at": now,
        }
        db.products.insert_one(p_doc)
        products_by_sku[sku] = p_doc

    # Seed realistic inventory transaction history across the last 7 days
    tx_seed = [
        (6, "SM-ELC-001", "stock_in", 30, "Opening warehouse stock", "INIT-001"),
        (5, "SM-OFF-001", "stock_in", 150, "Quarterly label restock", "PO-2026-001"),
        (5, "SM-OFF-001", "stock_out", 30, "Retail floor dispatch", "OUT-101"),
        (4, "SM-PKG-001", "stock_in", 50, "Carton replenishment", "PO-2026-002"),
        (4, "SM-PKG-001", "stock_out", 16, "E-commerce fulfillment batch", "OUT-102"),
        (3, "SM-ELC-002", "stock_out", 6, "POS counter installations", "OUT-103"),
        (2, "SM-BEV-001", "stock_in", 30, "Beverage stock delivery", "PO-2026-003"),
        (2, "SM-BEV-001", "stock_out", 8, "Storefront counter sale", "OUT-104"),
        (1, "SM-ELC-004", "stock_out", 4, "Warehouse team allocation", "OUT-105"),
        (0, "SM-PKG-002", "stock_out", 6, "Morning dispatch packing", "OUT-106"),
    ]
    for days_ago, sku, tx_type, qty, reason, ref in tx_seed:
        prod = products_by_sku[sku]
        tx_time = now - timedelta(days=days_ago, hours=2)
        delta = qty if tx_type == "stock_in" else -qty
        db.inventory_transactions.insert_one(
            {
                "business_id": biz_id,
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
                "purchase_order_id": None,
                "performed_by": {
                    "user_id": admin_id,
                    "name": demo_admin["name"],
                    "email": demo_admin["email"],
                    "role": demo_admin["role"],
                },
                "created_at": tx_time,
            }
        )

    # Purchase Orders (1 received, 1 pending for recruiter testing)
    po_received_id = ObjectId()
    db.purchase_orders.insert_one(
        {
            "_id": po_received_id,
            "business_id": biz_id,
            "po_number": "PO-2026-1001",
            "supplier_id": sup_ids["Metro Wholesale Supply"],
            "supplier_name": "Metro Wholesale Supply",
            "status": "received",
            "notes": "Monthly stationery & label replenishment",
            "items": [
                {
                    "product_id": products_by_sku["SM-OFF-001"]["_id"],
                    "product_name": products_by_sku["SM-OFF-001"]["name"],
                    "sku": "SM-OFF-001",
                    "quantity": 50,
                    "unit_cost": 140.0,
                    "line_total": 7000.0,
                }
            ],
            "total_amount": 7000.0,
            "created_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "received_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "received_at": now - timedelta(days=3),
            "created_at": now - timedelta(days=5),
            "updated_at": now - timedelta(days=3),
        }
    )

    po_pending_id = ObjectId()
    db.purchase_orders.insert_one(
        {
            "_id": po_pending_id,
            "business_id": biz_id,
            "po_number": "PO-2026-1002",
            "supplier_id": sup_ids["Apex Global Tech"],
            "supplier_name": "Apex Global Tech",
            "status": "pending",
            "notes": "Urgent restock for thermal printers and RFID readers",
            "items": [
                {
                    "product_id": products_by_sku["SM-ELC-002"]["_id"],
                    "product_name": products_by_sku["SM-ELC-002"]["name"],
                    "sku": "SM-ELC-002",
                    "quantity": 15,
                    "unit_cost": 4200.0,
                    "line_total": 63000.0,
                },
                {
                    "product_id": products_by_sku["SM-ELC-004"]["_id"],
                    "product_name": products_by_sku["SM-ELC-004"]["name"],
                    "sku": "SM-ELC-004",
                    "quantity": 10,
                    "unit_cost": 6800.0,
                    "line_total": 68000.0,
                },
            ],
            "total_amount": 131000.0,
            "created_by": {"user_id": admin_id, "name": demo_admin["name"]},
            "received_by": None,
            "received_at": None,
            "created_at": now - timedelta(days=1),
            "updated_at": now - timedelta(days=1),
        }
    )

    sync_all_alerts(db, biz_id)
    log_audit(
        db,
        biz_id,
        demo_admin,
        "workspace.seeded",
        "business",
        biz_id,
        "Initialized isolated StockMaster Demo Store workspace",
        {"products_count": len(product_specs), "suppliers_count": len(sup_specs)},
    )
    return biz_doc
