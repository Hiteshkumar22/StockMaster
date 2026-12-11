# StockMaster – Real-Time Inventory Management System

**StockMaster – Real-Time Inventory Management System | HTML, CSS, JavaScript, React.js, Python Flask, MongoDB, REST APIs**

A full-stack, multi-tenant cloud inventory management platform built for retail stores, supermarkets, wholesalers, and warehouses. StockMaster tracks product catalogs, atomic stock movements, supplier purchase orders, barcodes, smart restock alerts, audit trails, and downloadable CSV/PDF reports backed by **MongoDB Atlas**.

---

## Key Features

- **Professional Landing Page & Dark/Light Mode:** Clean commercial UI built with custom CSS variables, Flexbox, CSS Grid, responsive sidebar navigation, skeleton loaders, toast notifications, and confirmation dialogs.
- **Authentication & Backend-Enforced RBAC:** `bcrypt` password hashing, signed `HS256` JWT sessions, protected React routes, and `Admin` / `Manager` / `Employee` permissions enforced on Flask endpoints.
- **Isolated Demo Sandbox:** One-click Demo Admin and Demo Staff sign-in scoped to an isolated `StockMaster Demo Store` workspace with one-click reset.
- **Live Dashboard & Interactive SVG Charts:** Real-time KPIs, 7-day Stock-In vs Stock-Out bar chart, Stock Health donut chart, low-stock watchlist, and audit feed computed directly from MongoDB.
- **Product, Category & Supplier Management:** Full CRUD, archival/restore, search, multi-filter, sorting, pagination, safe category deletion checks, and supplier product/PO history.
- **Atomic Inventory Engine:** Stock-in, stock-out, and reconciliation adjustments with atomic conditional MongoDB updates (`quantity >= requested`), multi-document ACID transactions (on Atlas replica set), and `idempotency_key` duplicate prevention.
- **Purchase Order Lifecycle:** Multi-product PO creation, pending/received/cancelled tracking, and atomic compare-and-swap receipt that prevents double-crediting stock.
- **Smart Inventory Alerts:** Auto-generated `out_of_stock`, `low_stock`, `restock_required`, and `pending_po` notifications surfaced in the topbar drawer and Alerts Center.
- **Barcode Center:** Code128 SVG label generation (`JsBarcode`), printable labels, USB keyboard-wedge scanner & manual lookup, plus quick stock-in/out actions.
- **9 Report Modes + CSV / PDF / Print Export:** Inventory, Product, Stock-In, Stock-Out, Supplier, Low-Stock, Valuation, Date-Wise, and Category-Wise reports with date-range filters.
- **Serverless-Compatible Real-Time Sync:** Immediate UI refresh after mutations plus visibility-aware 8-second polling (`GET /api/dashboard/sync-state`).

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, Custom CSS3, JavaScript (ES6+), React 18, React Router DOM, Vite, Lucide React, JsBarcode, jsPDF |
| **Backend** | Python 3.10+, Flask 3, Flask-Cors, PyJWT, bcrypt, python-dotenv |
| **Database** | MongoDB Atlas (PyMongo 4.8 + dnspython) |
| **Testing** | Pytest, Mongomock, Selenium / Browser Verification |
| **Hosting** | GitHub + Vercel (Unified Frontend Static Build + Python Serverless API) |

---

## Project Structure

```text
StockMaster/
├── api/
│   ├── index.py                  # Vercel serverless WSGI entrypoint
│   └── requirements.txt
├── backend/
│   ├── app.py                    # Flask app factory, CORS, error handlers
│   ├── config.py                 # Env configuration
│   ├── database.py               # MongoClient pool, indexes, transaction helper
│   ├── auth.py                   # bcrypt, JWT, RBAC decorators
│   ├── seed.py                   # Isolated demo workspace seeder
│   ├── routes/                   # 11 modular REST blueprints
│   ├── services/                 # Inventory, alerts, and audit services
│   └── utils/                    # Input sanitization, NoSQL guard, serializers
├── frontend/
│   ├── src/
│   │   ├── components/           # Reusable UI, SVG charts, layout, barcode view
│   │   ├── context/              # AuthContext, SyncContext, ThemeContext, ToastContext
│   │   ├── hooks/                # useDebounce, usePolling, useConfirm
│   │   ├── pages/                # Landing, Auth, and all 11 authenticated modules
│   │   ├── services/             # Fetch API wrapper
│   │   ├── styles/               # Custom CSS design system (Light & Dark)
│   │   └── utils/                # Formatters, validators, jsPDF exporter
│   ├── package.json
│   └── vite.config.js
├── tests/                        # Automated Pytest suite
├── docs/                         # Schema, API, Architecture, Deployment, Interview, Learning PDF
├── .env.example
├── vercel.json
└── requirements.txt
```

---

## Local Setup & Installation

### 1. Clone & Configure Environment
```bash
git clone https://github.com/<your-username>/stockmaster.git
cd stockmaster
copy .env.example .env
```
Edit `.env` and add your MongoDB Atlas `MONGO_URI` and a strong `JWT_SECRET`.

### 2. Run Flask Backend
```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m backend.app
```
Backend runs on `http://127.0.0.1:5000` (health check: `/api/health`).

### 3. Run React Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173` and proxies `/api/*` requests to Flask via `vite.config.js`.

### 4. Run Automated Tests
```bash
pytest -v
```

---

## Documentation Index

- [Database Schema](docs/DATABASE_SCHEMA.md)
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Architecture & 13 Diagrams](docs/ARCHITECTURE_AND_DIAGRAMS.md)
- [Deployment & Troubleshooting Guide](docs/DEPLOYMENT_GUIDE.md)
- [Interview & Resume Guide](docs/INTERVIEW_AND_RESUME_GUIDE.md)
- [Complete Learning & Interview Preparation Guide (PDF)](docs/StockMaster%20%E2%80%93%20Complete%20Project%20Learning%20and%20Interview%20Preparation%20Guide.pdf)

---

## Verified Screenshots

| View | Preview |
| :--- | :--- |
| Landing Page | ![Landing Page](docs/screenshots/landing.png) |
| Live Dashboard | ![Dashboard](docs/screenshots/dashboard.png) |
| Product Catalog | ![Products](docs/screenshots/products.png) |
| Mobile Responsive | ![Mobile Dashboard](docs/screenshots/mobile_dashboard.png) |

---

## Future Enhancements

- Multi-warehouse transfer tracking across branch locations
- Automated scheduled email/WhatsApp supplier reorder alerts
- Camera-based WebAssembly barcode scanning on HTTPS mobile devices
- Batch CSV/Excel product import wizard with dry-run validation
