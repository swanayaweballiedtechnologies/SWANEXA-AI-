# SWANEXA — Deployment & Maintenance Guide

## 1. Local Development Setup

### Prerequisites
- Node.js 20+ and npm
- Python 3.11+ (uses standard library `sqlite3`, `http.server`, `hashlib`, `json`)

### Steps
1. Copy `.env.example` to `.env` and populate `AUTH_TOKEN_SECRET`, `SUPERADMIN_PASSCODE`, and optional `GEMINI_API_KEY`.
2. Install frontend & Express dependencies:
   ```bash
   npm install
   ```
3. Run the integrated Node + Python server on port `3000`:
   ```bash
   npm run dev
   ```
4. Verify API & SQLite WAL health:
   ```bash
   curl -s http://127.0.0.1:3000/api/v1/health
   ```

---

## 2. Production Build & Startup

```bash
npm run build
NODE_ENV=production npm start
```

- `server.ts` serves the built Vite SPA from `dist/` and proxies all database traffic over loopback IPC to `django_backend/python_db_server.py`.
- Keep `PYTHON_DB_PORT` (`8001` by default) bound strictly to `127.0.0.1` behind your reverse proxy; expose only Express port `3000` (TLS terminated at your ingress/load balancer).

---

## 3. Environment Configuration

| Environment | Template | Secret Management |
| --- | --- | --- |
| Local Development | `.env.example` | `.env` (git-ignored) |
| Staging | `.env.staging.example` | CI/CD Secret Manager |
| Production | `.env.production.example` | Cloud Secret Manager / Vault |

**Critical Check:** Never prefix private server keys (`AUTH_TOKEN_SECRET`, `GEMINI_API_KEY`, `SUPERADMIN_PASSCODE`, `SMTP_PASS`) with `VITE_`.

---

## 4. Database Backup & Recovery (SQLite WAL)

SWANEXA uses SQLite in Write-Ahead Logging (`WAL`) mode. Never copy a live `.db` file with `cp` while writes are occurring; always use the online Backup API:

1. **Online Snapshot via Admin Dashboard or API (Admin RBAC required):**
   - Click **Create DB Snapshot** in **Forms & Applications Hub -> Reports**, or call:
     ```bash
     curl -f http://127.0.0.1:3000/api/v1/admin/backup \
       -H "Authorization: Bearer <ADMIN_TOKEN>" \
       -o swanexa-sqlite-backup.db
     ```
   - Snapshots are generated atomically using Python's `sqlite3.Connection.backup()` and streamed over an authenticated admin-only response.

2. **Restore Procedure:**
   - Stop the running Node/Python service so no processes hold file locks.
   - Move aside existing `swanexa_app.db`, `swanexa_app.db-wal`, and `swanexa_app.db-shm`.
   - Copy the verified snapshot `.db` into `PYTHON_DB_PATH`.
   - Start the service and confirm `GET /api/v1/health` returns `{ "ok": true }`.

---

## 5. Verification & Release Checklist

1. **Python Check & Unit Tests:**
   ```bash
   python3 -m py_compile django_backend/python_db_server.py
   python3 -m unittest discover -s django_backend
   ```
2. **TypeScript & Production Bundle:**
   ```bash
   npm run lint
   npm run build
   ```
3. **Security Smoke Checks:**
   - Upload a non-PDF/image payload (e.g., `MZ...`) to `POST /api/v1/documents` -> must return `400`.
   - Call `/api/v1/audit-logs` or `/api/v1/reports/export.csv` as `REGISTERED_USER` -> must return `403`.
   - Submit duplicate course registration -> must return `409`.
