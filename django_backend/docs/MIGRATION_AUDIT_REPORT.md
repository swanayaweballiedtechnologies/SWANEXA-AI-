# SWANNEXA AI — Pre-Migration Audit & Schema Reconciliation Report

**Organization:** Swanaya Media Enterprises  
**Technology Division:** Swanaya Web Allied Technologies  
**Audit Scope:** Full read-only inspection of `.swanexa-data/*.json`, `migrations/001–003`, `server*.ts`, and Firebase configuration prior to PostgreSQL & Django migration.

---

## 1. Non-Destructive Preservation Guarantee
- **Production JSON stores (`.swanexa-data/*.json`)**: Verified read-only. Zero records modified or deleted during audit or migration preparation.
- **Firebase / Firestore (`firebase-applet-config.json`)**: Preserved intact alongside Express runtime (`http://localhost:3000`).
- **Legacy Authentication Hashes (`serverAuth.ts`)**: All 15 user records use Node `crypto.scryptSync(password, saltHex, 64)`. Django implements `apps.accounts.hashers.SwanexaScryptPasswordHasher` (`scrypt_legacy$<salt>$<hash>`) so existing accounts authenticate without forced password resets and transparently upgrade to PBKDF2 upon login.

## 2. Legacy Schema Reconciliation (`migrations/001–003` -> Unified PostgreSQL 16)
During audit, two structural overlaps were reconciled in `django_backend/sql/001_swanexa_postgres_master_schema.sql`:
1. **`faculty` overlap (`001_course_timetable_schema.sql` vs `003_facultyos_schema.sql`)**:
   - `001` defined `employee_code`, `specialization`, `max_weekly_hours`.
   - `003` defined `employee_id`, `specialisation`, `primary_department_id`, `weekly_target_hours`, `qr_badge_code`.
   - **Resolution**: Unified into `faculty_profiles` containing both `weekly_target_hours`, `max_weekly_hours`, `primary_department_id`, and `qr_badge_code`, indexed on `(institution_id, employee_code)`.
2. **`classrooms` overlap (`001` vs `003`)**:
   - **Resolution**: Unified into `classrooms` with `campus_id`, `department_id`, `room_code`, `building`, `floor_number`, `room_type`, and `capacity`.

## 3. Data Integrity & Multi-Tenant Readiness
- Every institutional domain table inherits `BaseTenantModel` (`institution_id` indexed FK referencing `institutions(id)`).
- `TenantIsolationMiddleware` enforces server-side tenant lock on non-SuperAdmin requests (`403 Forbidden` on spoofed `X-Tenant-ID`).
- Automated read-only audit command:
  ```bash
  python3 django_backend/scripts/audit_legacy_store.py --data-dir .swanexa-data --verify
  ```
- Idempotent PostgreSQL ETL dry-run & execution:
  ```bash
  python3 django_backend/manage.py migrate_from_legacy --dry-run
  python3 django_backend/manage.py migrate_from_legacy
  ```
