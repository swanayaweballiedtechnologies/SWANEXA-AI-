"""Multi-institution tenancy models, SaaS packages, and BaseTenantModel isolation."""
import uuid
from django.db import models


def _gen_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


class InstitutionType(models.TextChoices):
    UNIVERSITY = "UNIVERSITY", "University"
    AUTONOMOUS_COLLEGE = "AUTONOMOUS_COLLEGE", "Autonomous College"
    ARTS_SCIENCE_COLLEGE = "ARTS_SCIENCE_COLLEGE", "Arts & Science College"
    PROFESSIONAL_COLLEGE = "PROFESSIONAL_COLLEGE", "Professional College"
    TRAINING_ACADEMY = "TRAINING_ACADEMY", "Training Academy"
    SKILL_CENTRE = "SKILL_CENTRE", "Skill Development Centre"
    SCHOOL = "SCHOOL", "School"


class CommercialPackage(models.TextChoices):
    MONTHLY_SAAS = "MONTHLY_SAAS", "Monthly SaaS Subscription (INR 1,000/month)"
    INSTITUTIONAL_SALES = "INSTITUTIONAL_SALES", "Institutional Sales Package (INR 50,000)"
    ENTERPRISE_WHITELABEL = "ENTERPRISE_WHITELABEL", "Enterprise White-Label License (INR 2,00,000)"


class TenantStatus(models.TextChoices):
    TRIAL_ACTIVE = "TRIAL_ACTIVE", "Trial Active"
    ACTIVE = "ACTIVE", "Active"
    SUSPENDED = "SUSPENDED", "Suspended"
    EXPIRED = "EXPIRED", "Expired"


PACKAGE_PRICES_INR = {
    CommercialPackage.MONTHLY_SAAS: 1000,
    CommercialPackage.INSTITUTIONAL_SALES: 50000,
    CommercialPackage.ENTERPRISE_WHITELABEL: 200000,
}


class Institution(models.Model):
    """Independent institutional tenant with isolated branding, modules, and configuration."""

    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("ten"))
    institution_code = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=255)
    institution_type = models.CharField(
        max_length=40, choices=InstitutionType.choices, default=InstitutionType.ARTS_SCIENCE_COLLEGE
    )
    package_type = models.CharField(
        max_length=40, choices=CommercialPackage.choices, default=CommercialPackage.MONTHLY_SAAS
    )
    package_price_inr = models.DecimalField(max_digits=12, decimal_places=2, default=1000)
    status = models.CharField(max_length=32, choices=TenantStatus.choices, default=TenantStatus.ACTIVE)
    custom_domain = models.CharField(max_length=255, blank=True, default="")
    logo_url = models.URLField(max_length=500, blank=True, default="")
    branding_json = models.JSONField(default=dict, blank=True)
    enabled_modules = models.JSONField(default=list, blank=True)
    official_email = models.EmailField()
    contact_person = models.CharField(max_length=255, blank=True, default="")
    phone = models.CharField(max_length=40, blank=True, default="")
    city = models.CharField(max_length=120, blank=True, default="")
    environment_mode = models.CharField(max_length=24, default="PRODUCTION")
    trial_expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "institutions"
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.institution_code})"


class Campus(models.Model):
    """Sub-campus or centre belonging to a single institution."""

    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("cmp"))
    institution = models.ForeignKey(Institution, on_delete=models.CASCADE, related_name="campuses")
    campus_code = models.CharField(max_length=40)
    name = models.CharField(max_length=255)
    address = models.TextField(blank=True, default="")
    city = models.CharField(max_length=120, blank=True, default="")
    is_main_campus = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "campuses"
        unique_together = [("institution", "campus_code")]
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.institution.institution_code} · {self.name}"


class TrialRequest(models.Model):
    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("trl"))
    institution_name = models.CharField(max_length=255)
    official_email = models.EmailField()
    contact_person = models.CharField(max_length=255)
    phone = models.CharField(max_length=40, blank=True, default="")
    city = models.CharField(max_length=120, blank=True, default="")
    institution_type = models.CharField(max_length=40, choices=InstitutionType.choices, default=InstitutionType.ARTS_SCIENCE_COLLEGE)
    package_type = models.CharField(max_length=40, choices=CommercialPackage.choices, default=CommercialPackage.MONTHLY_SAAS)
    status = models.CharField(max_length=32, default="PENDING")
    remarks = models.TextField(blank=True, default="")
    provisioned_institution = models.ForeignKey(Institution, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "saas_trial_requests"
        ordering = ["-created_at"]


class QuoteEnquiry(models.Model):
    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("qte"))
    organization_name = models.CharField(max_length=255)
    official_email = models.EmailField()
    phone = models.CharField(max_length=40, blank=True, default="")
    package_tier = models.CharField(max_length=60, choices=CommercialPackage.choices)
    estimated_users = models.PositiveIntegerField(default=500)
    requirements = models.TextField(blank=True, default="")
    status = models.CharField(max_length=32, default="NEW")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "saas_quote_enquiries"
        ordering = ["-created_at"]


class BaseTenantModel(models.Model):
    """Abstract base class guaranteeing strict institutional tenant isolation across ERP tables."""

    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("rec"))
    institution = models.ForeignKey(
        Institution,
        on_delete=models.CASCADE,
        related_name="%(app_label)s_%(class)s_records",
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
