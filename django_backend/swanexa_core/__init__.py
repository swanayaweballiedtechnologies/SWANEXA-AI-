"""SWANNEXA AI core Django package — registers Celery application on startup."""
from .celery import app as celery_app

__all__ = ("celery_app",)
