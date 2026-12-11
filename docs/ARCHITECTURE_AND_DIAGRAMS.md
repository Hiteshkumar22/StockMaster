# StockMaster — Architecture & System Diagrams

This document presents all 13 architecture, data-flow, schema, and workflow diagrams matching the actual StockMaster implementation.

---

## 1. System Architecture Diagram

```mermaid
flowchart LR
    U[Browser / Mobile / Scanner] -->|HTTPS Static + SPA| VCDN[Vercel Edge CDN\nfrontend/dist]
    U -->|/api/* JSON REST| VAPI[Vercel Python Serverless\napi/index.py -> Flask]
    VAPI -->|PyMongo TLS Pool| ATLAS[(MongoDB Atlas M0\n10 Collections)]
```

**Step-by-Step Explanation:**
1. The user loads the React + Vite Single Page Application from Vercel's global CDN.
2. Every user action sends an HTTPS JSON `fetch` request with a `Bearer <JWT>` header to `/api/*`.
3. `vercel.json` rewrites `/api/*` requests to `api/index.py`, which invokes the Flask WSGI `app`.
4. Flask validates input, verifies JWT & RBAC roles, runs atomic MongoDB Atlas queries/transactions, and returns JSON.

---

## 2. Frontend Architecture

```mermaid
flowchart TD
    Main[main.jsx] --> App[App.jsx Router]
    App --> Ctx[ThemeProvider + ToastProvider + AuthProvider + SyncProvider]
    Ctx --> Pub[LandingPage / LoginPage / RegisterPage]
    Ctx --> Guard[ProtectedRoute]
    Guard --> Shell[AppLayout: Sidebar + Topbar + NotificationPanel]
    Shell --> Pages[11 Authenticated Pages]
    Pages --> Hooks[useDebounce / usePolling / useConfirm]
    Pages --> Api[services/api.js + utils/pdfExport.js]
```

**Step-by-Step Explanation:**
- Context providers wrap the app so theme, authentication state, toast queue, and live sync version are globally accessible.
- `ProtectedRoute` prevents unauthenticated access before mounting `AppLayout`.
- Reusable components (`Modal`, `ConfirmDialog`, `Pagination`, `TableSkeleton`, `BarcodeView`, SVG Charts) keep pages clean and DRY.

---

## 3. Backend Architecture

```mermaid
flowchart TD
    Entry[api/index.py / backend/app.py] --> CORS[Flask-CORS & Error Handlers]
    CORS --> BP[11 Modular Blueprints]
    BP --> Auth[auth.py: bcrypt + PyJWT + RBAC]
    BP --> Val[utils/validators.py: Sanitization + NoSQL Guard]
    BP --> Svc[services/: inventory_service, alert_service, audit_service]
    Svc --> DB[database.py: MongoClient Pool + Indexes + Transactions]
```

**Step-by-Step Explanation:**
- Every route blueprint handles HTTP parsing and delegates multi-step business logic (stock movement, alert evaluation, audit logging) to `backend/services/`.
- `ApiError` exceptions bubble cleanly to centralized Flask error handlers, preventing stack-trace leakage.

---

## 4. Database Schema Diagram (Entity Relationships)

```mermaid
erDiagram
    BUSINESSES ||--o{ USERS : "has"
    BUSINESSES ||--o{ CATEGORIES : "owns"
    BUSINESSES ||--o{ SUPPLIERS : "owns"
    BUSINESSES ||--o{ PRODUCTS : "owns"
    BUSINESSES ||--|| SETTINGS : "configures"
    CATEGORIES ||--o{ PRODUCTS : "classifies"
    SUPPLIERS ||--o{ PRODUCTS : "supplies"
    SUPPLIERS ||--o{ PURCHASE_ORDERS : "receives"
    PRODUCTS ||--o{ INVENTORY_TRANSACTIONS : "tracks"
    PURCHASE_ORDERS ||--o{ INVENTORY_TRANSACTIONS : "generates"
    PRODUCTS ||--o{ NOTIFICATIONS : "triggers"
    USERS ||--o{ AUDIT_LOGS : "performs"
```

**Step-by-Step Explanation:**
- Every tenant-owned collection carries `business_id` (`ObjectId`) as its isolation boundary.
- `products` links to `categories` and `suppliers` by ID while storing denormalized names (`category_name`, `supplier_name`) for fast single-query reads and search.

---

## 5. Use Case Diagram

```mermaid
flowchart LR
    Admin((Admin))
    Manager((Manager))
    Employee((Employee))

    Admin --> UC1[Manage Team & RBAC]
    Admin --> UC2[Business Settings & Permanent Delete]
    Admin --> Manager
    Manager --> UC3[CRUD Products, Categories, Suppliers]
    Manager --> UC4[Create/Receive/Cancel Purchase Orders]
    Manager --> UC5[Stock Audit Adjustments]
    Manager --> Employee
    Employee --> UC6[View Dashboard, Alerts, Reports & Export]
    Employee --> UC7[Stock-In, Stock-Out & Barcode Lookup]
```

**Step-by-Step Explanation:**
- Roles inherit operationally from `Employee -> Manager -> Admin`, enforced directly on Flask endpoints via `@require_roles(...)`.

---

## 6. DFD Level 0 (Context Diagram)

