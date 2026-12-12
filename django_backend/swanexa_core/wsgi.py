"""WSGI entrypoint for Gunicorn deployment."""
import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "swanexa_core.settings.production")
application = get_wsgi_application()
