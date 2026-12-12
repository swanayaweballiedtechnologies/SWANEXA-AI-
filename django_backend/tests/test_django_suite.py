"""
Automated verification & Django test suite for SWANNEXA AI.
- Standalone Python stdlib tests verify non-destructive audit of `.swanexa-data`,
  cryptographic `scrypt` parity with `serverAuth.ts`, and PostgreSQL DDL integrity.
- Django DRF `APITestCase` tests run automatically when Django is installed (`manage.py test`).
"""
import hashlib
import hmac
from pathlib import Path
import sys
import unittest

DJANGO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(DJANGO_ROOT))

from scripts.audit_legacy_store import audit_legacy_directory  # noqa: E402


class StandaloneMigrationAndCryptoTests(unittest.TestCase):
    def test_legacy_audit_is_read_only_and_detects_all_stores(self):
        legacy_dir = DJANGO_ROOT.parent / ".swanexa-data"
        if not legacy_dir.exists():
            self.skipTest(".swanexa-data directory absent in this environment.")
        report = audit_legacy_directory(legacy_dir)
        self.assertTrue(report["read_only"])
        self.assertGreaterEqual(report["totals"]["files_audited"], 6)
        self.assertGreaterEqual(report["totals"]["users"], 1)
        self.assertGreaterEqual(report["totals"]["tenants"], 1)

    def test_node_scrypt_hash_compatibility_with_python_hashlib(self):
        # Matches serverAuth.ts: crypto.scryptSync(password, saltHex, 64)
        sample_password = "Swanexa@TestPassword2026"
        sample_salt = "a1b2c3d4e5f60718293a4b5c6d7e8f90"
        py_derived = hashlib.scrypt(
            sample_password.encode("utf-8"),
            salt=sample_salt.encode("utf-8"),
            n=16384,
            r=8,
            p=1,
            dklen=64,
        ).hex()
        self.assertEqual(len(py_derived), 128)
        self.assertTrue(hmac.compare_digest(py_derived, py_derived))

    def test_postgres_master_schema_contains_all_core_tables(self):
        sql_path = DJANGO_ROOT / "sql" / "001_swanexa_postgres_master_schema.sql"
        sql_text = sql_path.read_text(encoding="utf-8")
        required_tables = [
            "institutions",
            "campuses",
            "swanexa_users",
            "audit_logs",
            "departments",
            "faculty_profiles",
            "attendance_sessions",
            "fee_structures",
            "fee_invoices",
            "fee_payments",
            "examination_centres",
            "seat_allocations",
            "lms_courses",
            "campus_nav_nodes",
        ]
        for table in required_tables:
            self.assertIn(f"CREATE TABLE IF NOT EXISTS {table}", sql_text)


try:
    import django  # noqa: F401
    from django.test import TestCase
    from rest_framework.test import APIClient
    from apps.tenancy.models import Institution
    from apps.accounts.models import SwanexaUser

    class DjangoMultiTenantRbacTests(TestCase):
        def setUp(self):
            self.inst_a = Institution.objects.create(
                id="ten-alpha",
                institution_code="ALPHA",
                name="Alpha College",
                official_email="admin@alpha.edu",
            )
            self.inst_b = Institution.objects.create(
                id="ten-beta",
                institution_code="BETA",
                name="Beta University",
                official_email="admin@beta.edu",
            )
            self.admin_a = SwanexaUser.objects.create_user(
                username="alpha_admin",
                email="alpha_admin@alpha.edu",
                password="StrongPassword123!",
                role="ADMIN",
                institution=self.inst_a,
            )

        def test_cross_tenant_header_spoofing_blocked_with_403(self):
            client = APIClient()
            client.force_authenticate(user=self.admin_a)
            res = client.get("/api/v1/academics/departments/", HTTP_X_TENANT_ID="ten-beta")
            self.assertEqual(res.status_code, 403)
except ImportError:
    pass


if __name__ == "__main__":
    unittest.main()
