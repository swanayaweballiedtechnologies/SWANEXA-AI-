"""Django Admin registration for Fees."""
from django.contrib import admin
from .models import CondonationPolicy, CondonationRequest, FeeInvoice, FeePayment, FeeStructure

admin.site.register(FeeStructure)
admin.site.register(FeeInvoice)
admin.site.register(FeePayment)
admin.site.register(CondonationPolicy)
admin.site.register(CondonationRequest)
