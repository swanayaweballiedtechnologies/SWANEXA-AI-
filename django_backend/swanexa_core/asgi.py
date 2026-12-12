"""ASGI entrypoint for async workers / future WebSocket extensions."""
import os
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "swanexa_core.settings.production")
application = get_asgi_application()
