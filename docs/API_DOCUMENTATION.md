# StockMaster — REST API Documentation

Base URL (Local): `http://127.0.0.1:5000`  
Base URL (Vercel Production): `https://<your-deployment>.vercel.app`  
Authentication Header: `Authorization: Bearer <jwt_token>`  
Content Type: `application/json`

---

## Health & Sync

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns API status and MongoDB Atlas connectivity (`connected` / `unreachable`). |
| `GET` | `/api/dashboard/sync-state` | Any User | Lightweight polling payload returning `sync_version`, `unread_alerts`, `active_alerts`. |

## Authentication & Team (`/api/auth`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Registers a new business workspace and its Admin user (`201`). |
| `POST` | `/api/auth/login` | Public | Verifies credentials via bcrypt and returns JWT + user + business (`200`). |
| `POST` | `/api/auth/demo-login` | Public | Signs into isolated `StockMaster Demo Store` (`mode: "admin" \| "viewer"`). |
| `POST` | `/api/auth/logout` | Any User | Records logout audit event (`200`). |
| `GET` | `/api/auth/me` | Any User | Returns active user, business profile, and settings. |
| `PUT` | `/api/auth/profile` | Any User | Updates authenticated user's name and phone. |
| `POST` | `/api/auth/change-password` | Any User | Verifies current password and updates hash (blocked on shared demo accounts). |
| `GET` | `/api/auth/users` | Admin, Manager | Lists team members in the current business. |
| `POST` | `/api/auth/users` | Admin | Creates a new team member with assigned role (`201`). |
| `PATCH` | `/api/auth/users/:id` | Admin | Updates team member role or active flag. |
| `POST` | `/api/auth/reset-demo` | Admin (Demo) | Resets the isolated demo business to clean initial state. |

## Dashboard (`/api/dashboard`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard` | Any User | Aggregates live KPIs, 7-day movement chart, stock health donut, low-stock list, recent transactions, and audit activity from MongoDB. |

## Products (`/api/products`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | Any User | Lists products (`search`, `category_id`, `supplier_id`, `status`, `stock_state`, `sort_by`, `sort_dir`, `page`, `limit`). |
| `GET` | `/api/products/barcode/:code` | Any User | Looks up product by exact `barcode` or `SKU`. |
| `GET` | `/api/products/:id` | Any User | Returns product detail and recent 15 transactions. |
| `POST` | `/api/products` | Admin, Manager | Creates a product (`201`). Auto-generates unique barcode if omitted. |
| `PUT` / `PATCH` | `/api/products/:id` | Admin, Manager | Updates product attributes and re-syncs alerts. |
| `DELETE` | `/api/products/:id` | Admin, Manager | Archives product (`?permanent=true` allowed for Admin only when zero transactions exist). |

## Inventory (`/api/inventory`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/inventory/stock-in` | Any User | Credits inventory atomically (`201`). Enforces `idempotency_key`. |
| `POST` | `/api/inventory/stock-out` | Any User | Deducts inventory atomically (`201`). Returns `409 INSUFFICIENT_STOCK` if stock would drop below 0. |
| `POST` | `/api/inventory/adjust` | Admin, Manager | Adjusts stock (`adjustment_add`, `adjustment_sub`, `adjustment_set`). |
| `GET` | `/api/inventory/transactions` | Any User | Paginated, searchable movement ledger. |
| `GET` | `/api/inventory/valuation` | Any User | Returns total cost valuation, retail valuation, and potential profit margin. |

## Categories (`/api/categories`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/categories` | Any User | Lists categories with live `product_count`, `total_units`, and `total_value`. |
| `GET` | `/api/categories/:id` | Any User | Returns category detail and assigned products. |
| `POST` | `/api/categories` | Admin, Manager | Creates category (`201`). |
| `PUT` / `PATCH` | `/api/categories/:id` | Admin, Manager | Updates category and propagates name to linked products. |
| `DELETE` | `/api/categories/:id` | Admin, Manager | Safely deletes category only if 0 products reference it (`409 CATEGORY_IN_USE` otherwise). |

## Suppliers (`/api/suppliers`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/suppliers` | Any User | Lists suppliers with product counts and PO spend. |
| `GET` | `/api/suppliers/:id` | Any User | Returns supplier profile, supplied products, POs, and transactions. |
| `POST` | `/api/suppliers` | Admin, Manager | Creates supplier (`201`). |
| `PUT` / `PATCH` | `/api/suppliers/:id` | Admin, Manager | Updates supplier and syncs product `supplier_name`. |
| `DELETE` | `/api/suppliers/:id` | Admin, Manager | Archives supplier cleanly without breaking historical references. |

