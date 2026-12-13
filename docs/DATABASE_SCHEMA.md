# StockMaster — MongoDB Atlas Database Schema & Collection Reference

StockMaster uses **MongoDB Atlas** (document-oriented NoSQL cloud database) with **business-level multi-tenant isolation**. Every operational collection stores a `business_id` (`ObjectId`) foreign reference, and every backend query filters strictly by `g.business_id` extracted from the verified JWT payload.

---

## Collection Overview

1. `businesses` — Tenant workspaces (retail shop / warehouse)
2. `users` — Authenticated team accounts (`Admin`, `Manager`, `Employee`)
3. `categories` — Product classification groups
4. `suppliers` — Vendor directory & contact details
5. `products` — Master SKU catalog, pricing, quantities, thresholds, barcodes
6. `inventory_transactions` — Immutable ledger of stock-in, stock-out, and adjustments
7. `purchase_orders` — Multi-line vendor replenishment orders
8. `notifications` — Smart inventory alerts (`low_stock`, `out_of_stock`, `restock_required`, `pending_po`)
9. `audit_logs` — Compliance and user activity trail
10. `settings` — Workspace preferences, notification toggles, and inventory rules

---

## 1. `businesses`
- **Purpose:** Stores each registered business workspace, currency configuration, and `sync_version` counter used for serverless real-time polling.
- **Required Fields:** `_id`, `name`, `slug`, `currency`, `currency_symbol`, `is_demo`, `sync_version`, `created_at`
- **Indexes:** `{ slug: 1 }` (Unique)
- **Relationships:** Referenced by `business_id` in all other 9 collections (1-to-Many).
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000001" },
  "name": "StockMaster Demo Store",
  "slug": "stockmaster-demo",
  "industry": "Retail & Wholesale Distribution",
  "currency": "INR",
  "currency_symbol": "₹",
  "email": "operations@stockmaster-demo.app",
  "phone": "+91 98765 43210",
  "address": "42 Commerce Park, Gurugram",
  "is_demo": true,
  "sync_version": 14,
  "last_synced_at": "2026-12-11T18:00:00Z",
  "created_at": "2026-12-11T17:30:00Z"
}
```

## 2. `users`
- **Purpose:** Stores user credentials (bcrypt-hashed passwords), assigned RBAC role, and active status.
- **Required Fields:** `_id`, `business_id` (`ObjectId`), `name` (`string`), `email` (`string`), `password_hash` (`string`), `role` (`"Admin" | "Manager" | "Employee"`), `is_active` (`boolean`), `created_at` (`datetime`)
- **Indexes:** `{ email: 1 }` (Unique), `{ business_id: 1, role: 1 }`
- **Validation Rules:** Email normalized lowercase RFC regex; password >= 8 chars with upper, lower, digit before bcrypt hashing; `password_hash` stripped by serializer before any API response.
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000002" },
  "business_id": { "$oid": "675a10000000000000000001" },
  "name": "Aarav Mehta (Demo Admin)",
  "email": "demo@stockmaster.app",
  "password_hash": "$2b$12$...",
  "role": "Admin",
  "phone": "+91 98765 43210",
  "is_active": true,
  "is_demo_account": true,
  "created_at": "2026-12-11T17:30:00Z"
}
```

## 3. `categories`
- **Purpose:** Groups products for filtering, reporting, and category-wise valuation.
- **Required Fields:** `_id`, `business_id`, `name`, `name_lower`, `created_at`
- **Indexes:** `{ business_id: 1, name_lower: 1 }` (Unique compound)
- **Validation Rules:** Cannot delete category while any product references its `_id`.
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000010" },
  "business_id": { "$oid": "675a10000000000000000001" },
  "name": "Electronics",
  "name_lower": "electronics",
  "description": "Barcode scanners, POS terminals, and peripherals",
  "color": "#2563eb",
  "created_at": "2026-12-11T17:30:00Z"
}
```

## 4. `suppliers`
- **Purpose:** Stores vendor details, contact channels, and archival status.
- **Required Fields:** `_id`, `business_id`, `name`, `phone`, `email`, `email_lower`, `status` (`"active" | "archived"`)
- **Indexes:** `{ business_id: 1, status: 1 }`, `{ business_id: 1, email_lower: 1 }` (Unique partial where `email_lower > ""`)
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000020" },
  "business_id": { "$oid": "675a10000000000000000001" },
  "name": "Apex Global Tech",
  "contact_person": "Vikram Kapoor",
  "phone": "+91 98201 11223",
  "email": "orders@apexglobaltech.in",
  "email_lower": "orders@apexglobaltech.in",
  "address": "Plot 14, Electronics City, Bengaluru",
  "status": "active"
}
```

