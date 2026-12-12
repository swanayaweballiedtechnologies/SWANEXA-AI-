"""Django Admin registration for Campus Navigation and Events."""
from django.contrib import admin
from .models import CampusNavEdge, CampusNavNode, InstitutionalEvent

admin.site.register(CampusNavNode)
admin.site.register(CampusNavEdge)
admin.site.register(InstitutionalEvent)