## Purchase Orders (`/api/purchase-orders`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/purchase-orders` | Any User | Lists POs filtered by `status` (`pending`, `received`, `cancelled`) and `search`. |
| `GET` | `/api/purchase-orders/:id` | Any User | Returns full PO details and line items. |
| `POST` | `/api/purchase-orders` | Admin, Manager | Creates multi-line PO (`201`) and computes server-side `total_amount`. |
| `POST` | `/api/purchase-orders/:id/receive` | Admin, Manager | Atomically transitions `pending -> received` and credits stock for all items (`409` if already received). |
| `POST` | `/api/purchase-orders/:id/cancel` | Admin, Manager | Cancels a `pending` PO (`409` if already received/cancelled). |

## Alerts, Reports, Audit Logs & Settings

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/alerts` | Any User | Lists smart alerts (`out_of_stock`, `low_stock`, `restock_required`, `pending_po`). |
| `POST` | `/api/alerts/:id/read` | Any User | Marks one alert read. |
| `POST` | `/api/alerts/read-all` | Any User | Marks all alerts read. |
| `POST` | `/api/alerts/refresh` | Any User | Re-evaluates all product and PO alert rules. |
| `GET` | `/api/reports` | Any User | Generates structured JSON for all 9 report types (`?type=...&start_date=...&end_date=...&category_id=...`). |
| `GET` | `/api/reports/export/csv` | Any User | Streams UTF-8 CSV download for the selected report. |
| `GET` | `/api/audit-logs` | Any User | Paginated audit trail filtered by `entity_type` and `search`. |
| `GET` | `/api/settings` | Any User | Fetches business profile and workspace settings. |
| `PUT` | `/api/settings/business` | Admin | Updates business name, industry, currency, contact info. |
| `PUT` | `/api/settings/payment` | Admin | Updates merchant UPI ID, payee name, and default POS tax % (audited). |
| `PUT` | `/api/settings/preferences` | Any User | Updates theme & notification toggles (Admin/Manager can also update inventory thresholds). |

## B2B Marketplace, Supplier Portal, POS & Finance

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/invitations` | Admin | Creates an employee invite code (`SM-XXXXXX`). |
| `POST` | `/api/auth/join-shop` | Public | Employee joins an existing business via authorized invite code. |
| `GET` | `/api/marketplace/products` | Any User | Lists active wholesale listings from registered suppliers (demo-isolated). |
| `GET` | `/api/supplier-portal/dashboard` | Supplier | Supplier KPIs, order status counts, and buyer summary. |
| `GET`/`POST` | `/api/supplier-portal/products` | Supplier | Lists or publishes wholesale products in Supplier catalog. |
| `PUT` | `/api/supplier-portal/products/:id` | Supplier | Updates wholesale price, available stock, or MOQ. |
| `GET` | `/api/purchase-orders/supplier` | Supplier | Lists incoming shopkeeper B2B orders. |
| `POST` | `/api/purchase-orders/b2b` | Shop Admin/Mgr | Places B2B marketplace order, splits by supplier, reserves stock, and notifies suppliers. |
| `POST` | `/api/purchase-orders/:id/supplier-action` | Supplier | Progresses order (`accepted`, `rejected`, `packed`, `dispatched`, `delivered`). |
| `GET` | `/api/purchase-orders/:id/upi-qr` | Shopkeeper | Generates direct-to-supplier UPI URI (simulated in demo mode). |
| `POST` | `/api/purchase-orders/:id/submit-payment` | Shop Admin/Mgr | Submits payment reference (`payment_submitted`) for supplier verification. |
| `POST` | `/api/purchase-orders/:id/confirm-payment` | Supplier | Supplier manually confirms payment receipt (`paid`). |
| `POST` | `/api/pos/upi-qr-payload` | Shop User | Generates direct-to-shop UPI QR payload (simulated in demo mode). |
| `POST` | `/api/pos/sales` | Shop User | Completes POS sale, deducts stock atomically, freezes COGS/price, returns bill. |
| `GET` | `/api/pos/sales` & `/:id` | Shop User | Lists/fetches completed customer bills for safe read-only reprinting. |
| `GET` | `/api/finance/summary` | Shop Admin/Mgr | Calculates Today/Weekly/Monthly Sales, COGS, Gross Profit, Expenses & Net Profit. |
| `GET`/`POST`/`DELETE` | `/api/finance/expenses` | Shop Admin/Mgr | Records and manages shop operating expenses. |
| `GET` | `/api/finance/payments` | Any User | Lists incoming POS and outgoing B2B payment records. |
| `POST` | `/api/products/bulk-import` | Shop Admin/Mgr | Imports up to 100 products safely per batch. |
