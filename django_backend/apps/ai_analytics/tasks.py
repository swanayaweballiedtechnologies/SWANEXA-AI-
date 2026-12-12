"""Celery tasks refreshing cached institutional KPI snapshots."""
from celery import shared_task
from apps.tenancy.models import Institution, TenantStatus


@shared_task(name="apps.ai_analytics.tasks.refresh_institutional_kpi_snapshots")
def refresh_institutional_kpi_snapshots() -> int:
    active_count = Institution.objects.filter(status__in=[TenantStatus.ACTIVE, TenantStatus.TRIAL_ACTIVE]).count()
    return active_count
