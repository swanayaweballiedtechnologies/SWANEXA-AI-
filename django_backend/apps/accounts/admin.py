"""Django Admin configuration for SwanexaUser."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import SwanexaUser


@admin.register(SwanexaUser)
class SwanexaUserAdmin(UserAdmin):
    list_display = ("username", "full_name", "email", "role", "institution", "status", "is_demo")
    list_filter = ("role", "status", "is_demo", "institution")
    search_fields = ("username", "email", "full_name", "employee_or_student_id")
    fieldsets = UserAdmin.fieldsets + (
        (
            "SWANNEXA Tenant & Role Profile",
            {
                "fields": (
                    "legacy_id",
                    "full_name",
                    "role",
                    "institution",
                    "campus",
                    "department_code",
                    "employee_or_student_id",
                    "phone",
                    "whatsapp_phone",
                    "email_verified",
                    "is_demo",
                    "status",
                )
            },
        ),
    )
