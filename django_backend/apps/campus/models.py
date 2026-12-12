"""Campus Navigation nodes, edges, QR lookup anchors, and institutional events."""
from django.db import models
from apps.tenancy.models import BaseTenantModel, Campus


class CampusNavNode(BaseTenantModel):
    campus = models.ForeignKey(Campus, null=True, blank=True, on_delete=models.SET_NULL)
    building_name = models.CharField(max_length=120)
    floor_label = models.CharField(max_length=32)
    label = models.CharField(max_length=160)
    node_type = models.CharField(max_length=40, default="ROOM")
    coord_x = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    coord_y = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    qr_code_slug = models.CharField(max_length=120, unique=True, null=True, blank=True)

    class Meta:
        db_table = "campus_nav_nodes"


class CampusNavEdge(BaseTenantModel):
    from_node = models.ForeignKey(CampusNavNode, on_delete=models.CASCADE, related_name="outgoing_edges")
    to_node = models.ForeignKey(CampusNavNode, on_delete=models.CASCADE, related_name="incoming_edges")
    distance_meters = models.DecimalField(max_digits=8, decimal_places=2, default=10.0)
    is_accessible = models.BooleanField(default=True)

    class Meta:
        db_table = "campus_nav_edges"


class InstitutionalEvent(BaseTenantModel):
    title = models.CharField(max_length=255)
    category = models.CharField(max_length=40, default="SEMINAR")
    venue_label = models.CharField(max_length=160, blank=True, default="")
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    approval_status = models.CharField(max_length=24, default="APPROVED")

    class Meta:
        db_table = "institutional_events"
        ordering = ["starts_at"]
