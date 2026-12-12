"""S3-compatible object storage backends for SWANNEXA AI institutional assets and documents."""
from django.conf import settings

try:
    from storages.backends.s3boto3 import S3Boto3Storage
except ImportError:  # pragma: no cover - fallback when django-storages isn't installed in unit context
    S3Boto3Storage = object  # type: ignore


class StaticS3Storage(S3Boto3Storage):
    location = "static"
    default_acl = "public-read"
    file_overwrite = True


class TenantMediaS3Storage(S3Boto3Storage):
    """Private tenant-scoped storage for receipts, hall tickets, syllabi, and backups."""

    location = "media/tenants"
    default_acl = "private"
    file_overwrite = False
    custom_domain = False
    querystring_auth = True
    querystring_expire = 900

    def get_available_name(self, name: str, max_length=None):
        tenant_prefix = getattr(settings, "DEFAULT_STORAGE_TENANT_PREFIX", "shared")
        if not name.startswith("tenants/"):
            name = f"{tenant_prefix}/{name}"
        return super().get_available_name(name, max_length=max_length)
