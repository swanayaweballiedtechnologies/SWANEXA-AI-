"""Event-driven task queue configuration for PDF exports, notifications, and analytics."""
import os
from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "swanexa_core.settings.development")

app = Celery("swanexa_core")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

