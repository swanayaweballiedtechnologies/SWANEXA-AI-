# SWANNEXA AI — Testing & Verification Guide

## 1. In-Container Non-Destructive Verification (No External DB Required)
Run the Python stdlib audit and test suite directly against `.swanexa-data`:
```bash
python3 -m compileall django_backend
python3 django_backend/scripts/audit_legacy_store.py --data-dir .swanexa-data --verify
python3 -m unittest discover -s django_backend/tests -p "test_*.py" -v
```

## 2. Full Django & PostgreSQL Automated Test Suite
Inside a configured Python environment (`pip install -r django_backend/requirements.txt`):
```bash
cd django_backend
python3 manage.py check
python3 manage.py test
pytest -q
```

## 3. Verification Matrix
- **Tenant Isolation**: Ensures non-SuperAdmin `X-Tenant-ID` spoofing returns HTTP `403`.
- **Legacy Password Hash Parity**: Verifies `SwanexaScryptPasswordHasher` against Node.js `crypto.scryptSync(..., 64)` digests.
- **QR Replay & Expiry**: Confirms expired or mismatched QR nonces return `400`/`403` and duplicate scans are idempotent.
- **Timetable Clash Guard**: Rejects overlapping faculty, room, or student batch schedules.
- **Database Schema Integrity**: Verifies `001_swanexa_postgres_master_schema.sql` contains all core tables and tenant FKs.