## 5. `products`
- **Purpose:** Core catalog tracking SKU, barcode, pricing, available quantity, and minimum stock alert threshold.
- **Required Fields:** `_id`, `business_id`, `name`, `sku`, `sku_upper`, `category_id`, `purchase_price`, `selling_price`, `quantity` (`int >= 0`), `min_stock_level` (`int >= 0`), `status` (`"active" | "archived"`)
- **Indexes:**
  - `{ business_id: 1, sku_upper: 1 }` (Unique)
  - `{ business_id: 1, barcode: 1 }` (Unique partial where `barcode > ""`)
  - `{ business_id: 1, status: 1, category_id: 1 }`
  - `{ business_id: 1, quantity: 1 }`
- **Validation Rules:** `quantity` never allowed below `0` (enforced by atomic `find_one_and_update` predicate `quantity >= requested`).
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000030" },
  "business_id": { "$oid": "675a10000000000000000001" },
  "name": "Wireless 2D Barcode Scanner",
  "sku": "SM-ELC-001",
  "sku_upper": "SM-ELC-001",
  "barcode": "890100100001",
  "category_id": { "$oid": "675a10000000000000000010" },
  "category_name": "Electronics",
  "supplier_id": { "$oid": "675a10000000000000000020" },
  "supplier_name": "Apex Global Tech",
  "purchase_price": 2100.0,
  "selling_price": 3299.0,
  "quantity": 42,
  "min_stock_level": 12,
  "unit": "units",
  "status": "active"
}
```

## 6. `inventory_transactions`
- **Purpose:** Append-only ledger recording every stock-in, stock-out, and adjustment with employee attribution.
- **Required Fields:** `_id`, `business_id`, `product_id`, `type`, `quantity_change`, `previous_quantity`, `new_quantity`, `unit_cost`, `total_value`, `performed_by`, `created_at`
- **Indexes:**
  - `{ business_id: 1, idempotency_key: 1 }` (Unique partial — prevents duplicate submissions)
  - `{ business_id: 1, product_id: 1, created_at: -1 }`
  - `{ business_id: 1, type: 1, created_at: -1 }`
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000040" },
  "business_id": { "$oid": "675a10000000000000000001" },
  "product_id": { "$oid": "675a10000000000000000030" },
  "product_name": "Wireless 2D Barcode Scanner",
  "product_sku": "SM-ELC-001",
  "type": "stock_out",
  "quantity_change": -4,
  "quantity_abs": 4,
  "previous_quantity": 46,
  "new_quantity": 42,
  "unit_cost": 2100.0,
  "total_value": 8400.0,
  "reason": "Retail counter dispatch",
  "reference": "OUT-204",
  "idempotency_key": "stock_out-9e1a2b3c",
  "performed_by": { "user_id": "...", "name": "Aarav Mehta", "role": "Admin" },
  "created_at": "2026-12-11T18:05:00Z"
}
```

## 7. `purchase_orders`
- **Purpose:** Tracks multi-item supplier orders (`pending`, `received`, `cancelled`).
- **Required Fields:** `_id`, `business_id`, `po_number`, `supplier_id`, `status`, `items` (array), `total_amount`, `created_at`
- **Indexes:** `{ business_id: 1, po_number: 1 }` (Unique), `{ business_id: 1, status: 1, created_at: -1 }`, `{ business_id: 1, supplier_id: 1 }`
- **Sample Document:**
```json
{
  "_id": { "$oid": "675a10000000000000000050" },
  "business_id": { "$oid": "675a10000000000000000001" },
  "po_number": "PO-2026-1002",
  "supplier_id": { "$oid": "675a10000000000000000020" },
  "supplier_name": "Apex Global Tech",
  "status": "pending",
  "items": [
    { "product_id": "...", "product_name": "Thermal Receipt Printer 80mm", "sku": "SM-ELC-002", "quantity": 15, "unit_cost": 4200.0, "line_total": 63000.0 }
  ],
  "total_amount": 63000.0
}
```

