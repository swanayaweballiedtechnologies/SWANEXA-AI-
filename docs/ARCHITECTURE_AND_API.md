# SWANEXA — Architecture & API v1 Reference

## 1. System Architecture

SWANEXA enforces a strict server-controlled database boundary:

```
┌───────────────────────────┐
│  React + Vite Frontend    │  In-memory Bearer token (`authSession.ts`)
│  (`src/services/          │  Zero direct DB/SDK credentials in browser
│   platformApi.ts`)        │
└─────────────┬─────────────┘
              │ HTTPS / JSON + Multipart FormData (`/api/v1/*`)
              ▼
┌───────────────────────────┐
│  Express Security Gateway │  Rate limiting, CSRF origin guard, XSS sanitizer,
│  (`server.ts`,            │  PBKDF2/HMAC token verification, RBAC middleware,
│   `serverV1Api.ts`)       │  Magic-byte signature inspection, CSV formula safe
└─────────────┬─────────────┘
              │ Loopback IPC (`http://127.0.0.1:8001/v1/*`, `X-Python-DB-Secret`)
              ▼
┌───────────────────────────┐
│  Python 3.11 DB Engine    │  SQLite WAL (`PRAGMA journal_mode=WAL`,
│  (`django_backend/        │  `foreign_keys=ON`), parameterized queries,
│   python_db_server.py`)   │  13 normalized tables, hot `.db` online backups
└───────────────────────────┘
```

### Event-Driven Application Lifecycle (No Cron / Time Scheduler)
All unnecessary cron jobs (`celery_beat`), time-based form opening/closing windows, and batch-hour scheduler UI have been removed. Course admissions operate in real time via `submissionEnabled` toggles and immediate status transitions (`SUBMITTED` -> `UNDER_REVIEW` -> `CHANGES_REQUESTED` | `APPROVED` | `REJECTED`), recording `createdAt`, `updatedAt`, `submittedAt`, and immutable `py_audit_ledger` entries on every action.

---

## 2. Database Schema (13 Normalized Tables)

| Table | Purpose | Key Constraints / Indexes |
| --- | --- | --- |
| `rbac_users` | Platform users & applicant profiles | `id PK`, `email UNIQUE`, `username UNIQUE`, `role`, `status`, timestamps |
| `rbac_roles` | Named role definitions & permission scopes | `id PK`, `name UNIQUE`, `permissions_json` |
| `courses` | Course catalog & metadata | `id PK`, `code UNIQUE`, `category`, `level`, `mode`, `fee`, `status` |
| `course_configs` | Course-level submission & document rules | `course_id PK FK -> courses(id) ON DELETE CASCADE` |
| `form_templates` | Course-specific registration form versions | `id PK`, `course_id FK`, `version`, `is_active` |
| `form_fields` | Individual dynamic fields per template | `id PK`, `template_id FK -> form_templates(id) ON DELETE CASCADE`, `field_key`, `field_type`, `validation_json`, `sort_order` |
| `applications` | Course registration submissions & review state | `id PK`, `reference_code UNIQUE`, `user_id FK`, `course_id FK`, `status` (`UNIQUE(user_id, course_id)` when duplicates disallowed) |
| `form_submissions` | Raw serialized dynamic field payload snapshot | `id PK`, `application_id FK -> applications(id) ON DELETE CASCADE` |
| `documents` | Applicant supporting document metadata | `id PK`, `user_id FK`, `application_id FK`, `verification_status` |
| `uploaded_files` | Binary payloads stored server-side | `id PK`, `document_id FK -> documents(id) ON DELETE CASCADE`, `sha256_hash`, `bytes` |
| `notifications` | In-app workflow alerts & broadcasts | `id PK`, `user_id FK`, `read_status`, `created_at` |
| `admin_settings` | Platform configuration key-value store | `key PK`, `value_json`, `updated_by` |
| `py_audit_ledger` | Immutable security & state audit trail | `id PK`, `actor_user_id`, `action`, `target_entity`, `ip_address`, `created_at` |
| `system_configs` | Schema version & internal engine metadata | `config_key PK` |

---

## 3. RBAC Matrix (`/api/v1/*`)

| Role | Self Profile, Apply, Edit Own App, Own Docs | Review Applications & Verify Docs | Manage Courses & Form Builder | Role Assignment, Settings, Audit Logs, Backup |
| --- | :---: | :---: | :---: | :---: |
| `REGISTERED_USER` / `STUDENT` / `ALUMNI` | Yes | No | No | No |
| `INSTRUCTOR` / `TRAINER` / `REVIEWER` | Yes | Yes | View Only | No |
| `STAFF` / `COURSE_MANAGER` / `COURSE_DIRECTOR` / `HOD` | Yes | Yes | Yes | No |
| `ADMIN` / `ACADEMIC_ADMIN` / `PRINCIPAL` / `MD` / `SUPER_ADMIN` | Yes | Yes | Yes | Yes |

---

## 4. Versioned REST API (`/api/v1`)

All endpoints emit `X-Request-Id`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and standard JSON envelopes (`{ ok: boolean, ... }`).

### Health & Authentication
- `GET /api/v1/health` — Database health, table count, and `schedulerMode: "EVENT_DRIVEN"`.
- `POST /api/v1/auth/register` — Registers a `REGISTERED_USER` account, hashes password (PBKDF2-SHA256), syncs to SQLite `rbac_users`, returns Bearer token.
- `POST /api/v1/auth/login` — Authenticates email/username + password, returns Bearer token and sanitized user profile.
- `POST /api/v1/auth/logout` — Invalidates active session token and records audit event.
- `GET /api/v1/auth/me` — Returns authenticated user profile and resolved permissions.

### Users & Governance
- `GET /api/v1/roles` — Lists RBAC roles (staff/admin).
- `GET /api/v1/users/me` | `PATCH /api/v1/users/me` — Read or update own sanitized profile fields.
- `GET /api/v1/users` — Paginated/searchable user directory (admin only).
- `PATCH /api/v1/users/:id` — Update role or account status (`ACTIVE` / `SUSPENDED`) (admin only).

### Courses & Dynamic Form Engine
- `GET /api/v1/courses` — Public course catalog with `q`, `category`, `level`, `status`, `page`, `limit`.
- `GET /api/v1/courses/:id` — Detailed course blueprint + course configuration (`allowDuplicateApplication`, `allowEditAfterSubmit`, `submissionEnabled`, `requiredDocumentTypes`).
- `POST /api/v1/courses` | `PATCH /api/v1/courses/:id` | `DELETE /api/v1/courses/:id` — Create, update, or archive courses (course manager/admin).
- `GET /api/v1/courses/:id/form` — Active dynamic form template + ordered fields (`personal_info`, `education`, `contact`, `custom`, `documents`).
- `PUT /api/v1/courses/:id/form` — Save full ordered dynamic field schema & submission rules (course manager/admin).

### Applications & Supporting Documents
- `POST /api/v1/applications` — Server-side validation against active course template, duplicate check (`409 Conflict`), atomic `applications` + `form_submissions` creation, confirmation reference `SWX-YYYY-XXXXX`, applicant + admin notifications.
- `GET /api/v1/applications/me` — Authenticated applicant's applications.
- `PATCH /api/v1/applications/:id` — Owner-only update when `allowEditAfterSubmit` is true and status is `SUBMITTED` or `CHANGES_REQUESTED`.
- `GET /api/v1/applications` — Filtered/paginated review queue (staff/admin).
- `PATCH /api/v1/applications/:id/review` — Transitions status (`UNDER_REVIEW`, `CHANGES_REQUESTED`, `APPROVED`, `REJECTED`) with review note + applicant notification.
- `POST /api/v1/documents` — Base64 or JSON/multipart upload with 10 MB ceiling and binary magic-byte inspection (`%PDF-`, JPEG, PNG, RIFF/WEBP).
- `GET /api/v1/documents/me` — List applicant's uploaded documents.
- `GET /api/v1/documents/:id/download` — Authenticated binary stream (`Content-Disposition: attachment` or inline preview via Fetch Blob).
- `PATCH /api/v1/documents/:id/status` — Staff verification (`UPLOADED`, `VERIFIED`, `REJECTED`).

### Notifications, Reports, Settings, Support & Backup
- `GET /api/v1/notifications` | `PATCH /api/v1/notifications/:id/read` — Applicant/staff notifications.
- `POST /api/v1/notifications/broadcast` — Broadcast announcement to all users or specific role (admin).
- `GET /api/v1/reports/summary` — Course & status breakdown metrics (staff/admin).
- `GET /api/v1/reports/export.csv` — RFC 4180 CSV export with formula-injection neutralization (admin).
- `GET /api/v1/settings` | `PATCH /api/v1/settings` — Platform settings management (admin).
- `GET /api/v1/audit-logs` — Searchable immutable audit ledger (admin).
- `POST /api/v1/support/contact` — Authenticated or public support ticket ingestion + admin notification + audit entry.
- `GET /api/v1/admin/backup` — Streams SQLite `sqlite3.backup()` hot `.db` snapshot to verified non-demo administrators.
