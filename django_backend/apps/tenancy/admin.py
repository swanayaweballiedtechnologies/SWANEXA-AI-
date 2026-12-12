"""Django Admin customization for multi-institution tenancy."""
from django.contrib import admin
from .models import Campus, Institution, QuoteEnquiry, TrialRequest


@admin.register(Institution)
class InstitutionAdmin(admin.ModelAdmin):
    list_display = ("institution_code", "name", "institution_type", "package_type", "package_price_inr", "status", "city")
    list_filter = ("institution_type", "package_type", "status", "environment_mode")
    search_fields = ("institution_code", "name", "official_email", "city")
    readonly_fields = ("created_at", "updated_at")


@admin.register(Campus)
class CampusAdmin(admin.ModelAdmin):
    list_display = ("campus_code", "name", "institution", "city", "is_main_campus")
    list_filter = ("is_main_campus", "institution")
    search_fields = ("campus_code", "name", "city")


@admin.register(TrialRequest)
class TrialRequestAdmin(admin.ModelAdmin):
    list_display = ("institution_name", "official_email", "package_type", "status", "created_at")
    list_filter = ("status", "package_type", "institution_type")
    search_fields = ("institution_name", "official_email", "contact_person")


@admin.register(QuoteEnquiry)
class QuoteEnquiryAdmin(admin.ModelAdmin):
    list_display = ("organization_name", "official_email", "package_tier", "estimated_users", "status", "created_at")
    list_filter = ("package_tier", "status")
    search_fields = ("organization_name", "official_email")