```mermaid
flowchart LR
    User[Business Staff / Admin] -->|Credentials, SKU, Stock Qty, PO| SM((StockMaster System))
    SM -->|Dashboards, Alerts, Barcodes, CSV/PDF Reports| User
    Scanner[Barcode Scanner] -->|Code128 / SKU Input| SM
```

---

## 7. DFD Level 1 (Core Processes)

```mermaid
flowchart TD
    U[Authenticated User] -->|1.0 Auth Request| P1[1.0 Auth & RBAC]
    P1 -->|Users| D1[(users / businesses)]
    U -->|2.0 Product/Cat/Supplier| P2[2.0 Catalog Mgmt]
    P2 <--> D2[(products / categories / suppliers)]
    U -->|3.0 Stock In/Out/Adjust| P3[3.0 Atomic Inventory Engine]
    P3 <--> D2
    P3 -->|Write Ledger| D3[(inventory_transactions)]
    P3 -->|Sync Alerts| P4[4.0 Smart Alert Engine]
    P4 <--> D4[(notifications)]
    U -->|5.0 Create/Receive PO| P5[5.0 Purchase Order Engine]
    P5 --> P3
    P3 -->|Log| D5[(audit_logs)]
    U -->|6.0 Generate Report| P6[6.0 Analytics & Export]
    D2 --> P6
    D3 --> P6
```

---

## 8. Authentication Workflow

```mermaid
sequenceDiagram
    participant C as React Client
    participant F as Flask /api/auth
    participant M as MongoDB Atlas

    C->>F: POST /api/auth/login (email, password)
    F->>M: find_one({email})
    M-->>F: user doc (bcrypt password_hash)
    F->>F: bcrypt.checkpw(password, hash)
    F->>M: insert audit_logs (auth.login)
    F-->>C: 200 OK { token (HS256 JWT), user, business }
    C->>C: Store JWT in localStorage & set AuthContext
    C->>F: GET /api/dashboard (Authorization: Bearer JWT)
    F->>F: Verify JWT signature + exp + active user
    F-->>C: 200 OK Dashboard Data
```

---

## 9. Inventory Management Workflow (Atomic & Concurrency-Safe)

```mermaid
sequenceDiagram
    participant UI as InventoryPage
    participant API as Flask inventory_service
    participant DB as MongoDB Atlas

    UI->>API: POST /api/inventory/stock-out (product_id, qty, idempotency_key)
    API->>DB: Check existing idempotency_key
    alt Duplicate key found
        API-->>UI: 409 DUPLICATE_TRANSACTION
    else Unique request
        API->>DB: Start Transaction -> find_one_and_update({quantity: {$gte: qty}}, {$inc: {quantity: -qty}})
        alt Insufficient stock
            API-->>UI: 409 INSUFFICIENT_STOCK (Rollback)
        else Updated
            API->>DB: Insert inventory_transactions + sync notifications + insert audit_logs + inc sync_version
            API-->>UI: 201 Created { transaction, product }
            UI->>UI: notifyMutation() refreshes Dashboard & Alerts
        end
    end
```

---

## 10. API Request-Response Workflow

```mermaid
flowchart LR
    Req[HTTP Request] --> R1[reject_nosql_operators]
    R1 --> R2[@require_auth JWT Verify]
    R2 --> R3[@require_roles RBAC Check]
    R3 --> R4[Field Validators & ObjectId Parse]
    R4 --> R5[Service / PyMongo Execution]
    R5 --> R6[serialize_doc Strips password_hash]
    R6 --> Res[JSON Response + HTTP Status Code]
```

---

## 11. Deployment Architecture

```mermaid
flowchart TB
    Dev[Developer Git Push] --> GH[GitHub Repository]
    GH -->|Auto Build| Vercel[Vercel Platform]
    Vercel --> Static[Static Assets CDN: frontend/dist]
    Vercel --> Fn[Serverless Python Function: api/index.py]
    Fn -->|TLS + RetryWrites| Atlas[(MongoDB Atlas M0 Cluster)]
```

---

## 12. React Component Hierarchy

```mermaid
flowchart TD
    App --> AppLayout
    AppLayout --> Sidebar
    AppLayout --> Topbar[Topbar + Sync Pill + Theme Toggle + NotificationPanel]
    AppLayout --> PageContent
    PageContent --> DashboardPage[DashboardPage: KPIs + BarChart + DonutChart + Tables]
    PageContent --> ProductsPage[ProductsPage: Toolbar + Table + Modal + BarcodeView]
    PageContent --> InventoryPage[InventoryPage: Valuation + Stock Modal + Ledger]
    PageContent --> ReportsPage[ReportsPage: Filters + Charts + CSV/PDF/Print]
```

---

## 13. Data Flow Between React, Flask & MongoDB

1. **User Interaction:** User submits a form or scans a barcode in React.
2. **State & API Call:** React validates inputs, generates a unique `idempotency_key` (for stock ops), and invokes `apiRequest()` via Fetch API.
3. **Flask Processing:** Flask verifies JWT, filters by `g.business_id`, validates payload, executes atomic MongoDB operations, updates smart alerts & audit logs, and increments `businesses.sync_version`.
4. **Automatic UI Sync:** React updates UI immediately via `SyncContext.notifyMutation()` and displays a Toast confirmation; other open tabs pick up the incremented `sync_version` on their next 8-second poll.
