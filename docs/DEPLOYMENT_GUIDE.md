# StockMaster — Hosting, Deployment & Troubleshooting Guide

## 1. Architecture Choice for Free-Tier Cloud Deployment

StockMaster is configured for **zero-cost, credit-card-free public deployment** using:
- **MongoDB Atlas Free Tier (M0):** 512 MB storage, 3-node replica set (supports ACID multi-document transactions), up to 500 concurrent connections, 100 CRUD ops/sec.
- **Vercel Hobby Tier:** Hosts both the **Vite + React** static bundle (`frontend/dist`) and the **Python Flask** REST API (`api/index.py` -> `backend/app.py`) inside a single monorepo deployment.
  - **Vercel Serverless Limits Verified:** 500 MB max uncompressed function bundle, 15s configurable `maxDuration` on Hobby, 4.5 MB request body limit, read-only runtime filesystem (stateless), and cold-start behavior.

---

## 2. Why Polling + Immediate Refresh Instead of WebSockets on Vercel

Vercel serverless functions are **ephemeral and stateless**: a function spins up per HTTP request and terminates after sending the response. Persistent WebSocket servers require long-lived stateful TCP processes, which standard Vercel Serverless Functions do not support.

StockMaster solves this cleanly using a **two-layer near-real-time synchronization pattern**:
1. **Immediate Local Mutation Sync:** Whenever a user performs a stock-in, stock-out, product edit, or PO receipt, `SyncContext.notifyMutation()` increments `syncVersion` immediately so the dashboard, product list, and alerts re-fetch fresh MongoDB state without any manual page reload.
2. **Visibility-Aware Lightweight Polling:** `usePolling` queries `GET /api/dashboard/sync-state` every **8 seconds** (returning only `{ sync_version, unread_alerts, active_alerts }`) **only when the browser tab is active**. When another user or browser tab modifies inventory, `sync_version` increments in MongoDB and all open tabs automatically refresh.

---

## 3. Step-by-Step MongoDB Atlas Setup (Free M0)

1. Sign up at [https://www.mongodb.com/atlas](https://www.mongodb.com/atlas) (free tier, no credit card required).
2. Click **Create** -> select **M0 Free** -> choose a cloud region close to your Vercel region (e.g., `ap-south-1` Mumbai or `us-east-1`).
3. Under **Security -> Database Access**, create a database user (e.g., `stockmaster_app`) with a strong alphanumeric password and **Read and write to any database** role.
4. Under **Security -> Network Access**, click **Add IP Address** -> select **Allow Access from Anywhere (`0.0.0.0/0`)** (required because Vercel serverless functions use dynamic outbound IPs).
5. Click **Connect -> Drivers (Python)** and copy the SRV connection string:
   ```text
   mongodb+srv://stockmaster_app:<PASSWORD>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=StockMaster
   ```

---

## 4. GitHub Upload Instructions

```bash
cd E:\StockMaster
git status   # Confirm .env, node_modules/, dist/, and *.zip are NOT listed
git add .
git commit -m "feat: StockMaster Smart Retail & POS deployment ready"
git branch -M main
git remote add origin https://github.com/<your-username>/stockmaster.git
git push -u origin main
```

---

## 5. Vercel Deployment Configuration

StockMaster includes a root `vercel.json`:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "buildCommand": "cd frontend && npm install && npm run build",
  "outputDirectory": "frontend/dist",
  "functions": {
    "api/index.py": {
      "maxDuration": 15,
      "excludeFiles": "{tests/**,docs/**,frontend/**,*.zip}"
    }
  },
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api/index.py" },
    { "source": "/((?!api/|assets/|products/|favicon\\.svg|robots\\.txt).*)", "destination": "/index.html" }
  ]
}
```

### Vercel Dashboard Setup
1. Log in to [https://vercel.com](https://vercel.com) with GitHub.
2. Click **Add New -> Project** and import your `stockmaster` repository.
3. Keep **Root Directory** as `./` and **Framework Preset** as `Other` (handled by `vercel.json`).
4. Add the following **Environment Variables** in **Project Settings -> Environment Variables**:
   - `MONGO_URI`: Your MongoDB Atlas SRV connection string
   - `MONGO_DB_NAME`: `stockmaster`
   - `JWT_SECRET`: A 64-character random hex string (e.g., `python -c "import secrets; print(secrets.token_hex(32))"`)
   - `FLASK_ENV`: `production`
   - `CORS_ORIGINS`: `https://<your-project>.vercel.app`
   - `ALLOW_DEMO_MODE`: `true`
5. Click **Deploy**.
6. Verify live health check at `https://<your-project>.vercel.app/api/health` -> expects `{"status": "ok", "database": "connected", "jwt_configured": true, "debug": false, "environment": "production"}`.

---

## 6. Deployment Troubleshooting

- **404 on React Router Page Refresh (e.g., `/products`):**
  - *Cause:* Static servers look for `/products/index.html` unless SPA fallback is configured.
  - *Fix:* Included in `vercel.json` via `{"source": "/((?!api/|assets/|favicon\\.svg).*)", "destination": "/index.html"}`.
- **404 or 405 on `/api/*` Requests:**
  - *Cause:* Missing rewrite to `/api/index.py` or wrong HTTP method in frontend `fetch`.
  - *Fix:* `vercel.json` routes `/api/(.*)` to `/api/index.py`, and Flask blueprints explicitly list allowed `methods`.
- **CORS Errors:**
  - *Cause:* Frontend origin differs from `CORS_ORIGINS` when hosted on separate domains.
  - *Fix:* Deploying both via the unified `vercel.json` uses same-origin `/api/*` calls (zero CORS preflight friction). If hosted separately, add the exact frontend URL to `CORS_ORIGINS`.
- **Database Connection Timeout / `DB_NOT_CONFIGURED`:**
  - *Cause:* Missing `MONGO_URI`, unescaped special characters in password, or `0.0.0.0/0` missing in Atlas Network Access.
  - *Fix:* URL-encode special characters in the Atlas password and whitelist `0.0.0.0/0` in MongoDB Atlas.
