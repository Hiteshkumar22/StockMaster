# StockMaster – Smart Retail Management & POS System

**StockMaster – Smart Retail Management & POS System | HTML, CSS, JavaScript, React.js, Python Flask, MongoDB, REST APIs**

A full-stack, multi-tenant retail management, B2B wholesale marketplace, and POS billing platform connecting **Suppliers / Distributors**, **Shopkeepers**, and **Shop Employees**—backed by **Python Flask** and **MongoDB Atlas**.

---

## Core Retail Workflow

1. **Supplier Lists Wholesale Stock:** Distributors publish products, wholesale prices, available stock, and MOQ.
2. **Shopkeeper Buys via B2B Marketplace:** Shopkeepers filter suppliers, add items to cart (auto-split by supplier), and place live orders.
3. **Supplier Fulfills & Dispatches:** Suppliers accept/reject, pack, dispatch, and manually verify direct UPI/bank payments.
4. **Shopkeeper Receives Delivery:** Confirming delivery increases shop stock atomically and updates Weighted Average Cost.
5. **Fast POS Billing & Direct Customer Payment:** Cash, dynamic shop UPI QR (`qrcode`), or external card terminal—plus 58mm/80mm/A4 printable bills.
6. **Real-Time Stock, COGS & Profit Analytics:** Automatic stock deduction, Gross Profit, Expenses, Estimated Net Profit, and Low-Stock Alerts.

---

## Key Features

- **Three Clear Account Portals:** Dedicated **Shopkeeper**, **Supplier**, and invite-only **Shop Employee** experiences (walk-in customers never need accounts).
- **Direct Merchant Payments:** UPI QR codes pay directly to the respective Shopkeeper or Supplier UPI ID—never to a central platform account.
- **5-Step Setup Wizard, Bilingual EN/HI & Help Center:** Non-technical terminology, page-level step guides, and interactive tutorials.
- **Isolated Demo Sandbox:** One-click Demo Shopkeeper (`Rajat Karyana Store`), Demo Supplier (`Rajat Beverages Distributor`), and Demo Employee with simulated non-payable QR codes.
- **POS Billing & Thermal/A4 Receipts:** USB barcode scanner support, Cash change calculator, dynamic UPI QR, safe bill reprinting, and CSV/PDF export.
- **Atomic Concurrency & Security:** `bcrypt`, `HS256` JWT, backend RBAC, NoSQL injection defense, `$gte` negative-stock guards, and idempotency keys.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, Custom CSS3, JavaScript (ES6+), React 18, React Router DOM, Vite, Lucide React, JsBarcode, jsPDF, qrcode |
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

- [User Manuals (Shopkeeper, Supplier & Employee)](docs/USER_MANUALS.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Architecture & 13 Diagrams](docs/ARCHITECTURE_AND_DIAGRAMS.md)
- [Deployment & Troubleshooting Guide](docs/DEPLOYMENT_GUIDE.md)
- [Interview & Resume Guide](docs/INTERVIEW_AND_RESUME_GUIDE.md)
- [Complete Learning & Frontend Interview Guide (PDF)](docs/StockMaster%20%E2%80%93%20Complete%20Project%20Learning%20and%20Frontend%20Interview%20Preparation%20Guide.pdf)

---

## Verified Screenshots

| View | Preview |
| :--- | :--- |
| Landing Page | ![Landing Page](docs/screenshots/landing.png) |
| Shopkeeper Dashboard | ![Dashboard](docs/screenshots/dashboard.png) |
| B2B Marketplace | ![Marketplace](docs/screenshots/marketplace.png) |
| POS Billing Counter | ![POS](docs/screenshots/pos.png) |
| Printable Customer Bill | ![Receipt](docs/screenshots/receipt.png) |
| Supplier Portal | ![Supplier](docs/screenshots/supplier_dashboard.png) |

---

## Future Enhancements

- Multi-warehouse transfer tracking across branch locations
- Automated scheduled email/WhatsApp supplier reorder alerts
- Camera-based WebAssembly barcode scanning on HTTPS mobile devices
- Batch CSV/Excel product import wizard with dry-run validation
