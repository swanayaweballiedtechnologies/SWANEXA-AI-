# Security Policy

## Architecture & Trust Boundaries

SWANEXA operates on a strict server-controlled trust model (`Frontend -> Express API Gateway -> Python SQLite DB Engine`):

- **Zero Client-Side Database Access:** Browser code never connects directly to the database or receives raw credentials, service accounts, or signing secrets.
- **In-Memory Session Tokens:** Signed session tokens (`HMAC-SHA256`) are retained exclusively in memory (`src/utils/authSession.ts`) and transmitted via `Authorization: Bearer` headers—never persisted in `localStorage` or appended to URL query strings.
- **Password Storage:** Passwords are salted per user and hashed with PBKDF2-SHA256 before storage.
- **Role-Based Access Control (RBAC):** Every `/api/v1/*` route enforces authentication and role/ownership checks server-side.
- **Input & Output Hardening:**
  - Recursive plain-text HTML/script neutralization on API inputs.
  - Same-origin CSRF origin verification on mutating `/api/v1/*` requests.
  - Sliding-window per-IP rate limiting on authentication and general API routes.
  - Binary magic-byte inspection (`PDF`, `JPEG`, `PNG`, `WEBP`) and 10 MB size limit on uploaded documents; authenticated Blob streaming prevents direct unauthenticated URL access.
  - CSV formula-injection neutralization (`=`, `+`, `-`, `@`, tab/CR) on exported spreadsheets.
- **Immutable Audit Ledger:** Authentication, course/form changes, application reviews, document verifications, role updates, support submissions, and database backups are logged in `py_audit_ledger`.

## Reporting a Vulnerability

Please report suspected security issues directly to the platform security maintainers with reproduction steps, affected endpoints, and impact scope. Do not disclose unpatched vulnerabilities publicly before remediation verification.