## 8. `notifications`
- **Purpose:** Smart alerts automatically maintained whenever stock levels or purchase order statuses change.
- **Required Fields:** `_id`, `business_id`, `alert_key`, `type`, `severity`, `title`, `message`, `is_read`, `is_resolved`
- **Indexes:** `{ business_id: 1, is_read: 1, created_at: -1 }`, `{ business_id: 1, alert_key: 1 }`

## 9. `audit_logs`
- **Purpose:** Immutable compliance trail of all CRUD, inventory, auth, and settings events.
- **Required Fields:** `_id`, `business_id`, `user_id`, `user_name`, `action`, `entity_type`, `entity_id`, `summary`, `created_at`
- **Indexes:** `{ business_id: 1, created_at: -1 }`, `{ business_id: 1, entity_type: 1, entity_id: 1 }`

## 10. `settings`
- **Purpose:** Per-business preferences (theme, alert toggles, default minimum stock threshold, barcode prefix).
- **Required Fields:** `business_id`, `low_stock_default`, `auto_generate_alerts`, `allow_negative_stock`, `theme`, `notifications`
- **Indexes:** `{ business_id: 1 }` (Unique)

## 11. `supplier_products` (B2B Wholesale Listings)
- **Purpose:** Wholesale product catalog published by registered Supplier businesses (`business_type: "supplier"`).
- **Indexes:** `{ supplier_business_id: 1, sku_upper: 1 }` (Unique), `{ status: 1, category_name: 1 }`
- **Key Fields:** `supplier_business_id`, `supplier_name`, `name`, `brand`, `category_name`, `size_label`, `sku`, `barcode`, `wholesale_price`, `mrp`, `available_quantity`, `reserved_quantity`, `min_order_quantity`, `image_url`, `status`.

## 12. `sales` (POS Customer Bills)
- **Purpose:** Immutable record of walk-in customer POS sales and printable receipts, freezing historical selling price and cost price at sale time.
- **Indexes:** `{ business_id: 1, bill_number: 1 }` (Unique), `{ business_id: 1, idempotency_key: 1 }` (Unique partial), `{ business_id: 1, created_at: -1 }`
- **Key Fields:** `business_id`, `bill_number`, `cashier_id`, `cashier_name`, `customer_name`, `customer_phone`, `items[]` (`product_id`, `quantity`, `selling_price`, `cost_price_at_sale`, `line_total`, `line_cogs`, `line_profit`), `subtotal`, `discount`, `tax_rate`, `tax_amount`, `total_amount`, `total_cogs`, `gross_profit`, `payment_method`, `payment_status`, `cash_received`, `change_returned`.

## 13. `expenses`
- **Purpose:** Records shop operating costs (`Electricity`, `Shop Rent`, `Transportation`, `Employee Salary`, `Maintenance`, `Other`) for Net Profit calculation.
- **Indexes:** `{ business_id: 1, expense_date: -1 }`

## 14. `payment_records`
- **Purpose:** Tracks incoming POS receipts and outgoing B2B supplier payments (never holds platform funds; distinguishes submitted vs manually verified payments).
- **Indexes:** `{ business_id: 1, created_at: -1 }`, `{ counterparty_business_id: 1, created_at: -1 }`

## 15. `invitations`
- **Purpose:** Stores owner-issued employee invite codes (`SM-XXXXXX`) with status (`pending`, `accepted`, `revoked`).
- **Indexes:** `{ invite_code: 1 }` (Unique), `{ business_id: 1, status: 1 }`

---

*(Note: `businesses` also stores `business_type: "shop" | "supplier"`, `upi_id`, `account_holder_name`, `tax_rate`, and `onboarding_completed`; `purchase_orders` stores `order_mode: "b2b" | "manual"`, `supplier_business_id`, `status_history[]`, and `payment_status`.)*
