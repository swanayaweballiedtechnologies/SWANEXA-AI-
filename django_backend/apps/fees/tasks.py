"""Celery tasks for overdue invoice marking and async fee receipt archival."""
from celery import shared_task
from django.utils import timezone
from .models import FeeInvoice


@shared_task(name="apps.fees.tasks.reconcile_overdue_invoices")
def reconcile_overdue_invoices() -> int:
    today = timezone.localdate()
    return FeeInvoice.objects.filter(
        status__in=["PENDING", "PARTIAL"],
        due_date__lt=today,
    ).update(status="OVERDUE")
