"""Django management command to migrate legacy `.swanexa-data/*.json` into PostgreSQL non-destructively."""
import json
from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import SwanexaUser
from apps.audit_ops.models import AuditLog
from apps.tenancy.models import CommercialPackage, Institution, PACKAGE_PRICES_INR, TenantStatus


class Command(BaseCommand):
    help = "Non-destructive idempotent ETL from .swanexa-data JSON files into PostgreSQL."

    def add_arguments(self, parser):
        parser.add_argument(
            "--data-dir",
            default=str(getattr(settings, "LEGACY_DATA_DIR", Path("../.swanexa-data"))),
            help="Path to .swanexa-data JSON store directory",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Validate and report records without writing to PostgreSQL",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        data_dir = Path(options["data_dir"])
        dry_run = options["dry_run"]
        if not data_dir.exists():
            self.stderr.write(self.style.ERROR(f"Legacy directory missing: {data_dir}"))
            return

        saas_path = data_dir / "saas_store.json"
        if saas_path.exists():
            saas = json.loads(saas_path.read_text(encoding="utf-8"))
            for t in saas.get("tenants", []):
                if dry_run:
                    continue
                pkg = CommercialPackage.MONTHLY_SAAS
                if "WHITE" in str(t.get("packageType", "")).upper():
                    pkg = CommercialPackage.ENTERPRISE_WHITELABEL
                elif "INST" in str(t.get("packageType", "")).upper() or "COMPLETE" in str(t.get("packageType", "")).upper():
                    pkg = CommercialPackage.INSTITUTIONAL_SALES
                Institution.objects.update_or_create(
                    id=t["id"],
                    defaults={
                        "institution_code": t.get("tenantCode") or t["id"][:12].upper(),
                        "name": t.get("institutionName", "SWANNEXA Institution"),
                        "package_type": pkg,
                        "package_price_inr": PACKAGE_PRICES_INR[pkg],
                        "status": t.get("status", TenantStatus.ACTIVE),
                        "official_email": t.get("officialEmail", "admin@swanexa.ai"),
                        "contact_person": t.get("contactPerson", ""),
                        "phone": t.get("phone", ""),
                        "city": t.get("city", ""),
                    },
                )
            self.stdout.write(self.style.SUCCESS(f"Processed {len(saas.get('tenants', []))} tenant records."))

        auth_path = data_dir / "auth_users.json"
        if auth_path.exists():
            auth_data = json.loads(auth_path.read_text(encoding="utf-8"))
            migrated_users = 0
            for u in auth_data.get("users", []):
                if dry_run:
                    migrated_users += 1
                    continue
                salt = u.get("passwordSalt", "")
                p_hash = u.get("passwordHash", "")
                encoded_pw = f"scrypt_legacy${salt}${p_hash}" if (salt and p_hash) else ""
                inst = Institution.objects.filter(id=u.get("tenantId")).first()
                defaults = {
                    "legacy_id": u["id"],
                    "email": u.get("email", f"{u['username']}@swanexa.ai"),
                    "full_name": u.get("name", u["username"]),
                    "role": u.get("role", "STUDENT"),
                    "institution": inst,
                    "department_code": u.get("department", ""),
                    "phone": u.get("phone", ""),
                    "whatsapp_phone": u.get("whatsappPhone", ""),
                    "preferred_course_id": u.get("preferredCourseId", ""),
                    "is_demo": bool(u.get("isDemo", False)),
                    "email_verified": bool(u.get("verified", False)),
                    "status": u.get("status", "ACTIVE"),
                }
                user, _ = SwanexaUser.objects.update_or_create(username=u["username"], defaults=defaults)
                if encoded_pw:
                    user.password = encoded_pw
                    user.save(update_fields=["password"])
                migrated_users += 1

            for log in auth_data.get("auditLogs", []):
                if dry_run:
                    continue
                AuditLog.objects.get_or_create(
                    id=log["id"],
                    defaults={
                        "institution_id": log.get("tenantId") if Institution.objects.filter(id=log.get("tenantId")).exists() else None,
                        "actor_name": log.get("actorName", "SYSTEM"),
                        "actor_role": log.get("actorRole", "SYSTEM"),
                        "module_name": "LEGACY_IMPORT",
                        "action": log.get("action", "EVENT"),
                        "details": log.get("details", ""),
                    },
                )
            self.stdout.write(self.style.SUCCESS(f"Processed {migrated_users} users with preserved scrypt hashes."))

        if dry_run:
            transaction.set_rollback(True)
            self.stdout.write(self.style.WARNING("Dry-run completed; no PostgreSQL writes committed."))
