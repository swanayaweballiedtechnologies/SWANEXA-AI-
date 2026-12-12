#!/usr/bin/env python3
"""
SWANEXA — Smart Facility Scheduler & Allocator Database Engine (Python + SQLite WAL)
Provides normalized relational tables, organization-level isolation, atomic booking
transactions, buffer & equipment conflict checking, recurring reservations,
maintenance blackouts, deterministic weighted AI scoring, and analytics.
"""
from datetime import datetime, timedelta, timezone
import json
import sqlite3
import urllib.parse
import uuid


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_iso(val: str) -> datetime | None:
    if not val or not isinstance(val, str):
        return None
    s = val.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _ensure_org_exists(conn: sqlite3.Connection, org_id: str, now: str) -> None:
    if not org_id:
        return
    row = conn.execute("SELECT id FROM institutions WHERE id = ?", (org_id,)).fetchone()
    if not row:
        conn.execute(
            """
            INSERT OR IGNORE INTO institutions
            (id, institution_code, name, status, package_type, official_email, data_json, created_at, updated_at)
            VALUES (?, ?, ?, 'ACTIVE', 'ENTERPRISE', '', ?, ?, ?)
            """,
            (
                org_id,
                org_id[:12].upper(),
                f"Organization {org_id}",
                json.dumps({"id": org_id, "institutionName": f"Organization {org_id}"}),
                now,
                now,
            ),
        )


def init_facility_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS buildings (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            address TEXT NOT NULL DEFAULT '',
            total_floors INTEGER NOT NULL DEFAULT 1,
            description TEXT NOT NULL DEFAULT '',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(organization_id, code)
        );
        CREATE INDEX IF NOT EXISTS idx_buildings_org ON buildings(organization_id, is_active);

        CREATE TABLE IF NOT EXISTS floors (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            building_id TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
            floor_number INTEGER NOT NULL DEFAULT 0,
            name TEXT NOT NULL,
            map_notes TEXT NOT NULL DEFAULT '',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(organization_id, building_id, floor_number)
        );
        CREATE INDEX IF NOT EXISTS idx_floors_org_bld ON floors(organization_id, building_id);

        CREATE TABLE IF NOT EXISTS facilities (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            building_id TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
            floor_id TEXT NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            facility_type TEXT NOT NULL DEFAULT 'CLASSROOM',
            capacity INTEGER NOT NULL DEFAULT 30,
            area_sqft INTEGER NOT NULL DEFAULT 600,
            buffer_before_mins INTEGER NOT NULL DEFAULT 10,
            buffer_after_mins INTEGER NOT NULL DEFAULT 10,
            requires_approval INTEGER NOT NULL DEFAULT 1,
            hourly_cost_inr INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'AVAILABLE',
            description TEXT NOT NULL DEFAULT '',
            accessibility_notes TEXT NOT NULL DEFAULT '',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(organization_id, code)
        );
        CREATE INDEX IF NOT EXISTS idx_facilities_org_type ON facilities(organization_id, facility_type, status, is_active);
        CREATE INDEX IF NOT EXISTS idx_facilities_org_cap ON facilities(organization_id, capacity);

        CREATE TABLE IF NOT EXISTS facility_features (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
            feature_key TEXT NOT NULL,
            feature_label TEXT NOT NULL,
            feature_value TEXT NOT NULL DEFAULT 'Yes',
            created_at TEXT NOT NULL,
            UNIQUE(facility_id, feature_key)
        );
        CREATE INDEX IF NOT EXISTS idx_fac_features_fac ON facility_features(facility_id);

        CREATE TABLE IF NOT EXISTS resources (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            facility_id TEXT DEFAULT '',
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'AV_PROJECTOR',
            total_quantity INTEGER NOT NULL DEFAULT 1,
            unit_label TEXT NOT NULL DEFAULT 'units',
            condition_status TEXT NOT NULL DEFAULT 'OPERATIONAL',
            notes TEXT NOT NULL DEFAULT '',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(organization_id, code)
        );
        CREATE INDEX IF NOT EXISTS idx_resources_org ON resources(organization_id, category, condition_status);

        CREATE TABLE IF NOT EXISTS availability_rules (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
            day_of_week INTEGER NOT NULL DEFAULT -1,
            open_time TEXT NOT NULL DEFAULT '07:00',
            close_time TEXT NOT NULL DEFAULT '21:00',
            max_booking_minutes INTEGER NOT NULL DEFAULT 480,
            min_notice_minutes INTEGER NOT NULL DEFAULT 0,
            cancellation_cutoff_minutes INTEGER NOT NULL DEFAULT 60,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(facility_id, day_of_week)
        );
        CREATE INDEX IF NOT EXISTS idx_avail_rules_fac ON availability_rules(organization_id, facility_id);

        CREATE TABLE IF NOT EXISTS facility_blocks (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            reason TEXT NOT NULL DEFAULT '',
            block_type TEXT NOT NULL DEFAULT 'MAINTENANCE',
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'SCHEDULED',
            assigned_to TEXT NOT NULL DEFAULT '',
            created_by TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_fac_blocks_window ON facility_blocks(organization_id, facility_id, start_time, end_time, status);

        CREATE TABLE IF NOT EXISTS bookings (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            reference_code TEXT UNIQUE NOT NULL,
            idempotency_key TEXT DEFAULT NULL,
            series_id TEXT NOT NULL DEFAULT '',
            facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
            requesting_user_id TEXT NOT NULL,
            requesting_user_name TEXT NOT NULL DEFAULT '',
            requesting_user_email TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            buffer_before_mins INTEGER NOT NULL DEFAULT 10,
            buffer_after_mins INTEGER NOT NULL DEFAULT 10,
            participant_count INTEGER NOT NULL DEFAULT 1,
            priority TEXT NOT NULL DEFAULT 'NORMAL',
            allocation_mode TEXT NOT NULL DEFAULT 'MANUAL',
            override_reason TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
            recurrence_rule_json TEXT NOT NULL DEFAULT '{}',
            ai_suggestion_id TEXT NOT NULL DEFAULT '',
            cancellation_reason TEXT NOT NULL DEFAULT '',
            cancelled_by TEXT NOT NULL DEFAULT '',
            cancelled_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_idem ON bookings(organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL AND idempotency_key != '';
        CREATE INDEX IF NOT EXISTS idx_bookings_org_window ON bookings(organization_id, facility_id, start_time, end_time, status);
        CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(organization_id, requesting_user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(organization_id, status);

        CREATE TABLE IF NOT EXISTS booking_resources (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
            resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE RESTRICT,
            quantity INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            UNIQUE(booking_id, resource_id)
        );
        CREATE INDEX IF NOT EXISTS idx_bk_res_booking ON booking_resources(booking_id);
        CREATE INDEX IF NOT EXISTS idx_bk_res_res ON booking_resources(organization_id, resource_id);

        CREATE TABLE IF NOT EXISTS booking_approvals (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
            step_order INTEGER NOT NULL DEFAULT 1,
            approver_id TEXT NOT NULL DEFAULT '',
            approver_name TEXT NOT NULL DEFAULT '',
            approver_role TEXT NOT NULL DEFAULT '',
            decision TEXT NOT NULL DEFAULT 'PENDING',
            remarks TEXT NOT NULL DEFAULT '',
            decided_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_bk_approvals_booking ON booking_approvals(booking_id, created_at);

        CREATE TABLE IF NOT EXISTS ai_suggestions (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            requested_by TEXT NOT NULL DEFAULT '',
            prompt_text TEXT NOT NULL DEFAULT '',
            requirements_json TEXT NOT NULL DEFAULT '{}',
            weights_json TEXT NOT NULL DEFAULT '{}',
            recommended_facility_id TEXT NOT NULL DEFAULT '',
            recommendations_json TEXT NOT NULL DEFAULT '[]',
            alternative_slots_json TEXT NOT NULL DEFAULT '[]',
            conflict_explanations_json TEXT NOT NULL DEFAULT '[]',
            model_used TEXT NOT NULL DEFAULT 'deterministic-hybrid',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_ai_sugg_org ON ai_suggestions(organization_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS facility_attachments (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL,
            entity_type TEXT NOT NULL,
            entity_id TEXT NOT NULL,
            original_filename TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL DEFAULT 0,
            storage_provider TEXT NOT NULL DEFAULT 'LOCAL_VAULT',
            object_key TEXT NOT NULL,
            uploaded_by TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_fac_att_entity ON facility_attachments(organization_id, entity_type, entity_id);

        CREATE TABLE IF NOT EXISTS facility_scheduler_settings (
            organization_id TEXT PRIMARY KEY,
            scoring_weights_json TEXT NOT NULL DEFAULT '{"availability":35,"capacityFit":25,"equipmentMatch":20,"bufferSafety":10,"costEfficiency":10}',
            default_buffer_before_mins INTEGER NOT NULL DEFAULT 10,
            default_buffer_after_mins INTEGER NOT NULL DEFAULT 10,
            default_cancellation_cutoff_mins INTEGER NOT NULL DEFAULT 60,
            require_approval_for_all INTEGER NOT NULL DEFAULT 0,
            allow_admin_override INTEGER NOT NULL DEFAULT 1,
            updated_by TEXT NOT NULL DEFAULT 'SYSTEM',
            updated_at TEXT NOT NULL
        );
        """
    )


def seed_facility_defaults(conn: sqlite3.Connection, target_org_id: str | None = None) -> None:
    now = _utc_now()
    orgs = [target_org_id] if target_org_id else [
        "ten-swanaya-academy",
        "ten-demo-sandbox",
        "ten-early-college",
        "ten-early-academy",
    ]
    for org_id in orgs:
        if not org_id:
            continue
        _ensure_org_exists(conn, org_id, now)
        conn.execute(
            """
            INSERT OR IGNORE INTO facility_scheduler_settings
            (organization_id, scoring_weights_json, default_buffer_before_mins, default_buffer_after_mins, default_cancellation_cutoff_mins, require_approval_for_all, allow_admin_override, updated_by, updated_at)
            VALUES (?, ?, 10, 10, 60, 0, 1, 'SYSTEM', ?)
            """,
            (
                org_id,
                json.dumps({"availability": 35, "capacityFit": 25, "equipmentMatch": 20, "bufferSafety": 10, "costEfficiency": 10}),
                now,
            ),
        )

        bld_count = conn.execute("SELECT COUNT(*) FROM buildings WHERE organization_id = ?", (org_id,)).fetchone()[0]
        if bld_count > 0:
            continue

        suffix = org_id.replace("ten-", "")[:8]
        b_main = f"bld-{suffix}-acad"
        b_tech = f"bld-{suffix}-tech"

        buildings = [
            (b_main, org_id, "BLK-A", "Academic & Convention Block", "North Campus Avenue, Wing A", 3, "Primary lecture classrooms, boardrooms, and main auditorium."),
            (b_tech, org_id, "BLK-T", "Innovation & Media Laboratories", "East Research Quadrangle, Wing B", 2, "High-compute AI laboratories, broadcast studios, and fabrication suites."),
        ]
        for row in buildings:
            conn.execute(
                """
                INSERT OR IGNORE INTO buildings
                (id, organization_id, code, name, address, total_floors, description, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (*row, now, now),
            )

        f_a1 = f"flr-{suffix}-a1"
        f_a2 = f"flr-{suffix}-a2"
        f_t1 = f"flr-{suffix}-t1"
        floors = [
            (f_a1, org_id, b_main, 1, "Ground & Auditorium Level", "Step-free wheelchair access from Main Courtyard."),
            (f_a2, org_id, b_main, 2, "Second Floor Lecture & Executive Wing", "Elevator banks 1 & 2, acoustic conference corridor."),
            (f_t1, org_id, b_tech, 1, "Ground Innovation Lab Deck", "Dedicated 3-phase lab power and fiber backbone."),
        ]
        for row in floors:
            conn.execute(
                """
                INSERT OR IGNORE INTO floors
                (id, organization_id, building_id, floor_number, name, map_notes, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (*row, now, now),
            )

        facilities = [
            (
                f"fac-{suffix}-aud1", org_id, b_main, f_a1, "AUD-101", "Vikram Sarabhai Main Auditorium",
                "AUDITORIUM", 240, 4200, 15, 20, 1, 2500, "AVAILABLE",
                "Dual 4K laser projection hall with acoustic paneling and stage lighting rig.",
                "Step-free aisle, 4 wheelchair bays, hearing loop enabled."
            ),
            (
                f"fac-{suffix}-cls201", org_id, b_main, f_a2, "CLS-201", "Smart Lecture Theatre 201",
                "CLASSROOM", 60, 1100, 10, 10, 0, 600, "AVAILABLE",
                "Tiered smart classroom with interactive 86-inch display and lecture capture cameras.",
                "Elevator access via Wing A lobby."
            ),
            (
                f"fac-{suffix}-mtr204", org_id, b_main, f_a2, "MTR-204", "Executive Syndicate Boardroom",
                "MEETING_ROOM", 18, 480, 10, 10, 0, 450, "AVAILABLE",
                "Glass-enclosed conference suite with 360-degree telepresence microphone array.",
                "Step-free corridor access."
            ),
            (
                f"fac-{suffix}-lab102", org_id, b_tech, f_t1, "LAB-102", "AI & Robotics Compute Lab",
                "LABORATORY", 36, 1450, 15, 15, 1, 1400, "AVAILABLE",
                "36 GPU workstations with dual-display benches and oscilloscope test stations.",
                "Wide double-door lab entry, anti-static flooring."
            ),
            (
                f"fac-{suffix}-cls105", org_id, b_main, f_a1, "CLS-105", "Collaborative Studio Classroom 105",
                "CLASSROOM", 40, 880, 5, 5, 0, 500, "AVAILABLE",
                "Modular pod seating for team sprints, design critiques, and hybrid workshops.",
                "Ground-floor direct courtyard entrance."
            ),
        ]
        for fac in facilities:
            conn.execute(
                """
                INSERT OR IGNORE INTO facilities
                (id, organization_id, building_id, floor_id, code, name, facility_type, capacity, area_sqft,
                 buffer_before_mins, buffer_after_mins, requires_approval, hourly_cost_inr, status, description, accessibility_notes, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (*fac, now, now),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO availability_rules
                (id, organization_id, facility_id, day_of_week, open_time, close_time, max_booking_minutes, min_notice_minutes, cancellation_cutoff_minutes, is_active, created_at, updated_at)
                VALUES (?, ?, ?, -1, '07:00', '21:30', 480, 0, 60, 1, ?, ?)
                """,
                (f"avr-{fac[0]}", org_id, fac[0], now, now),
            )

        features_seed = [
            (f"fac-{suffix}-aud1", "4k_projection", "4K Laser Projector", "Dual Screen"),
            (f"fac-{suffix}-aud1", "stage_audio", "Line-Array Sound System", "32-Channel"),
            (f"fac-{suffix}-cls201", "smart_board", "86-inch Interactive Panel", "4K Touch"),
            (f"fac-{suffix}-cls201", "lecture_capture", "Auto-Tracking Camera", "Enabled"),
            (f"fac-{suffix}-mtr204", "telepresence", "Video Conferencing Bar", "4K + 360 Mic"),
            (f"fac-{suffix}-lab102", "gpu_cluster", "NVIDIA Workstation Nodes", "36 Seats"),
            (f"fac-{suffix}-lab102", "high_speed_lan", "10Gbps Fiber Uplink", "Redundant"),
            (f"fac-{suffix}-cls105", "modular_pods", "Movable Critique Pods", "8 Clusters"),
        ]
        for fac_id, fkey, flabel, fval in features_seed:
            conn.execute(
                """
                INSERT OR IGNORE INTO facility_features
                (id, organization_id, facility_id, feature_key, feature_label, feature_value, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (f"ff-{fac_id}-{fkey}", org_id, fac_id, fkey, flabel, fval, now),
            )

        resources_seed = [
            (f"res-{suffix}-proj", org_id, "", "EQ-PROJ-4K", "Portable 4K Laser Projector", "AV_PROJECTOR", 4, "units", "OPERATIONAL", "Includes HDMI/USB-C kit and travel case."),
            (f"res-{suffix}-mic", org_id, f"fac-{suffix}-aud1", "EQ-MIC-WL", "Wireless UHF Microphone Pair", "AUDIO", 8, "pairs", "OPERATIONAL", "Rechargeable lapel and handheld receivers."),
            (f"res-{suffix}-cam", org_id, "", "EQ-CAM-PTZ", "4K Streaming PTZ Camera Kit", "AV_PROJECTOR", 3, "kits", "OPERATIONAL", "Tripod + SDI/NDI capture bridge."),
            (f"res-{suffix}-vr", org_id, f"fac-{suffix}-lab102", "EQ-VR-LAB", "Spatial Computing Dev Headset", "LAB_INSTRUMENT", 12, "headsets", "OPERATIONAL", "Calibrated for Lab 102 and Studio 105."),
            (f"res-{suffix}-pod", org_id, "", "EQ-CONF-SPK", "Conference Speakerphone Puck", "AUDIO", 6, "units", "OPERATIONAL", "USB-C & Bluetooth conference bridge."),
        ]
        for res_row in resources_seed:
            conn.execute(
                """
                INSERT OR IGNORE INTO resources
                (id, organization_id, facility_id, code, name, category, total_quantity, unit_label, condition_status, notes, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (*res_row, now, now),
            )

        # Seed upcoming bookings & a maintenance block relative to today UTC
        base_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        b1_s = (base_day + timedelta(hours=10)).isoformat()
        b1_e = (base_day + timedelta(hours=12)).isoformat()
        b2_s = (base_day + timedelta(days=1, hours=14)).isoformat()
        b2_e = (base_day + timedelta(days=1, hours=16, minutes=30)).isoformat()
        m1_s = (base_day + timedelta(days=2, hours=9)).isoformat()
        m1_e = (base_day + timedelta(days=2, hours=12)).isoformat()

        conn.execute(
            """
            INSERT OR IGNORE INTO bookings
            (id, organization_id, reference_code, facility_id, requesting_user_id, requesting_user_name, requesting_user_email,
             title, description, start_time, end_time, buffer_before_mins, buffer_after_mins, participant_count, priority, allocation_mode, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'seed-faculty-1', 'Dr. Meera Krishnan', 'meera@swanexa.edu',
             'AI Systems Architecture Colloquium', 'Department seminar and live model walkthrough.', ?, ?, 10, 10, 48, 'HIGH', 'AI', 'CONFIRMED', ?, ?)
            """,
            (f"bk-{suffix}-001", org_id, f"FAC-{suffix.upper()}-1001", f"fac-{suffix}-cls201", b1_s, b1_e, now, now),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO booking_resources
            (id, organization_id, booking_id, resource_id, quantity, created_at)
            VALUES (?, ?, ?, ?, 1, ?)
            """,
            (f"br-{suffix}-001", org_id, f"bk-{suffix}-001", f"res-{suffix}-proj", now),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO bookings
            (id, organization_id, reference_code, facility_id, requesting_user_id, requesting_user_name, requesting_user_email,
             title, description, start_time, end_time, buffer_before_mins, buffer_after_mins, participant_count, priority, allocation_mode, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'seed-faculty-2', 'Prof. Vikram Menon', 'vikram@swanexa.edu',
             'Annual Industry Tech Symposium', 'Keynote plenary requiring auditorium audio rig.', ?, ?, 15, 20, 180, 'URGENT', 'MANUAL', 'PENDING_APPROVAL', ?, ?)
            """,
            (f"bk-{suffix}-002", org_id, f"FAC-{suffix.upper()}-1002", f"fac-{suffix}-aud1", b2_s, b2_e, now, now),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO facility_blocks
            (id, organization_id, facility_id, title, reason, block_type, start_time, end_time, status, assigned_to, created_by, created_at, updated_at)
            VALUES (?, ?, ?, 'Quarterly HVAC & GPU Rack Inspection', 'Scheduled electrical & cooling calibration.', 'MAINTENANCE', ?, ?, 'SCHEDULED', 'Campus Facilities Team', 'SYSTEM', ?, ?)
            """,
            (f"blk-{suffix}-001", org_id, f"fac-{suffix}-lab102", m1_s, m1_e, now, now),
        )
    conn.commit()


def _serialize_facility(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    features = conn.execute(
        "SELECT id, feature_key, feature_label, feature_value FROM facility_features WHERE facility_id = ? ORDER BY feature_label ASC",
        (row["id"],),
    ).fetchall()
    rules = conn.execute(
        "SELECT * FROM availability_rules WHERE facility_id = ? ORDER BY day_of_week ASC",
        (row["id"],),
    ).fetchall()
    keys = row.keys()
    return {
        "id": row["id"],
        "organizationId": row["organization_id"],
        "buildingId": row["building_id"],
        "buildingName": row["building_name"] if "building_name" in keys else "",
        "buildingCode": row["building_code"] if "building_code" in keys else "",
        "floorId": row["floor_id"],
        "floorName": row["floor_name"] if "floor_name" in keys else "",
        "floorNumber": row["floor_number"] if "floor_number" in keys else 0,
        "code": row["code"],
        "name": row["name"],
        "facilityType": row["facility_type"],
        "capacity": row["capacity"],
        "areaSqft": row["area_sqft"],
        "bufferBeforeMins": row["buffer_before_mins"],
        "bufferAfterMins": row["buffer_after_mins"],
        "requiresApproval": bool(row["requires_approval"]),
        "hourlyCostInr": row["hourly_cost_inr"],
        "status": row["status"],
        "description": row["description"],
        "accessibilityNotes": row["accessibility_notes"],
        "isActive": bool(row["is_active"]),
        "features": [
            {
                "id": f["id"],
                "featureKey": f["feature_key"],
                "featureLabel": f["feature_label"],
                "featureValue": f["feature_value"],
            }
            for f in features
        ],
        "availabilityRules": [
            {
                "id": r["id"],
                "dayOfWeek": r["day_of_week"],
                "openTime": r["open_time"],
                "closeTime": r["close_time"],
                "maxBookingMinutes": r["max_booking_minutes"],
                "minNoticeMinutes": r["min_notice_minutes"],
                "cancellationCutoffMinutes": r["cancellation_cutoff_minutes"],
                "isActive": bool(r["is_active"]),
            }
            for r in rules
        ],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _serialize_booking(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    res_rows = conn.execute(
        """
        SELECT br.id, br.resource_id, br.quantity, r.name, r.code, r.category, r.unit_label
        FROM booking_resources br
        JOIN resources r ON r.id = br.resource_id
        WHERE br.booking_id = ?
        """,
        (row["id"],),
    ).fetchall()
    app_rows = conn.execute(
        "SELECT * FROM booking_approvals WHERE booking_id = ? ORDER BY created_at ASC",
        (row["id"],),
    ).fetchall()
    att_rows = conn.execute(
        "SELECT * FROM facility_attachments WHERE entity_type = 'BOOKING' AND entity_id = ? ORDER BY created_at DESC",
        (row["id"],),
    ).fetchall()
    keys = row.keys()
    return {
        "id": row["id"],
        "organizationId": row["organization_id"],
        "referenceCode": row["reference_code"],
        "seriesId": row["series_id"],
        "facilityId": row["facility_id"],
        "facilityName": row["facility_name"] if "facility_name" in keys else "",
        "facilityCode": row["facility_code"] if "facility_code" in keys else "",
        "facilityType": row["facility_type"] if "facility_type" in keys else "",
        "buildingName": row["building_name"] if "building_name" in keys else "",
        "requestingUserId": row["requesting_user_id"],
        "requestingUserName": row["requesting_user_name"],
        "requestingUserEmail": row["requesting_user_email"],
        "title": row["title"],
        "description": row["description"],
        "startTime": row["start_time"],
        "endTime": row["end_time"],
        "bufferBeforeMins": row["buffer_before_mins"],
        "bufferAfterMins": row["buffer_after_mins"],
        "participantCount": row["participant_count"],
        "priority": row["priority"],
        "allocationMode": row["allocation_mode"],
        "overrideReason": row["override_reason"],
        "status": row["status"],
        "recurrenceRule": json.loads(row["recurrence_rule_json"] or "{}"),
        "aiSuggestionId": row["ai_suggestion_id"],
        "cancellationReason": row["cancellation_reason"],
        "cancelledBy": row["cancelled_by"],
        "cancelledAt": row["cancelled_at"],
        "resources": [
            {
                "id": r["id"],
                "resourceId": r["resource_id"],
                "quantity": r["quantity"],
                "name": r["name"],
                "code": r["code"],
                "category": r["category"],
                "unitLabel": r["unit_label"],
            }
            for r in res_rows
        ],
        "approvalHistory": [
            {
                "id": a["id"],
                "stepOrder": a["step_order"],
                "approverId": a["approver_id"],
                "approverName": a["approver_name"],
                "approverRole": a["approver_role"],
                "decision": a["decision"],
                "remarks": a["remarks"],
                "decidedAt": a["decided_at"],
                "createdAt": a["created_at"],
            }
            for a in app_rows
        ],
        "attachments": [
            {
                "id": t["id"],
                "originalFilename": t["original_filename"],
                "mimeType": t["mime_type"],
                "sizeBytes": t["size_bytes"],
                "storageProvider": t["storage_provider"],
                "createdAt": t["created_at"],
            }
            for t in att_rows
        ],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _check_slot_conflicts(
    conn: sqlite3.Connection,
    *,
    org_id: str,
    facility_id: str,
    start_dt: datetime,
    end_dt: datetime,
    requested_resources: list[dict],
    exclude_booking_id: str = "",
    allow_override: bool = False,
    allow_maintenance_override: bool = False,
) -> tuple[bool, list[dict], dict]:
    """
    Deterministic backend availability & conflict evaluator.
    Checks:
      1. Facility status (`AVAILABLE`) & active flag
      2. Availability rules (`open_time`, `close_time`, `max_booking_minutes`)
      3. Maintenance/blackout blocks overlapping effective buffered window
      4. Existing CONFIRMED / PENDING_APPROVAL bookings overlapping effective buffered window
      5. Resource / equipment quantity inventory across overlapping bookings
    """
    conflicts: list[dict] = []
    fac = conn.execute(
        "SELECT * FROM facilities WHERE id = ? AND organization_id = ?",
        (facility_id, org_id),
    ).fetchone()
    if not fac or not bool(fac["is_active"]):
        return False, [{"type": "FACILITY_NOT_FOUND", "message": "Selected facility does not exist or is inactive in this organization."}], {}

    if fac["status"] == "INACTIVE":
        conflicts.append({"type": "FACILITY_INACTIVE", "message": f"{fac['name']} is currently marked INACTIVE."})
    elif fac["status"] == "MAINTENANCE" and not allow_maintenance_override:
        conflicts.append({"type": "FACILITY_IN_MAINTENANCE", "message": f"{fac['name']} is currently in MAINTENANCE status."})

    buf_before = int(fac["buffer_before_mins"] or 0)
    buf_after = int(fac["buffer_after_mins"] or 0)
    eff_start = start_dt - timedelta(minutes=buf_before)
    eff_end = end_dt + timedelta(minutes=buf_after)
    duration_mins = int((end_dt - start_dt).total_seconds() // 60)

    if duration_mins <= 0:
        conflicts.append({"type": "INVALID_WINDOW", "message": "End time must be strictly after start time."})

    # Rule checks (day_of_week: 0=Sun..6=Sat or -1 all days)
    js_dow = (start_dt.weekday() + 1) % 7
    rules = conn.execute(
        """
        SELECT * FROM availability_rules
        WHERE organization_id = ? AND facility_id = ? AND is_active = 1 AND day_of_week IN (?, -1)
        ORDER BY CASE WHEN day_of_week = ? THEN 0 ELSE 1 END
        LIMIT 1
        """,
        (org_id, facility_id, js_dow, js_dow),
    ).fetchall()
    if rules:
        rule = rules[0]
        max_m = int(rule["max_booking_minutes"] or 480)
        if duration_mins > max_m and not allow_override:
            conflicts.append({
                "type": "DURATION_LIMIT",
                "message": f"Duration ({duration_mins} mins) exceeds facility policy maximum ({max_m} mins).",
            })
        start_hhmm = start_dt.strftime("%H:%M")
        end_hhmm = end_dt.strftime("%H:%M")
        if start_dt.date() == end_dt.date() and not allow_override:
            if start_hhmm < rule["open_time"] or end_hhmm > rule["close_time"]:
                conflicts.append({
                    "type": "OUTSIDE_OPERATING_HOURS",
                    "message": f"Requested window ({start_hhmm}-{end_hhmm} UTC) is outside facility operating hours ({rule['open_time']}-{rule['close_time']} UTC).",
                })

    # Maintenance / blackout blocks
    blocks = conn.execute(
        """
        SELECT * FROM facility_blocks
        WHERE organization_id = ? AND facility_id = ? AND status IN ('SCHEDULED', 'IN_PROGRESS')
        """,
        (org_id, facility_id),
    ).fetchall()
    for blk in blocks:
        bs = _parse_iso(blk["start_time"])
        be = _parse_iso(blk["end_time"])
        if bs and be and eff_start < be and eff_end > bs:
            if not allow_maintenance_override:
                conflicts.append({
                    "type": "MAINTENANCE_BLOCK",
                    "blockId": blk["id"],
                    "title": blk["title"],
                    "startTime": blk["start_time"],
                    "endTime": blk["end_time"],
                    "message": f"Blocked by {blk['block_type']}: '{blk['title']}' ({blk['start_time']} to {blk['end_time']}).",
                })

    # Existing bookings overlap with buffers
    existing = conn.execute(
        """
        SELECT id, reference_code, title, start_time, end_time, buffer_before_mins, buffer_after_mins, status, requesting_user_name
        FROM bookings
        WHERE organization_id = ? AND facility_id = ? AND status IN ('CONFIRMED', 'PENDING_APPROVAL')
        """,
        (org_id, facility_id),
    ).fetchall()
    for ex in existing:
        if exclude_booking_id and ex["id"] == exclude_booking_id:
            continue
        es = _parse_iso(ex["start_time"])
        ee = _parse_iso(ex["end_time"])
        if not es or not ee:
            continue
        ex_eff_s = es - timedelta(minutes=int(ex["buffer_before_mins"] or 0))
        ex_eff_e = ee + timedelta(minutes=int(ex["buffer_after_mins"] or 0))
        if eff_start < ex_eff_e and eff_end > ex_eff_s:
            if not allow_override:
                conflicts.append({
                    "type": "BOOKING_OVERLAP",
                    "bookingId": ex["id"],
                    "referenceCode": ex["reference_code"],
                    "title": ex["title"],
                    "status": ex["status"],
                    "startTime": ex["start_time"],
                    "endTime": ex["end_time"],
                    "message": f"Overlaps {ex['status']} booking {ex['reference_code']} ('{ex['title']}', incl. {ex['buffer_before_mins']}m/{ex['buffer_after_mins']}m buffers).",
                })

    # Equipment stock checks across ALL facilities in org during [start_dt, end_dt]
    equipment_details: dict = {}
    if requested_resources:
        all_active_bks = conn.execute(
            """
            SELECT b.id, b.start_time, b.end_time, br.resource_id, br.quantity
            FROM booking_resources br
            JOIN bookings b ON b.id = br.booking_id
            WHERE b.organization_id = ? AND b.status IN ('CONFIRMED', 'PENDING_APPROVAL')
            """,
            (org_id,),
        ).fetchall()
        reserved_map: dict[str, int] = {}
        for br in all_active_bks:
            if exclude_booking_id and br["id"] == exclude_booking_id:
                continue
            bs = _parse_iso(br["start_time"])
            be = _parse_iso(br["end_time"])
            if bs and be and start_dt < be and end_dt > bs:
                reserved_map[br["resource_id"]] = reserved_map.get(br["resource_id"], 0) + int(br["quantity"] or 0)

        for req_item in requested_resources:
            rid = str(req_item.get("resourceId") or "").strip()
            qty = max(1, int(req_item.get("quantity") or 1))
            if not rid:
                continue
            r_row = conn.execute(
                "SELECT * FROM resources WHERE id = ? AND organization_id = ? AND is_active = 1",
                (rid, org_id),
            ).fetchone()
            if not r_row:
                conflicts.append({"type": "RESOURCE_NOT_FOUND", "resourceId": rid, "message": f"Equipment '{rid}' not found in organization."})
                continue
            if r_row["condition_status"] != "OPERATIONAL":
                conflicts.append({"type": "RESOURCE_UNAVAILABLE", "resourceId": rid, "message": f"Equipment '{r_row['name']}' is currently {r_row['condition_status']}."})
                continue
            already_used = reserved_map.get(rid, 0)
            avail = max(0, int(r_row["total_quantity"]) - already_used)
            equipment_details[rid] = {"name": r_row["name"], "total": int(r_row["total_quantity"]), "reserved": already_used, "available": avail, "requested": qty}
            if qty > avail:
                conflicts.append({
                    "type": "EQUIPMENT_CONFLICT",
                    "resourceId": rid,
                    "resourceName": r_row["name"],
                    "requested": qty,
                    "available": avail,
                    "message": f"Insufficient '{r_row['name']}': requested {qty}, only {avail} of {r_row['total_quantity']} available for this time window.",
                })

    meta = {
        "facilityId": fac["id"],
        "facilityName": fac["name"],
        "bufferBeforeMins": buf_before,
        "bufferAfterMins": buf_after,
        "requiresApproval": bool(fac["requires_approval"]),
        "equipment": equipment_details,
    }
    return len(conflicts) == 0, conflicts, meta


def _find_alternative_slots(
    conn: sqlite3.Connection,
    *,
    org_id: str,
    facility_id: str,
    desired_start: datetime,
    duration_mins: int,
    requested_resources: list[dict],
    limit: int = 3,
) -> list[dict]:
    found: list[dict] = []
    # Scan same day + next 3 days at 60-minute steps during 07:00..20:00 UTC
    base = desired_start.replace(minute=0, second=0, microsecond=0)
    for day_offset in range(0, 4):
        day_start = (base + timedelta(days=day_offset)).replace(hour=7, minute=0)
        for hour_step in range(0, 14):
            cand_s = day_start + timedelta(hours=hour_step)
            cand_e = cand_s + timedelta(minutes=duration_mins)
            if cand_s == desired_start or cand_s < datetime.now(timezone.utc) - timedelta(minutes=30):
                continue
            ok, _, _ = _check_slot_conflicts(
                conn,
                org_id=org_id,
                facility_id=facility_id,
                start_dt=cand_s,
                end_dt=cand_e,
                requested_resources=requested_resources,
            )
            if ok:
                found.append({"startTime": cand_s.isoformat(), "endTime": cand_e.isoformat()})
                if len(found) >= limit:
                    return found
    return found


def handle_facility_request(
    *,
    method: str,
    path: str,
    qs: dict,
    body: dict,
    db_lock,
    get_conn,
    insert_audit,
    insert_notification,
) -> tuple[int, dict]:
    parts = [p for p in path.split("/") if p]
    # Expected prefix: /v1/facility/...
    if len(parts) < 2 or parts[0] != "v1" or parts[1] != "facility":
        return 404, {"ok": False, "error": "Unknown facility DB route"}

    sub = parts[2:]
    if not sub:
        return 404, {"ok": False, "error": "Missing facility sub-route"}

    org_id = str(
        (qs.get("organizationId") or [""])[0]
        or body.get("organizationId")
        or "ten-swanaya-academy"
    ).strip()

    now = _utc_now()

    with db_lock:
        conn = get_conn()
        try:
            seed_facility_defaults(conn, org_id)

            # -----------------------------------------------------------------
            # BUILDINGS: GET / POST / PATCH
            # -----------------------------------------------------------------
            if sub[0] == "buildings":
                if method == "GET" and len(sub) == 1:
                    rows = conn.execute(
                        "SELECT * FROM buildings WHERE organization_id = ? ORDER BY code ASC",
                        (org_id,),
                    ).fetchall()
                    items = []
                    for r in rows:
                        fc = conn.execute("SELECT COUNT(*) FROM floors WHERE building_id = ?", (r["id"],)).fetchone()[0]
                        fac_c = conn.execute("SELECT COUNT(*) FROM facilities WHERE building_id = ? AND is_active = 1", (r["id"],)).fetchone()[0]
                        items.append({
                            "id": r["id"],
                            "organizationId": r["organization_id"],
                            "code": r["code"],
                            "name": r["name"],
                            "address": r["address"],
                            "totalFloors": r["total_floors"],
                            "description": r["description"],
                            "isActive": bool(r["is_active"]),
                            "floorCount": fc,
                            "facilityCount": fac_c,
                            "createdAt": r["created_at"],
                            "updatedAt": r["updated_at"],
                        })
                    return 200, {"ok": True, "items": items}

                if method == "POST" and len(sub) == 1:
                    code = str(body.get("code") or "").strip().upper()
                    name = str(body.get("name") or "").strip()
                    if not code or not name:
                        return 400, {"ok": False, "error": "Building code and name are required."}
                    bid = f"bld-{uuid.uuid4().hex[:10]}"
                    try:
                        conn.execute("BEGIN IMMEDIATE")
                        conn.execute(
                            """
                            INSERT INTO buildings (id, organization_id, code, name, address, total_floors, description, is_active, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                            """,
                            (bid, org_id, code, name, str(body.get("address") or ""), max(1, int(body.get("totalFloors") or 1)), str(body.get("description") or ""), now, now),
                        )
                        insert_audit(conn, event="FACILITY_BUILDING_CREATED", actor_id=str(body.get("actorId") or ""), actor_role=str(body.get("actorRole") or ""), tenant_id=org_id, resource_type="BUILDING", resource_id=bid, details={"code": code, "name": name})
                        conn.commit()
                    except sqlite3.IntegrityError:
                        conn.rollback()
                        return 409, {"ok": False, "error": f"Building code '{code}' already exists in this organization."}
                    r = conn.execute("SELECT * FROM buildings WHERE id = ?", (bid,)).fetchone()
                    return 201, {"ok": True, "building": {"id": r["id"], "organizationId": r["organization_id"], "code": r["code"], "name": r["name"], "address": r["address"], "totalFloors": r["total_floors"], "description": r["description"], "isActive": True, "createdAt": r["created_at"]}}

                if method == "PATCH" and len(sub) == 2:
                    bid = urllib.parse.unquote(sub[1])
                    existing = conn.execute("SELECT * FROM buildings WHERE id = ? AND organization_id = ?", (bid, org_id)).fetchone()
                    if not existing:
                        return 404, {"ok": False, "error": "Building not found"}
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        UPDATE buildings SET
                          name = ?, address = ?, total_floors = ?, description = ?, is_active = ?, updated_at = ?
                        WHERE id = ? AND organization_id = ?
                        """,
                        (
                            str(body.get("name") or existing["name"]),
                            str(body.get("address") if body.get("address") is not None else existing["address"]),
                            max(1, int(body.get("totalFloors") if body.get("totalFloors") is not None else existing["total_floors"])),
                            str(body.get("description") if body.get("description") is not None else existing["description"]),
                            1 if body.get("isActive", bool(existing["is_active"])) else 0,
                            now,
                            bid,
                            org_id,
                        ),
                    )
                    insert_audit(conn, event="FACILITY_BUILDING_UPDATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="BUILDING", resource_id=bid)
                    conn.commit()
                    return 200, {"ok": True}

            # -----------------------------------------------------------------
            # FLOORS: GET / POST / PATCH
            # -----------------------------------------------------------------
            if sub[0] == "floors":
                if method == "GET" and len(sub) == 1:
                    bld_id = (qs.get("buildingId") or [""])[0].strip()
                    clauses = ["f.organization_id = ?"]
                    params: list = [org_id]
                    if bld_id:
                        clauses.append("f.building_id = ?")
                        params.append(bld_id)
                    rows = conn.execute(
                        f"""
                        SELECT f.*, b.name AS building_name, b.code AS building_code
                        FROM floors f
                        JOIN buildings b ON b.id = f.building_id
                        WHERE {' AND '.join(clauses)}
                        ORDER BY b.code ASC, f.floor_number ASC
                        """,
                        params,
                    ).fetchall()
                    return 200, {
                        "ok": True,
                        "items": [
                            {
                                "id": r["id"],
                                "organizationId": r["organization_id"],
                                "buildingId": r["building_id"],
                                "buildingName": r["building_name"],
                                "buildingCode": r["building_code"],
                                "floorNumber": r["floor_number"],
                                "name": r["name"],
                                "mapNotes": r["map_notes"],
                                "isActive": bool(r["is_active"]),
                                "createdAt": r["created_at"],
                            }
                            for r in rows
                        ],
                    }

                if method == "POST" and len(sub) == 1:
                    bld_id = str(body.get("buildingId") or "").strip()
                    name = str(body.get("name") or "").strip()
                    floor_num = int(body.get("floorNumber") or 0)
                    bld = conn.execute("SELECT id FROM buildings WHERE id = ? AND organization_id = ?", (bld_id, org_id)).fetchone()
                    if not bld or not name:
                        return 400, {"ok": False, "error": "Valid buildingId and floor name are required."}
                    fid = f"flr-{uuid.uuid4().hex[:10]}"
                    try:
                        conn.execute("BEGIN IMMEDIATE")
                        conn.execute(
                            """
                            INSERT INTO floors (id, organization_id, building_id, floor_number, name, map_notes, is_active, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
                            """,
                            (fid, org_id, bld_id, floor_num, name, str(body.get("mapNotes") or ""), now, now),
                        )
                        insert_audit(conn, event="FACILITY_FLOOR_CREATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="FLOOR", resource_id=fid, details={"buildingId": bld_id, "floorNumber": floor_num})
                        conn.commit()
                    except sqlite3.IntegrityError:
                        conn.rollback()
                        return 409, {"ok": False, "error": f"Floor number {floor_num} already exists in this building."}
                    return 201, {"ok": True, "floor": {"id": fid, "buildingId": bld_id, "floorNumber": floor_num, "name": name}}

                if method == "PATCH" and len(sub) == 2:
                    fid = urllib.parse.unquote(sub[1])
                    existing = conn.execute("SELECT * FROM floors WHERE id = ? AND organization_id = ?", (fid, org_id)).fetchone()
                    if not existing:
                        return 404, {"ok": False, "error": "Floor not found"}
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        "UPDATE floors SET name = ?, map_notes = ?, is_active = ?, updated_at = ? WHERE id = ? AND organization_id = ?",
                        (str(body.get("name") or existing["name"]), str(body.get("mapNotes") if body.get("mapNotes") is not None else existing["map_notes"]), 1 if body.get("isActive", bool(existing["is_active"])) else 0, now, fid, org_id),
                    )
                    conn.commit()
                    return 200, {"ok": True}

            # -----------------------------------------------------------------
            # FACILITIES: GET / POST / PATCH / DELETE
            # -----------------------------------------------------------------
            if sub[0] == "facilities":
                if method == "GET" and len(sub) == 1:
                    q = (qs.get("q") or [""])[0].strip().lower()
                    ftype = (qs.get("type") or [""])[0].strip().upper()
                    status_f = (qs.get("status") or [""])[0].strip().upper()
                    bld_f = (qs.get("buildingId") or [""])[0].strip()
                    min_cap = int((qs.get("minCapacity") or ["0"])[0] or 0)
                    page = max(1, int((qs.get("page") or ["1"])[0] or 1))
                    limit = min(100, max(1, int((qs.get("limit") or ["50"])[0] or 50)))

                    clauses = ["f.organization_id = ?", "f.is_active = 1"]
                    params = [org_id]
                    if ftype and ftype != "ALL":
                        clauses.append("f.facility_type = ?")
                        params.append(ftype)
                    if status_f and status_f != "ALL":
                        clauses.append("f.status = ?")
                        params.append(status_f)
                    if bld_f and bld_f != "ALL":
                        clauses.append("f.building_id = ?")
                        params.append(bld_f)
                    if min_cap > 0:
                        clauses.append("f.capacity >= ?")
                        params.append(min_cap)
                    if q:
                        clauses.append("(LOWER(f.name) LIKE ? OR LOWER(f.code) LIKE ? OR LOWER(f.description) LIKE ? OR LOWER(b.name) LIKE ?)")
                        like = f"%{q}%"
                        params.extend([like, like, like, like])

                    where_sql = " AND ".join(clauses)
                    total = conn.execute(
                        f"SELECT COUNT(*) FROM facilities f JOIN buildings b ON b.id = f.building_id WHERE {where_sql}",
                        params,
                    ).fetchone()[0]

                    sort_by = (qs.get("sortBy") or ["code"])[0]
                    order_sql = "f.capacity DESC" if sort_by == "capacity_desc" else ("f.capacity ASC" if sort_by == "capacity_asc" else ("f.name ASC" if sort_by == "name" else "b.code ASC, f.code ASC"))
                    offset = (page - 1) * limit
                    rows = conn.execute(
                        f"""
                        SELECT f.*, b.name AS building_name, b.code AS building_code, fl.name AS floor_name, fl.floor_number AS floor_number
                        FROM facilities f
                        JOIN buildings b ON b.id = f.building_id
                        JOIN floors fl ON fl.id = f.floor_id
                        WHERE {where_sql}
                        ORDER BY {order_sql}
                        LIMIT ? OFFSET ?
                        """,
                        [*params, limit, offset],
                    ).fetchall()
                    return 200, {
                        "ok": True,
                        "items": [_serialize_facility(conn, r) for r in rows],
                        "pagination": {"total": total, "page": page, "limit": limit, "totalPages": max(1, (total + limit - 1) // limit)},
                    }

                if method == "GET" and len(sub) == 2:
                    fac_id = urllib.parse.unquote(sub[1])
                    r = conn.execute(
                        """
                        SELECT f.*, b.name AS building_name, b.code AS building_code, fl.name AS floor_name, fl.floor_number AS floor_number
                        FROM facilities f
                        JOIN buildings b ON b.id = f.building_id
                        JOIN floors fl ON fl.id = f.floor_id
                        WHERE f.id = ? AND f.organization_id = ?
                        """,
                        (fac_id, org_id),
                    ).fetchone()
                    if not r:
                        return 404, {"ok": False, "error": "Facility not found"}
                    return 200, {"ok": True, "facility": _serialize_facility(conn, r)}

                if method == "POST" and len(sub) == 1:
                    code = str(body.get("code") or "").strip().upper()
                    name = str(body.get("name") or "").strip()
                    bld_id = str(body.get("buildingId") or "").strip()
                    flr_id = str(body.get("floorId") or "").strip()
                    ftype = str(body.get("facilityType") or "CLASSROOM").strip().upper()
                    cap = max(1, int(body.get("capacity") or 20))
                    if not code or not name or not bld_id or not flr_id:
                        return 400, {"ok": False, "error": "Facility code, name, buildingId, and floorId are required."}
                    bld = conn.execute("SELECT id FROM buildings WHERE id = ? AND organization_id = ?", (bld_id, org_id)).fetchone()
                    flr = conn.execute("SELECT id FROM floors WHERE id = ? AND building_id = ? AND organization_id = ?", (flr_id, bld_id, org_id)).fetchone()
                    if not bld or not flr:
                        return 400, {"ok": False, "error": "Building or Floor does not belong to your organization."}

                    fac_id = f"fac-{uuid.uuid4().hex[:10]}"
                    try:
                        conn.execute("BEGIN IMMEDIATE")
                        conn.execute(
                            """
                            INSERT INTO facilities
                            (id, organization_id, building_id, floor_id, code, name, facility_type, capacity, area_sqft,
                             buffer_before_mins, buffer_after_mins, requires_approval, hourly_cost_inr, status, description, accessibility_notes, is_active, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                            """,
                            (
                                fac_id, org_id, bld_id, flr_id, code, name, ftype, cap,
                                max(50, int(body.get("areaSqft") or 600)),
                                max(0, int(body.get("bufferBeforeMins") if body.get("bufferBeforeMins") is not None else 10)),
                                max(0, int(body.get("bufferAfterMins") if body.get("bufferAfterMins") is not None else 10)),
                                1 if body.get("requiresApproval", True) else 0,
                                max(0, int(body.get("hourlyCostInr") or 0)),
                                str(body.get("status") or "AVAILABLE").upper(),
                                str(body.get("description") or ""),
                                str(body.get("accessibilityNotes") or ""),
                                now, now,
                            ),
                        )
                        conn.execute(
                            """
                            INSERT INTO availability_rules
                            (id, organization_id, facility_id, day_of_week, open_time, close_time, max_booking_minutes, min_notice_minutes, cancellation_cutoff_minutes, is_active, created_at, updated_at)
                            VALUES (?, ?, ?, -1, ?, ?, ?, ?, ?, 1, ?, ?)
                            """,
                            (
                                f"avr-{fac_id}", org_id, fac_id,
                                str(body.get("openTime") or "07:00"),
                                str(body.get("closeTime") or "21:30"),
                                max(30, int(body.get("maxBookingMinutes") or 480)),
                                max(0, int(body.get("minNoticeMinutes") or 0)),
                                max(0, int(body.get("cancellationCutoffMinutes") or 60)),
                                now, now,
                            ),
                        )
                        for feat in (body.get("features") or []):
                            if isinstance(feat, dict) and feat.get("featureLabel"):
                                fk = str(feat.get("featureKey") or feat["featureLabel"]).strip().lower().replace(" ", "_")[:40]
                                conn.execute(
                                    """
                                    INSERT OR IGNORE INTO facility_features
                                    (id, organization_id, facility_id, feature_key, feature_label, feature_value, created_at)
                                    VALUES (?, ?, ?, ?, ?, ?, ?)
                                    """,
                                    (f"ff-{uuid.uuid4().hex[:8]}", org_id, fac_id, fk, str(feat["featureLabel"]), str(feat.get("featureValue") or "Yes"), now),
                                )
                        insert_audit(conn, event="FACILITY_CREATED", actor_id=str(body.get("actorId") or ""), actor_role=str(body.get("actorRole") or ""), tenant_id=org_id, resource_type="FACILITY", resource_id=fac_id, details={"code": code, "name": name, "capacity": cap})
                        conn.commit()
                    except sqlite3.IntegrityError:
                        conn.rollback()
                        return 409, {"ok": False, "error": f"Facility code '{code}' already exists in this organization."}

                    created = conn.execute(
                        """
                        SELECT f.*, b.name AS building_name, b.code AS building_code, fl.name AS floor_name, fl.floor_number AS floor_number
                        FROM facilities f JOIN buildings b ON b.id = f.building_id JOIN floors fl ON fl.id = f.floor_id
                        WHERE f.id = ?
                        """,
                        (fac_id,),
                    ).fetchone()
                    return 201, {"ok": True, "facility": _serialize_facility(conn, created)}

                if method == "PATCH" and len(sub) == 2:
                    fac_id = urllib.parse.unquote(sub[1])
                    existing = conn.execute("SELECT * FROM facilities WHERE id = ? AND organization_id = ?", (fac_id, org_id)).fetchone()
                    if not existing:
                        return 404, {"ok": False, "error": "Facility not found in organization."}
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        UPDATE facilities SET
                          name = ?, facility_type = ?, capacity = ?, area_sqft = ?,
                          buffer_before_mins = ?, buffer_after_mins = ?, requires_approval = ?,
                          hourly_cost_inr = ?, status = ?, description = ?, accessibility_notes = ?,
                          is_active = ?, updated_at = ?
                        WHERE id = ? AND organization_id = ?
                        """,
                        (
                            str(body.get("name") or existing["name"]),
                            str(body.get("facilityType") or existing["facility_type"]).upper(),
                            max(1, int(body.get("capacity") if body.get("capacity") is not None else existing["capacity"])),
                            max(50, int(body.get("areaSqft") if body.get("areaSqft") is not None else existing["area_sqft"])),
                            max(0, int(body.get("bufferBeforeMins") if body.get("bufferBeforeMins") is not None else existing["buffer_before_mins"])),
                            max(0, int(body.get("bufferAfterMins") if body.get("bufferAfterMins") is not None else existing["buffer_after_mins"])),
                            1 if body.get("requiresApproval", bool(existing["requires_approval"])) else 0,
                            max(0, int(body.get("hourlyCostInr") if body.get("hourlyCostInr") is not None else existing["hourly_cost_inr"])),
                            str(body.get("status") or existing["status"]).upper(),
                            str(body.get("description") if body.get("description") is not None else existing["description"]),
                            str(body.get("accessibilityNotes") if body.get("accessibilityNotes") is not None else existing["accessibility_notes"]),
                            1 if body.get("isActive", bool(existing["is_active"])) else 0,
                            now, fac_id, org_id,
                        ),
                    )
                    if isinstance(body.get("features"), list):
                        conn.execute("DELETE FROM facility_features WHERE facility_id = ?", (fac_id,))
                        for feat in body["features"]:
                            if isinstance(feat, dict) and feat.get("featureLabel"):
                                fk = str(feat.get("featureKey") or feat["featureLabel"]).strip().lower().replace(" ", "_")[:40]
                                conn.execute(
                                    """
                                    INSERT OR IGNORE INTO facility_features
                                    (id, organization_id, facility_id, feature_key, feature_label, feature_value, created_at)
                                    VALUES (?, ?, ?, ?, ?, ?, ?)
                                    """,
                                    (f"ff-{uuid.uuid4().hex[:8]}", org_id, fac_id, fk, str(feat["featureLabel"]), str(feat.get("featureValue") or "Yes"), now),
                                )
                    if body.get("openTime") or body.get("closeTime") or body.get("cancellationCutoffMinutes") is not None:
                        conn.execute(
                            """
                            UPDATE availability_rules SET
                              open_time = COALESCE(?, open_time),
                              close_time = COALESCE(?, close_time),
                              cancellation_cutoff_minutes = COALESCE(?, cancellation_cutoff_minutes),
                              updated_at = ?
                            WHERE facility_id = ? AND organization_id = ?
                            """,
                            (
                                body.get("openTime"),
                                body.get("closeTime"),
                                int(body["cancellationCutoffMinutes"]) if body.get("cancellationCutoffMinutes") is not None else None,
                                now, fac_id, org_id,
                            ),
                        )
                    insert_audit(conn, event="FACILITY_UPDATED", actor_id=str(body.get("actorId") or ""), actor_role=str(body.get("actorRole") or ""), tenant_id=org_id, resource_type="FACILITY", resource_id=fac_id)
                    conn.commit()
                    updated = conn.execute(
                        """
                        SELECT f.*, b.name AS building_name, b.code AS building_code, fl.name AS floor_name, fl.floor_number AS floor_number
                        FROM facilities f JOIN buildings b ON b.id = f.building_id JOIN floors fl ON fl.id = f.floor_id
                        WHERE f.id = ?
                        """,
                        (fac_id,),
                    ).fetchone()
                    return 200, {"ok": True, "facility": _serialize_facility(conn, updated)}

            # -----------------------------------------------------------------
            # RESOURCES / EQUIPMENT: GET / POST / PATCH
            # -----------------------------------------------------------------
            if sub[0] == "resources":
                if method == "GET" and len(sub) == 1:
                    q = (qs.get("q") or [""])[0].strip().lower()
                    cat = (qs.get("category") or [""])[0].strip().upper()
                    start_s = (qs.get("startTime") or [""])[0].strip()
                    end_s = (qs.get("endTime") or [""])[0].strip()
                    clauses = ["organization_id = ?", "is_active = 1"]
                    params = [org_id]
                    if cat and cat != "ALL":
                        clauses.append("category = ?")
                        params.append(cat)
                    if q:
                        clauses.append("(LOWER(name) LIKE ? OR LOWER(code) LIKE ? OR LOWER(notes) LIKE ?)")
                        like = f"%{q}%"
                        params.extend([like, like, like])
                    rows = conn.execute(
                        f"SELECT * FROM resources WHERE {' AND '.join(clauses)} ORDER BY category ASC, name ASC",
                        params,
                    ).fetchall()

                    reserved_map: dict[str, int] = {}
                    s_dt = _parse_iso(start_s)
                    e_dt = _parse_iso(end_s)
                    if s_dt and e_dt:
                        active_bks = conn.execute(
                            """
                            SELECT b.start_time, b.end_time, br.resource_id, br.quantity
                            FROM booking_resources br JOIN bookings b ON b.id = br.booking_id
                            WHERE b.organization_id = ? AND b.status IN ('CONFIRMED', 'PENDING_APPROVAL')
                            """,
                            (org_id,),
                        ).fetchall()
                        for br in active_bks:
                            bs = _parse_iso(br["start_time"])
                            be = _parse_iso(br["end_time"])
                            if bs and be and s_dt < be and e_dt > bs:
                                reserved_map[br["resource_id"]] = reserved_map.get(br["resource_id"], 0) + int(br["quantity"] or 0)

                    items = []
                    for r in rows:
                        in_use = reserved_map.get(r["id"], 0)
                        avail = 0 if r["condition_status"] != "OPERATIONAL" else max(0, int(r["total_quantity"]) - in_use)
                        items.append({
                            "id": r["id"],
                            "organizationId": r["organization_id"],
                            "facilityId": r["facility_id"],
                            "code": r["code"],
                            "name": r["name"],
                            "category": r["category"],
                            "totalQuantity": r["total_quantity"],
                            "reservedQuantity": in_use,
                            "availableQuantity": avail,
                            "unitLabel": r["unit_label"],
                            "conditionStatus": r["condition_status"],
                            "notes": r["notes"],
                            "createdAt": r["created_at"],
                            "updatedAt": r["updated_at"],
                        })
                    return 200, {"ok": True, "items": items}

                if method == "POST" and len(sub) == 1:
                    code = str(body.get("code") or "").strip().upper()
                    name = str(body.get("name") or "").strip()
                    if not code or not name:
                        return 400, {"ok": False, "error": "Resource code and name are required."}
                    rid = f"res-{uuid.uuid4().hex[:10]}"
                    try:
                        conn.execute("BEGIN IMMEDIATE")
                        conn.execute(
                            """
                            INSERT INTO resources
                            (id, organization_id, facility_id, code, name, category, total_quantity, unit_label, condition_status, notes, is_active, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                            """,
                            (
                                rid, org_id, str(body.get("facilityId") or ""), code, name,
                                str(body.get("category") or "AV_PROJECTOR").upper(),
                                max(1, int(body.get("totalQuantity") or 1)),
                                str(body.get("unitLabel") or "units"),
                                str(body.get("conditionStatus") or "OPERATIONAL").upper(),
                                str(body.get("notes") or ""),
                                now, now,
                            ),
                        )
                        insert_audit(conn, event="FACILITY_RESOURCE_CREATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="RESOURCE", resource_id=rid, details={"code": code, "name": name})
                        conn.commit()
                    except sqlite3.IntegrityError:
                        conn.rollback()
                        return 409, {"ok": False, "error": f"Resource code '{code}' already exists in this organization."}
                    return 201, {"ok": True, "resource": {"id": rid, "code": code, "name": name}}

                if method == "PATCH" and len(sub) == 2:
                    rid = urllib.parse.unquote(sub[1])
                    existing = conn.execute("SELECT * FROM resources WHERE id = ? AND organization_id = ?", (rid, org_id)).fetchone()
                    if not existing:
                        return 404, {"ok": False, "error": "Resource not found"}
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        UPDATE resources SET
                          name = ?, category = ?, total_quantity = ?, unit_label = ?, condition_status = ?, notes = ?, facility_id = ?, updated_at = ?
                        WHERE id = ? AND organization_id = ?
                        """,
                        (
                            str(body.get("name") or existing["name"]),
                            str(body.get("category") or existing["category"]).upper(),
                            max(1, int(body.get("totalQuantity") if body.get("totalQuantity") is not None else existing["total_quantity"])),
                            str(body.get("unitLabel") or existing["unit_label"]),
                            str(body.get("conditionStatus") or existing["condition_status"]).upper(),
                            str(body.get("notes") if body.get("notes") is not None else existing["notes"]),
                            str(body.get("facilityId") if body.get("facilityId") is not None else existing["facility_id"]),
                            now, rid, org_id,
                        ),
                    )
                    insert_audit(conn, event="FACILITY_RESOURCE_UPDATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="RESOURCE", resource_id=rid)
                    conn.commit()
                    return 200, {"ok": True}

            # -----------------------------------------------------------------
            # REAL-TIME AVAILABILITY CHECK: GET /v1/facility/availability
            # -----------------------------------------------------------------
            if sub[0] == "availability" and method == "GET":
                fac_id = (qs.get("facilityId") or [""])[0].strip()
                start_s = (qs.get("startTime") or [""])[0].strip()
                end_s = (qs.get("endTime") or [""])[0].strip()
                s_dt = _parse_iso(start_s)
                e_dt = _parse_iso(end_s)
                if not s_dt or not e_dt:
                    return 400, {"ok": False, "error": "Valid ISO startTime and endTime are required."}

                if fac_id:
                    available, conflicts, meta = _check_slot_conflicts(
                        conn, org_id=org_id, facility_id=fac_id, start_dt=s_dt, end_dt=e_dt, requested_resources=[]
                    )
                    alt_slots = [] if available else _find_alternative_slots(
                        conn, org_id=org_id, facility_id=fac_id, desired_start=s_dt,
                        duration_mins=max(30, int((e_dt - s_dt).total_seconds() // 60)), requested_resources=[]
                    )
                    return 200, {"ok": True, "available": available, "conflicts": conflicts, "alternativeSlots": alt_slots, "meta": meta}

                # Check all active facilities in org
                fac_rows = conn.execute(
                    """
                    SELECT f.*, b.name AS building_name, b.code AS building_code, fl.name AS floor_name, fl.floor_number AS floor_number
                    FROM facilities f JOIN buildings b ON b.id = f.building_id JOIN floors fl ON fl.id = f.floor_id
                    WHERE f.organization_id = ? AND f.is_active = 1 ORDER BY f.code ASC
                    """,
                    (org_id,),
                ).fetchall()
                results = []
                for f in fac_rows:
                    ok_slot, conflicts, _ = _check_slot_conflicts(
                        conn, org_id=org_id, facility_id=f["id"], start_dt=s_dt, end_dt=e_dt, requested_resources=[]
                    )
                    results.append({
                        "facility": _serialize_facility(conn, f),
                        "available": ok_slot,
                        "conflicts": conflicts,
                    })
                return 200, {"ok": True, "startTime": s_dt.isoformat(), "endTime": e_dt.isoformat(), "items": results}

            # -----------------------------------------------------------------
            # BOOKINGS ENGINE: GET / POST / PATCH / APPROVE / REJECT / CANCEL
            # -----------------------------------------------------------------
            if sub[0] == "bookings":
                if method == "GET" and len(sub) == 1:
                    fac_id = (qs.get("facilityId") or [""])[0].strip()
                    status_f = (qs.get("status") or [""])[0].strip().upper()
                    user_f = (qs.get("userId") or [""])[0].strip()
                    q = (qs.get("q") or [""])[0].strip().lower()
                    from_s = (qs.get("from") or [""])[0].strip()
                    to_s = (qs.get("to") or [""])[0].strip()
                    page = max(1, int((qs.get("page") or ["1"])[0] or 1))
                    limit = min(200, max(1, int((qs.get("limit") or ["100"])[0] or 100)))

                    clauses = ["bk.organization_id = ?"]
                    params = [org_id]
                    if fac_id and fac_id != "ALL":
                        clauses.append("bk.facility_id = ?")
                        params.append(fac_id)
                    if status_f and status_f != "ALL":
                        clauses.append("bk.status = ?")
                        params.append(status_f)
                    if user_f:
                        clauses.append("bk.requesting_user_id = ?")
                        params.append(user_f)
                    if from_s:
                        clauses.append("bk.end_time >= ?")
                        params.append(from_s)
                    if to_s:
                        clauses.append("bk.start_time <= ?")
                        params.append(to_s)
                    if q:
                        clauses.append("(LOWER(bk.title) LIKE ? OR LOWER(bk.reference_code) LIKE ? OR LOWER(bk.requesting_user_name) LIKE ? OR LOWER(f.name) LIKE ?)")
                        like = f"%{q}%"
                        params.extend([like, like, like, like])

                    where_sql = " AND ".join(clauses)
                    total = conn.execute(
                        f"SELECT COUNT(*) FROM bookings bk JOIN facilities f ON f.id = bk.facility_id WHERE {where_sql}",
                        params,
                    ).fetchone()[0]
                    offset = (page - 1) * limit
                    rows = conn.execute(
                        f"""
                        SELECT bk.*, f.name AS facility_name, f.code AS facility_code, f.facility_type AS facility_type, b.name AS building_name
                        FROM bookings bk
                        JOIN facilities f ON f.id = bk.facility_id
                        JOIN buildings b ON b.id = f.building_id
                        WHERE {where_sql}
                        ORDER BY bk.start_time ASC
                        LIMIT ? OFFSET ?
                        """,
                        [*params, limit, offset],
                    ).fetchall()
                    return 200, {
                        "ok": True,
                        "items": [_serialize_booking(conn, r) for r in rows],
                        "pagination": {"total": total, "page": page, "limit": limit, "totalPages": max(1, (total + limit - 1) // limit)},
                    }

                if method == "GET" and len(sub) == 2:
                    bk_id = urllib.parse.unquote(sub[1])
                    r = conn.execute(
                        """
                        SELECT bk.*, f.name AS facility_name, f.code AS facility_code, f.facility_type AS facility_type, b.name AS building_name
                        FROM bookings bk
                        JOIN facilities f ON f.id = bk.facility_id
                        JOIN buildings b ON b.id = f.building_id
                        WHERE bk.id = ? AND bk.organization_id = ?
                        """,
                        (bk_id, org_id),
                    ).fetchone()
                    if not r:
                        return 404, {"ok": False, "error": "Booking not found"}
                    return 200, {"ok": True, "booking": _serialize_booking(conn, r)}

                if method == "POST" and len(sub) == 1:
                    idem_key = str(body.get("idempotencyKey") or "").strip()
                    if idem_key:
                        dup_row = conn.execute(
                            """
                            SELECT bk.*, f.name AS facility_name, f.code AS facility_code, f.facility_type AS facility_type, b.name AS building_name
                            FROM bookings bk
                            JOIN facilities f ON f.id = bk.facility_id
                            JOIN buildings b ON b.id = f.building_id
                            WHERE bk.organization_id = ? AND bk.idempotency_key = ?
                            """,
                            (org_id, idem_key),
                        ).fetchone()
                        if dup_row:
                            return 200, {"ok": True, "idempotentReplay": True, "booking": _serialize_booking(conn, dup_row)}

                    fac_id = str(body.get("facilityId") or "").strip()
                    title = str(body.get("title") or "").strip()
                    start_dt = _parse_iso(str(body.get("startTime") or ""))
                    end_dt = _parse_iso(str(body.get("endTime") or ""))
                    part_count = max(1, int(body.get("participantCount") or 1))
                    priority = str(body.get("priority") or "NORMAL").upper()
                    alloc_mode = str(body.get("allocationMode") or "MANUAL").upper()
                    override_reason = str(body.get("overrideReason") or "").strip()
                    is_admin = bool(body.get("isAdmin"))
                    req_resources = body.get("resources") if isinstance(body.get("resources"), list) else []
                    recurrence = body.get("recurrence") if isinstance(body.get("recurrence"), dict) else {}
                    freq = str(recurrence.get("frequency") or "NONE").upper()
                    occurrences = min(12, max(1, int(recurrence.get("occurrences") or 1))) if freq != "NONE" else 1

                    if not fac_id or not title or not start_dt or not end_dt:
                        return 400, {"ok": False, "error": "facilityId, title, startTime, and endTime are required."}
                    if end_dt <= start_dt:
                        return 400, {"ok": False, "error": "End time must be after start time."}

                    allow_override = alloc_mode == "ADMIN_OVERRIDE" and is_admin and bool(override_reason)
                    if alloc_mode == "ADMIN_OVERRIDE" and (not is_admin or not override_reason):
                        return 403, {"ok": False, "error": "Authorized administrator privileges and an explicit override reason are required for policy overrides."}
                    allow_maint_override = allow_override and bool(body.get("allowMaintenanceOverride"))

                    # Atomic serializable booking transaction
                    conn.execute("BEGIN IMMEDIATE")
                    fac = conn.execute("SELECT * FROM facilities WHERE id = ? AND organization_id = ?", (fac_id, org_id)).fetchone()
                    if not fac or not bool(fac["is_active"]):
                        conn.rollback()
                        return 404, {"ok": False, "error": "Selected facility not found in organization."}
                    if part_count > int(fac["capacity"]) and not allow_override:
                        conn.rollback()
                        return 400, {
                            "ok": False,
                            "error": f"Participant count ({part_count}) exceeds {fac['name']} capacity ({fac['capacity']}).",
                        }

                    settings_row = conn.execute("SELECT * FROM facility_scheduler_settings WHERE organization_id = ?", (org_id,)).fetchone()
                    require_all = bool(settings_row["require_approval_for_all"]) if settings_row else False

                    step_days = 1 if freq == "DAILY" else (14 if freq == "BIWEEKLY" else (7 if freq == "WEEKLY" else 0))
                    series_id = f"ser-{uuid.uuid4().hex[:10]}" if occurrences > 1 else ""
                    created_ids: list[str] = []

                    # Auto-confirm only if admin confirms immediately OR facility does not require approval
                    auto_confirm = is_admin or (not bool(fac["requires_approval"]) and not require_all)
                    initial_status = "CONFIRMED" if auto_confirm else "PENDING_APPROVAL"

                    for occ_idx in range(occurrences):
                        occ_start = start_dt + timedelta(days=occ_idx * step_days)
                        occ_end = end_dt + timedelta(days=occ_idx * step_days)
                        ok_slot, conflicts, _ = _check_slot_conflicts(
                            conn,
                            org_id=org_id,
                            facility_id=fac_id,
                            start_dt=occ_start,
                            end_dt=occ_end,
                            requested_resources=req_resources,
                            allow_override=allow_override,
                            allow_maintenance_override=allow_maint_override,
                        )
                        if not ok_slot:
                            conn.rollback()
                            alt_slots = _find_alternative_slots(
                                conn, org_id=org_id, facility_id=fac_id, desired_start=occ_start,
                                duration_mins=max(30, int((occ_end - occ_start).total_seconds() // 60)),
                                requested_resources=req_resources,
                            )
                            return 409, {
                                "ok": False,
                                "error": conflicts[0]["message"] if conflicts else "Booking slot conflict detected.",
                                "occurrenceIndex": occ_idx + 1,
                                "conflicts": conflicts,
                                "alternativeSlots": alt_slots,
                            }

                        bk_id = f"bk-{uuid.uuid4().hex[:10]}"
                        ref_code = f"FAC-{datetime.now(timezone.utc).year}-{uuid.uuid4().hex[:5].upper()}"
                        occ_idem = idem_key if occ_idx == 0 and idem_key else None
                        conn.execute(
                            """
                            INSERT INTO bookings
                            (id, organization_id, reference_code, idempotency_key, series_id, facility_id,
                             requesting_user_id, requesting_user_name, requesting_user_email, title, description,
                             start_time, end_time, buffer_before_mins, buffer_after_mins, participant_count,
                             priority, allocation_mode, override_reason, status, recurrence_rule_json, ai_suggestion_id,
                             created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                bk_id, org_id, ref_code, occ_idem, series_id, fac_id,
                                str(body.get("requestingUserId") or ""),
                                str(body.get("requestingUserName") or ""),
                                str(body.get("requestingUserEmail") or ""),
                                title if occurrences == 1 else f"{title} (#{occ_idx + 1}/{occurrences})",
                                str(body.get("description") or ""),
                                occ_start.isoformat(),
                                occ_end.isoformat(),
                                int(fac["buffer_before_mins"] or 0),
                                int(fac["buffer_after_mins"] or 0),
                                part_count,
                                priority,
                                alloc_mode,
                                override_reason,
                                initial_status,
                                json.dumps({"frequency": freq, "occurrences": occurrences, "index": occ_idx + 1}),
                                str(body.get("aiSuggestionId") or ""),
                                now, now,
                            ),
                        )
                        for rq in req_resources:
                            rid = str(rq.get("resourceId") or "").strip()
                            qty = max(1, int(rq.get("quantity") or 1))
                            if rid:
                                conn.execute(
                                    """
                                    INSERT INTO booking_resources (id, organization_id, booking_id, resource_id, quantity, created_at)
                                    VALUES (?, ?, ?, ?, ?, ?)
                                    """,
                                    (f"br-{uuid.uuid4().hex[:10]}", org_id, bk_id, rid, qty, now),
                                )
                        conn.execute(
                            """
                            INSERT INTO booking_approvals
                            (id, organization_id, booking_id, step_order, approver_id, approver_name, approver_role, decision, remarks, decided_at, created_at)
                            VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                f"bka-{uuid.uuid4().hex[:10]}", org_id, bk_id,
                                str(body.get("requestingUserId") or "") if auto_confirm else "",
                                str(body.get("requestingUserName") or "") if auto_confirm else "Awaiting Reviewer",
                                str(body.get("actorRole") or "") if auto_confirm else "ADMIN",
                                "OVERRIDDEN" if allow_override else ("APPROVED" if auto_confirm else "PENDING"),
                                override_reason if allow_override else ("Auto-confirmed per facility policy." if auto_confirm else "Submitted for administrative approval."),
                                now if auto_confirm else "",
                                now,
                            ),
                        )
                        created_ids.append(bk_id)

                    primary_id = created_ids[0]
                    # Notifications
                    insert_notification(
                        conn,
                        user_id=str(body.get("requestingUserId") or ""),
                        title=f"Booking {initial_status.replace('_', ' ').title()}: {title}",
                        message=f"{fac['name']} reserved from {start_dt.isoformat()} to {end_dt.isoformat()} ({len(created_ids)} session(s)).",
                        category="SUCCESS" if initial_status == "CONFIRMED" else "INFO",
                        event_type="FACILITY_BOOKING_CREATED",
                        reference_id=primary_id,
                    )
                    if initial_status == "PENDING_APPROVAL":
                        insert_notification(
                            conn,
                            recipient_role="ADMIN",
                            title=f"Facility Approval Needed: {title}",
                            message=f"{body.get('requestingUserName') or 'User'} requested {fac['name']} ({part_count} attendees).",
                            category="INFO",
                            event_type="FACILITY_BOOKING_PENDING",
                            reference_id=primary_id,
                        )
                    insert_audit(
                        conn,
                        event="FACILITY_BOOKING_OVERRIDDEN" if allow_override else "FACILITY_BOOKING_CREATED",
                        actor_id=str(body.get("requestingUserId") or ""),
                        actor_role=str(body.get("actorRole") or ""),
                        tenant_id=org_id,
                        resource_type="BOOKING",
                        resource_id=primary_id,
                        details={"facilityId": fac_id, "occurrences": len(created_ids), "status": initial_status, "allocationMode": alloc_mode},
                    )
                    conn.commit()

                    created_rows = conn.execute(
                        f"""
                        SELECT bk.*, f.name AS facility_name, f.code AS facility_code, f.facility_type AS facility_type, b.name AS building_name
                        FROM bookings bk
                        JOIN facilities f ON f.id = bk.facility_id
                        JOIN buildings b ON b.id = f.building_id
                        WHERE bk.id IN ({','.join(['?'] * len(created_ids))})
                        ORDER BY bk.start_time ASC
                        """,
                        created_ids,
                    ).fetchall()
                    serialized = [_serialize_booking(conn, r) for r in created_rows]
                    return 201, {"ok": True, "booking": serialized[0], "bookings": serialized}

                # Reschedule / Edit Booking (supports Calendar drag-and-drop & Manual edit)
                if method == "PATCH" and len(sub) == 2:
                    bk_id = urllib.parse.unquote(sub[1])
                    existing = conn.execute("SELECT * FROM bookings WHERE id = ? AND organization_id = ?", (bk_id, org_id)).fetchone()
                    if not existing:
                        return 404, {"ok": False, "error": "Booking not found"}
                    if existing["status"] in ("CANCELLED", "REJECTED"):
                        return 400, {"ok": False, "error": f"Cannot modify a {existing['status']} booking."}
                    is_admin = bool(body.get("isAdmin"))
                    actor_id = str(body.get("actorId") or "")
                    if not is_admin and existing["requesting_user_id"] != actor_id:
                        return 403, {"ok": False, "error": "Forbidden: Only the booking owner or an administrator may modify this booking."}

                    new_fac_id = str(body.get("facilityId") or existing["facility_id"]).strip()
                    new_s = _parse_iso(str(body.get("startTime") or existing["start_time"]))
                    new_e = _parse_iso(str(body.get("endTime") or existing["end_time"]))
                    new_part = max(1, int(body.get("participantCount") if body.get("participantCount") is not None else existing["participant_count"]))
                    if not new_s or not new_e or new_e <= new_s:
                        return 400, {"ok": False, "error": "Valid startTime and endTime are required."}

                    res_items = [
                        {"resourceId": r["resource_id"], "quantity": r["quantity"]}
                        for r in conn.execute("SELECT resource_id, quantity FROM booking_resources WHERE booking_id = ?", (bk_id,)).fetchall()
                    ]
                    if isinstance(body.get("resources"), list):
                        res_items = body["resources"]

                    conn.execute("BEGIN IMMEDIATE")
                    fac = conn.execute("SELECT * FROM facilities WHERE id = ? AND organization_id = ?", (new_fac_id, org_id)).fetchone()
                    if not fac:
                        conn.rollback()
                        return 404, {"ok": False, "error": "Target facility not found."}
                    if new_part > int(fac["capacity"]):
                        conn.rollback()
                        return 400, {"ok": False, "error": f"Participant count ({new_part}) exceeds {fac['name']} capacity ({fac['capacity']})."}

                    ok_slot, conflicts, _ = _check_slot_conflicts(
                        conn, org_id=org_id, facility_id=new_fac_id, start_dt=new_s, end_dt=new_e,
                        requested_resources=res_items, exclude_booking_id=bk_id,
                    )
                    if not ok_slot:
                        conn.rollback()
                        return 409, {"ok": False, "error": conflicts[0]["message"], "conflicts": conflicts}

                    conn.execute(
                        """
                        UPDATE bookings SET
                          facility_id = ?, title = ?, description = ?, start_time = ?, end_time = ?,
                          participant_count = ?, priority = ?, updated_at = ?
                        WHERE id = ? AND organization_id = ?
                        """,
                        (
                            new_fac_id,
                            str(body.get("title") or existing["title"]),
                            str(body.get("description") if body.get("description") is not None else existing["description"]),
                            new_s.isoformat(), new_e.isoformat(),
                            new_part,
                            str(body.get("priority") or existing["priority"]).upper(),
                            now, bk_id, org_id,
                        ),
                    )
                    if isinstance(body.get("resources"), list):
                        conn.execute("DELETE FROM booking_resources WHERE booking_id = ?", (bk_id,))
                        for rq in res_items:
                            rid = str(rq.get("resourceId") or "").strip()
                            qty = max(1, int(rq.get("quantity") or 1))
                            if rid:
                                conn.execute(
                                    "INSERT INTO booking_resources (id, organization_id, booking_id, resource_id, quantity, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                                    (f"br-{uuid.uuid4().hex[:10]}", org_id, bk_id, rid, qty, now),
                                )
                    insert_audit(conn, event="FACILITY_BOOKING_UPDATED", actor_id=actor_id, tenant_id=org_id, resource_type="BOOKING", resource_id=bk_id, details={"startTime": new_s.isoformat(), "endTime": new_e.isoformat(), "facilityId": new_fac_id})
                    conn.commit()
                    updated = conn.execute(
                        """
                        SELECT bk.*, f.name AS facility_name, f.code AS facility_code, f.facility_type AS facility_type, b.name AS building_name
                        FROM bookings bk JOIN facilities f ON f.id = bk.facility_id JOIN buildings b ON b.id = f.building_id
                        WHERE bk.id = ?
                        """,
                        (bk_id,),
                    ).fetchone()
                    return 200, {"ok": True, "booking": _serialize_booking(conn, updated)}

                # Approve Booking: POST /v1/facility/bookings/:id/approve
                if method == "POST" and len(sub) == 3 and sub[2] == "approve":
                    bk_id = urllib.parse.unquote(sub[1])
                    conn.execute("BEGIN IMMEDIATE")
                    bk = conn.execute("SELECT * FROM bookings WHERE id = ? AND organization_id = ?", (bk_id, org_id)).fetchone()
                    if not bk:
                        conn.rollback()
                        return 404, {"ok": False, "error": "Booking not found"}
                    if bk["status"] in ("CANCELLED", "REJECTED"):
                        conn.rollback()
                        return 400, {"ok": False, "error": f"Cannot approve a {bk['status']} booking."}

                    s_dt = _parse_iso(bk["start_time"])
                    e_dt = _parse_iso(bk["end_time"])
                    res_items = [{"resourceId": r["resource_id"], "quantity": r["quantity"]} for r in conn.execute("SELECT resource_id, quantity FROM booking_resources WHERE booking_id = ?", (bk_id,)).fetchall()]
                    ok_slot, conflicts, _ = _check_slot_conflicts(
                        conn, org_id=org_id, facility_id=bk["facility_id"], start_dt=s_dt, end_dt=e_dt,
                        requested_resources=res_items, exclude_booking_id=bk_id,
                        allow_override=bool(body.get("overridePolicy")),
                    )
                    if not ok_slot:
                        conn.rollback()
                        return 409, {"ok": False, "error": conflicts[0]["message"], "conflicts": conflicts}

                    conn.execute("UPDATE bookings SET status = 'CONFIRMED', updated_at = ? WHERE id = ?", (now, bk_id))
                    conn.execute(
                        """
                        INSERT INTO booking_approvals
                        (id, organization_id, booking_id, step_order, approver_id, approver_name, approver_role, decision, remarks, decided_at, created_at)
                        VALUES (?, ?, ?, 2, ?, ?, ?, 'APPROVED', ?, ?, ?)
                        """,
                        (f"bka-{uuid.uuid4().hex[:10]}", org_id, bk_id, str(body.get("actorId") or ""), str(body.get("actorName") or "Admin"), str(body.get("actorRole") or "ADMIN"), str(body.get("remarks") or "Approved by administrator."), now, now),
                    )
                    insert_notification(
                        conn,
                        user_id=bk["requesting_user_id"],
                        title=f"Booking Approved: {bk['title']}",
                        message=f"Reservation {bk['reference_code']} has been confirmed.",
                        category="SUCCESS",
                        event_type="FACILITY_BOOKING_APPROVED",
                        reference_id=bk_id,
                    )
                    insert_audit(conn, event="FACILITY_BOOKING_APPROVED", actor_id=str(body.get("actorId") or ""), actor_role=str(body.get("actorRole") or ""), tenant_id=org_id, resource_type="BOOKING", resource_id=bk_id)
                    conn.commit()
                    return 200, {"ok": True, "status": "CONFIRMED"}

                # Reject Booking: POST /v1/facility/bookings/:id/reject
                if method == "POST" and len(sub) == 3 and sub[2] == "reject":
                    bk_id = urllib.parse.unquote(sub[1])
                    remarks = str(body.get("remarks") or "Declined by facility administrator.").strip()
                    conn.execute("BEGIN IMMEDIATE")
                    bk = conn.execute("SELECT * FROM bookings WHERE id = ? AND organization_id = ?", (bk_id, org_id)).fetchone()
                    if not bk:
                        conn.rollback()
                        return 404, {"ok": False, "error": "Booking not found"}
                    conn.execute("UPDATE bookings SET status = 'REJECTED', updated_at = ? WHERE id = ?", (now, bk_id))
                    conn.execute(
                        """
                        INSERT INTO booking_approvals
                        (id, organization_id, booking_id, step_order, approver_id, approver_name, approver_role, decision, remarks, decided_at, created_at)
                        VALUES (?, ?, ?, 2, ?, ?, ?, 'REJECTED', ?, ?, ?)
                        """,
                        (f"bka-{uuid.uuid4().hex[:10]}", org_id, bk_id, str(body.get("actorId") or ""), str(body.get("actorName") or "Admin"), str(body.get("actorRole") or "ADMIN"), remarks, now, now),
                    )
                    insert_notification(
                        conn,
                        user_id=bk["requesting_user_id"],
                        title=f"Booking Declined: {bk['title']}",
                        message=f"Reservation {bk['reference_code']} was declined. {remarks}",
                        category="ERROR",
                        event_type="FACILITY_BOOKING_REJECTED",
                        reference_id=bk_id,
                    )
                    insert_audit(conn, event="FACILITY_BOOKING_REJECTED", actor_id=str(body.get("actorId") or ""), actor_role=str(body.get("actorRole") or ""), tenant_id=org_id, resource_type="BOOKING", resource_id=bk_id, details={"remarks": remarks})
                    conn.commit()
                    return 200, {"ok": True, "status": "REJECTED"}

                # Cancel Booking: POST /v1/facility/bookings/:id/cancel
                if method == "POST" and len(sub) == 3 and sub[2] == "cancel":
                    bk_id = urllib.parse.unquote(sub[1])
                    reason = str(body.get("reason") or "Cancelled by user.").strip()
                    actor_id = str(body.get("actorId") or "")
                    is_admin = bool(body.get("isAdmin"))
                    conn.execute("BEGIN IMMEDIATE")
                    bk = conn.execute("SELECT * FROM bookings WHERE id = ? AND organization_id = ?", (bk_id, org_id)).fetchone()
                    if not bk:
                        conn.rollback()
                        return 404, {"ok": False, "error": "Booking not found"}
                    if not is_admin and bk["requesting_user_id"] != actor_id:
                        conn.rollback()
                        return 403, {"ok": False, "error": "Forbidden: You can only cancel your own reservations."}
                    if bk["status"] == "CANCELLED":
                        conn.rollback()
                        return 400, {"ok": False, "error": "Booking is already cancelled."}

                    # Cancellation cutoff policy for non-admins
                    if not is_admin and bk["status"] == "CONFIRMED":
                        rule = conn.execute(
                            "SELECT cancellation_cutoff_minutes FROM availability_rules WHERE facility_id = ? AND is_active = 1 LIMIT 1",
                            (bk["facility_id"],),
                        ).fetchone()
                        cutoff = int(rule["cancellation_cutoff_minutes"]) if rule else 60
                        s_dt = _parse_iso(bk["start_time"])
                        if s_dt and (s_dt - datetime.now(timezone.utc)).total_seconds() < cutoff * 60:
                            conn.rollback()
                            return 400, {
                                "ok": False,
                                "error": f"Cancellation cutoff policy: confirmed bookings cannot be self-cancelled within {cutoff} minutes of start time. Please contact an administrator.",
                            }

                    conn.execute(
                        "UPDATE bookings SET status = 'CANCELLED', cancellation_reason = ?, cancelled_by = ?, cancelled_at = ?, updated_at = ? WHERE id = ?",
                        (reason, str(body.get("actorName") or actor_id), now, now, bk_id),
                    )
                    conn.execute(
                        """
                        INSERT INTO booking_approvals
                        (id, organization_id, booking_id, step_order, approver_id, approver_name, approver_role, decision, remarks, decided_at, created_at)
                        VALUES (?, ?, ?, 3, ?, ?, ?, 'CANCELLED', ?, ?, ?)
                        """,
                        (f"bka-{uuid.uuid4().hex[:10]}", org_id, bk_id, actor_id, str(body.get("actorName") or actor_id), str(body.get("actorRole") or ""), reason, now, now),
                    )
                    insert_notification(
                        conn,
                        user_id=bk["requesting_user_id"],
                        title=f"Booking Cancelled: {bk['title']}",
                        message=f"Reservation {bk['reference_code']} was cancelled. Reason: {reason}",
                        category="WARNING",
                        event_type="FACILITY_BOOKING_CANCELLED",
                        reference_id=bk_id,
                    )
                    insert_audit(conn, event="FACILITY_BOOKING_CANCELLED", actor_id=actor_id, tenant_id=org_id, resource_type="BOOKING", resource_id=bk_id, details={"reason": reason})
                    conn.commit()
                    return 200, {"ok": True, "status": "CANCELLED"}

            # -----------------------------------------------------------------
            # MAINTENANCE MANAGEMENT: GET / POST / PATCH
            # -----------------------------------------------------------------
            if sub[0] == "maintenance":
                if method == "GET" and len(sub) == 1:
                    rows = conn.execute(
                        """
                        SELECT blk.*, f.name AS facility_name, f.code AS facility_code
                        FROM facility_blocks blk
                        JOIN facilities f ON f.id = blk.facility_id
                        WHERE blk.organization_id = ?
                        ORDER BY blk.start_time DESC
                        LIMIT 200
                        """,
                        (org_id,),
                    ).fetchall()
                    return 200, {
                        "ok": True,
                        "items": [
                            {
                                "id": r["id"],
                                "organizationId": r["organization_id"],
                                "facilityId": r["facility_id"],
                                "facilityName": r["facility_name"],
                                "facilityCode": r["facility_code"],
                                "title": r["title"],
                                "reason": r["reason"],
                                "blockType": r["block_type"],
                                "startTime": r["start_time"],
                                "endTime": r["end_time"],
                                "status": r["status"],
                                "assignedTo": r["assigned_to"],
                                "createdBy": r["created_by"],
                                "createdAt": r["created_at"],
                            }
                            for r in rows
                        ],
                    }

                if method == "POST" and len(sub) == 1:
                    fac_id = str(body.get("facilityId") or "").strip()
                    title = str(body.get("title") or "").strip()
                    s_dt = _parse_iso(str(body.get("startTime") or ""))
                    e_dt = _parse_iso(str(body.get("endTime") or ""))
                    if not fac_id or not title or not s_dt or not e_dt or e_dt <= s_dt:
                        return 400, {"ok": False, "error": "Valid facilityId, title, startTime, and endTime are required."}
                    fac = conn.execute("SELECT id, name FROM facilities WHERE id = ? AND organization_id = ?", (fac_id, org_id)).fetchone()
                    if not fac:
                        return 404, {"ok": False, "error": "Facility not found"}

                    blk_id = f"blk-{uuid.uuid4().hex[:10]}"
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO facility_blocks
                        (id, organization_id, facility_id, title, reason, block_type, start_time, end_time, status, assigned_to, created_by, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            blk_id, org_id, fac_id, title, str(body.get("reason") or ""),
                            str(body.get("blockType") or "MAINTENANCE").upper(),
                            s_dt.isoformat(), e_dt.isoformat(),
                            str(body.get("status") or "SCHEDULED").upper(),
                            str(body.get("assignedTo") or "Facilities Maintenance Team"),
                            str(body.get("actorId") or ""),
                            now, now,
                        ),
                    )
                    # Check any existing bookings impacted by this blackout window & emit alerts
                    impacted = conn.execute(
                        "SELECT id, reference_code, title, requesting_user_id, start_time, end_time FROM bookings WHERE organization_id = ? AND facility_id = ? AND status IN ('CONFIRMED', 'PENDING_APPROVAL')",
                        (org_id, fac_id),
                    ).fetchall()
                    impacted_refs = []
                    for bk in impacted:
                        bs = _parse_iso(bk["start_time"])
                        be = _parse_iso(bk["end_time"])
                        if bs and be and s_dt < be and e_dt > bs:
                            impacted_refs.append(bk["reference_code"])
                            insert_notification(
                                conn,
                                user_id=bk["requesting_user_id"],
                                title=f"Maintenance Conflict Alert: {fac['name']}",
                                message=f"Scheduled {title} overlaps your reservation {bk['reference_code']} ({bk['title']}).",
                                category="WARNING",
                                event_type="FACILITY_MAINTENANCE_CONFLICT",
                                reference_id=bk["id"],
                            )
                    insert_notification(
                        conn,
                        recipient_role="ADMIN",
                        title=f"Maintenance Scheduled: {fac['name']}",
                        message=f"{title} ({s_dt.isoformat()} to {e_dt.isoformat()}). Impacted bookings: {len(impacted_refs)}.",
                        category="INFO",
                        event_type="FACILITY_MAINTENANCE_CREATED",
                        reference_id=blk_id,
                    )
                    insert_audit(conn, event="FACILITY_MAINTENANCE_CREATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="MAINTENANCE", resource_id=blk_id, details={"facilityId": fac_id, "impactedBookings": impacted_refs})
                    conn.commit()
                    return 201, {"ok": True, "blockId": blk_id, "impactedBookings": impacted_refs}

                if method == "PATCH" and len(sub) == 2:
                    blk_id = urllib.parse.unquote(sub[1])
                    existing = conn.execute("SELECT * FROM facility_blocks WHERE id = ? AND organization_id = ?", (blk_id, org_id)).fetchone()
                    if not existing:
                        return 404, {"ok": False, "error": "Maintenance block not found"}
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        "UPDATE facility_blocks SET status = ?, assigned_to = ?, reason = ?, updated_at = ? WHERE id = ? AND organization_id = ?",
                        (
                            str(body.get("status") or existing["status"]).upper(),
                            str(body.get("assignedTo") if body.get("assignedTo") is not None else existing["assigned_to"]),
                            str(body.get("reason") if body.get("reason") is not None else existing["reason"]),
                            now, blk_id, org_id,
                        ),
                    )
                    insert_audit(conn, event="FACILITY_MAINTENANCE_UPDATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="MAINTENANCE", resource_id=blk_id, details={"status": body.get("status")})
                    conn.commit()
                    return 200, {"ok": True}

            # -----------------------------------------------------------------
            # AI DETERMINISTIC SCORING ENGINE: POST /v1/facility/ai/suggest
            # -----------------------------------------------------------------
            if sub[0] == "ai" and len(sub) >= 2 and sub[1] == "suggest" and method == "POST":
                s_dt = _parse_iso(str(body.get("startTime") or ""))
                e_dt = _parse_iso(str(body.get("endTime") or ""))
                part_count = max(1, int(body.get("participantCount") or 1))
                desired_type = str(body.get("facilityType") or "").strip().upper()
                req_resources = body.get("resources") if isinstance(body.get("resources"), list) else []
                prompt_text = str(body.get("promptText") or "").strip()

                if not s_dt or not e_dt or e_dt <= s_dt:
                    return 400, {"ok": False, "error": "Valid startTime and endTime are required for AI recommendation scoring."}

                dur_mins = max(30, int((e_dt - s_dt).total_seconds() // 60))
                s_row = conn.execute("SELECT scoring_weights_json FROM facility_scheduler_settings WHERE organization_id = ?", (org_id,)).fetchone()
                weights = json.loads(s_row["scoring_weights_json"]) if s_row else {"availability": 35, "capacityFit": 25, "equipmentMatch": 20, "bufferSafety": 10, "costEfficiency": 10}
                if isinstance(body.get("weights"), dict):
                    weights.update(body["weights"])

                fac_rows = conn.execute(
                    """
                    SELECT f.*, b.name AS building_name, b.code AS building_code, fl.name AS floor_name, fl.floor_number AS floor_number
                    FROM facilities f JOIN buildings b ON b.id = f.building_id JOIN floors fl ON fl.id = f.floor_id
                    WHERE f.organization_id = ? AND f.is_active = 1
                    """,
                    (org_id,),
                ).fetchall()

                scored = []
                conflict_explanations = []
                alt_suggestions = []

                for f in fac_rows:
                    cap = int(f["capacity"] or 1)
                    ok_slot, conflicts, _ = _check_slot_conflicts(
                        conn, org_id=org_id, facility_id=f["id"], start_dt=s_dt, end_dt=e_dt, requested_resources=req_resources
                    )
                    reasons = []
                    # Score calculation (normalized 0..100 based on configurable weights)
                    w_avail = float(weights.get("availability", 35))
                    w_cap = float(weights.get("capacityFit", 25))
                    w_eq = float(weights.get("equipmentMatch", 20))
                    w_buf = float(weights.get("bufferSafety", 10))
                    w_cost = float(weights.get("costEfficiency", 10))

                    avail_score = w_avail if ok_slot else 0.0
                    if cap >= part_count:
                        ratio = part_count / cap
                        cap_score = w_cap * (0.65 + 0.35 * ratio)
                        reasons.append(f"Capacity {cap} fits {part_count} participants ({int(ratio * 100)}% seat efficiency).")
                    else:
                        cap_score = 0.0
                        reasons.append(f"Under-capacity: holds {cap} vs {part_count} requested.")

                    type_bonus = 8.0 if (not desired_type or desired_type == "ALL" or f["facility_type"] == desired_type) else 0.0
                    if desired_type and desired_type != "ALL" and f["facility_type"] == desired_type:
                        reasons.append(f"Exact facility category match ({f['facility_type']}).")

                    eq_conflicts = [c for c in conflicts if c.get("type") in ("EQUIPMENT_CONFLICT", "RESOURCE_UNAVAILABLE")]
                    eq_score = w_eq if not eq_conflicts else 0.0
                    if req_resources and not eq_conflicts:
                        reasons.append("All requested equipment units are operational and unreserved.")

                    buf_score = w_buf if ok_slot else 0.0
                    cost_score = w_cost * (1.0 - min(1.0, float(f["hourly_cost_inr"] or 0) / 5000.0))

                    total_score = round(min(100.0, avail_score + cap_score + eq_score + buf_score + cost_score + type_bonus), 1)

                    if not ok_slot:
                        conflict_explanations.append({
                            "facilityId": f["id"],
                            "facilityName": f["name"],
                            "reasons": [c["message"] for c in conflicts],
                        })
                        if cap >= part_count:
                            alts = _find_alternative_slots(
                                conn, org_id=org_id, facility_id=f["id"], desired_start=s_dt,
                                duration_mins=dur_mins, requested_resources=req_resources, limit=2,
                            )
                            for a in alts:
                                alt_suggestions.append({
                                    "facilityId": f["id"],
                                    "facilityName": f["name"],
                                    "facilityCode": f["code"],
                                    "startTime": a["startTime"],
                                    "endTime": a["endTime"],
                                    "reason": f"Open window found for {f['name']} (Capacity {cap}).",
                                })

                    scored.append({
                        "facility": _serialize_facility(conn, f),
                        "available": ok_slot and cap >= part_count,
                        "score": total_score,
                        "capacityRatioPct": min(100, int((part_count / cap) * 100)) if cap else 0,
                        "reasons": reasons,
                        "conflicts": conflicts,
                    })

                scored.sort(key=lambda x: (1 if x["available"] else 0, x["score"]), reverse=True)
                top_rec = scored[0]["facility"]["id"] if scored and scored[0]["available"] else ""
                sugg_id = f"ais-{uuid.uuid4().hex[:10]}"
                conn.execute("BEGIN IMMEDIATE")
                conn.execute(
                    """
                    INSERT INTO ai_suggestions
                    (id, organization_id, requested_by, prompt_text, requirements_json, weights_json,
                     recommended_facility_id, recommendations_json, alternative_slots_json, conflict_explanations_json, model_used, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        sugg_id, org_id, str(body.get("actorId") or ""), prompt_text,
                        json.dumps({"startTime": s_dt.isoformat(), "endTime": e_dt.isoformat(), "participantCount": part_count, "facilityType": desired_type}),
                        json.dumps(weights),
                        top_rec,
                        json.dumps([{"facilityId": s["facility"]["id"], "score": s["score"], "available": s["available"]} for s in scored[:5]]),
                        json.dumps(alt_suggestions[:6]),
                        json.dumps(conflict_explanations[:8]),
                        str(body.get("modelUsed") or "deterministic-hybrid"),
                        now,
                    ),
                )
                conn.commit()
                return 200, {
                    "ok": True,
                    "suggestionId": sugg_id,
                    "weightsUsed": weights,
                    "recommendations": scored,
                    "alternativeSlots": alt_suggestions[:6],
                    "conflictExplanations": conflict_explanations,
                }

            # -----------------------------------------------------------------
            # UTILIZATION ANALYTICS: GET /v1/facility/analytics/utilization
            # -----------------------------------------------------------------
            if sub[0] == "analytics" and len(sub) >= 2 and sub[1] == "utilization" and method == "GET":
                facilities = conn.execute("SELECT id, name, code, facility_type, capacity, status FROM facilities WHERE organization_id = ? AND is_active = 1", (org_id,)).fetchall()
                bookings = conn.execute("SELECT * FROM bookings WHERE organization_id = ?", (org_id,)).fetchall()
                blocks = conn.execute("SELECT * FROM facility_blocks WHERE organization_id = ?", (org_id,)).fetchall()
                resources = conn.execute("SELECT id, name, category, total_quantity FROM resources WHERE organization_id = ? AND is_active = 1", (org_id,)).fetchall()

                status_counts = {"CONFIRMED": 0, "PENDING_APPROVAL": 0, "REJECTED": 0, "CANCELLED": 0, "COMPLETED": 0}
                mode_counts = {"AI": 0, "MANUAL": 0, "ADMIN_OVERRIDE": 0}
                fac_hours: dict[str, float] = {f["id"]: 0.0 for f in facilities}
                hour_buckets = {f"{h:02d}:00": 0 for h in range(7, 22)}

                total_hours = 0.0
                for b in bookings:
                    st = b["status"]
                    status_counts[st] = status_counts.get(st, 0) + 1
                    am = b["allocation_mode"]
                    mode_counts[am] = mode_counts.get(am, 0) + 1
                    if st in ("CONFIRMED", "COMPLETED", "PENDING_APPROVAL"):
                        s_dt = _parse_iso(b["start_time"])
                        e_dt = _parse_iso(b["end_time"])
                        if s_dt and e_dt and e_dt > s_dt:
                            hrs = (e_dt - s_dt).total_seconds() / 3600.0
                            total_hours += hrs
                            fac_hours[b["facility_id"]] = fac_hours.get(b["facility_id"], 0.0) + hrs
                            hk = f"{s_dt.hour:02d}:00"
                            if hk in hour_buckets:
                                hour_buckets[hk] += 1

                fac_breakdown = []
                weekly_capacity_hrs = 70.0  # 10h/day * 7 days baseline
                for f in facilities:
                    hrs = round(fac_hours.get(f["id"], 0.0), 1)
                    util_pct = min(100.0, round((hrs / weekly_capacity_hrs) * 100.0, 1))
                    fac_breakdown.append({
                        "facilityId": f["id"],
                        "code": f["code"],
                        "name": f["name"],
                        "facilityType": f["facility_type"],
                        "capacity": f["capacity"],
                        "status": f["status"],
                        "bookedHours": hrs,
                        "utilizationPct": util_pct,
                    })

                res_usage_rows = conn.execute(
                    """
                    SELECT br.resource_id, SUM(br.quantity) AS total_requested, COUNT(*) AS booking_count
                    FROM booking_resources br JOIN bookings b ON b.id = br.booking_id
                    WHERE b.organization_id = ? AND b.status IN ('CONFIRMED', 'PENDING_APPROVAL', 'COMPLETED')
                    GROUP BY br.resource_id
                    """,
                    (org_id,),
                ).fetchall()
                res_map = {r["resource_id"]: {"requested": int(r["total_requested"] or 0), "bookings": int(r["booking_count"] or 0)} for r in res_usage_rows}
                equipment_breakdown = [
                    {
                        "resourceId": r["id"],
                        "name": r["name"],
                        "category": r["category"],
                        "totalQuantity": r["total_quantity"],
                        "bookingsCount": res_map.get(r["id"], {}).get("bookings", 0),
                        "unitsAllocated": res_map.get(r["id"], {}).get("requested", 0),
                    }
                    for r in resources
                ]

                avg_util = round(sum(x["utilizationPct"] for x in fac_breakdown) / max(1, len(fac_breakdown)), 1)
                return 200, {
                    "ok": True,
                    "analytics": {
                        "totalFacilities": len(facilities),
                        "totalBookings": len(bookings),
                        "totalBookedHours": round(total_hours, 1),
                        "averageUtilizationPct": avg_util,
                        "activeMaintenanceBlocks": len([m for m in blocks if m["status"] in ("SCHEDULED", "IN_PROGRESS")]),
                        "statusBreakdown": status_counts,
                        "allocationModeBreakdown": mode_counts,
                        "facilityBreakdown": fac_breakdown,
                        "peakHours": [{"hour": k, "bookings": v} for k, v in hour_buckets.items()],
                        "equipmentBreakdown": equipment_breakdown,
                    },
                }

            # -----------------------------------------------------------------
            # FACILITY ATTACHMENTS METADATA (S3 / Private Vault): GET / POST / DELETE
            # -----------------------------------------------------------------
            if sub[0] == "attachments":
                if method == "GET" and len(sub) == 1:
                    etype = (qs.get("entityType") or [""])[0].strip().upper()
                    eid = (qs.get("entityId") or [""])[0].strip()
                    clauses = ["organization_id = ?"]
                    params = [org_id]
                    if etype:
                        clauses.append("entity_type = ?")
                        params.append(etype)
                    if eid:
                        clauses.append("entity_id = ?")
                        params.append(eid)
                    rows = conn.execute(
                        f"SELECT * FROM facility_attachments WHERE {' AND '.join(clauses)} ORDER BY created_at DESC LIMIT 200",
                        params,
                    ).fetchall()
                    return 200, {
                        "ok": True,
                        "items": [
                            {
                                "id": r["id"],
                                "organizationId": r["organization_id"],
                                "entityType": r["entity_type"],
                                "entityId": r["entity_id"],
                                "originalFilename": r["original_filename"],
                                "mimeType": r["mime_type"],
                                "sizeBytes": r["size_bytes"],
                                "storageProvider": r["storage_provider"],
                                "objectKey": r["object_key"],
                                "uploadedBy": r["uploaded_by"],
                                "createdAt": r["created_at"],
                            }
                            for r in rows
                        ],
                    }

                if method == "GET" and len(sub) == 2:
                    att_id = urllib.parse.unquote(sub[1])
                    r = conn.execute("SELECT * FROM facility_attachments WHERE id = ? AND organization_id = ?", (att_id, org_id)).fetchone()
                    if not r:
                        return 404, {"ok": False, "error": "Attachment not found"}
                    return 200, {
                        "ok": True,
                        "attachment": {
                            "id": r["id"],
                            "organizationId": r["organization_id"],
                            "entityType": r["entity_type"],
                            "entityId": r["entity_id"],
                            "originalFilename": r["original_filename"],
                            "mimeType": r["mime_type"],
                            "sizeBytes": r["size_bytes"],
                            "storageProvider": r["storage_provider"],
                            "objectKey": r["object_key"],
                            "uploadedBy": r["uploaded_by"],
                            "createdAt": r["created_at"],
                        },
                    }

                if method == "POST" and len(sub) == 1:
                    att_id = str(body.get("id") or f"fatt-{uuid.uuid4().hex[:10]}")
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO facility_attachments
                        (id, organization_id, entity_type, entity_id, original_filename, mime_type, size_bytes, storage_provider, object_key, uploaded_by, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            att_id, org_id,
                            str(body.get("entityType") or "BOOKING").upper(),
                            str(body.get("entityId") or "GENERAL"),
                            str(body.get("originalFilename") or "attachment.pdf"),
                            str(body.get("mimeType") or "application/pdf"),
                            int(body.get("sizeBytes") or 0),
                            str(body.get("storageProvider") or "LOCAL_VAULT"),
                            str(body.get("objectKey") or ""),
                            str(body.get("uploadedBy") or ""),
                            now,
                        ),
                    )
                    insert_audit(conn, event="FACILITY_ATTACHMENT_UPLOADED", actor_id=str(body.get("uploadedBy") or ""), tenant_id=org_id, resource_type="ATTACHMENT", resource_id=att_id, details={"storageProvider": body.get("storageProvider"), "entityType": body.get("entityType")})
                    conn.commit()
                    return 201, {"ok": True, "id": att_id}

                if method == "DELETE" and len(sub) == 2:
                    att_id = urllib.parse.unquote(sub[1])
                    r = conn.execute("SELECT * FROM facility_attachments WHERE id = ? AND organization_id = ?", (att_id, org_id)).fetchone()
                    if not r:
                        return 404, {"ok": False, "error": "Attachment not found"}
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute("DELETE FROM facility_attachments WHERE id = ? AND organization_id = ?", (att_id, org_id))
                    conn.execute("DELETE FROM uploaded_files WHERE storage_path = ?", (r["object_key"],))
                    conn.commit()
                    return 200, {"ok": True}

            # -----------------------------------------------------------------
            # SETTINGS, AUDIT HISTORY, NOTIFICATIONS
            # -----------------------------------------------------------------
            if sub[0] == "settings":
                if method == "GET":
                    s = conn.execute("SELECT * FROM facility_scheduler_settings WHERE organization_id = ?", (org_id,)).fetchone()
                    return 200, {
                        "ok": True,
                        "settings": {
                            "organizationId": org_id,
                            "scoringWeights": json.loads(s["scoring_weights_json"]),
                            "defaultBufferBeforeMins": s["default_buffer_before_mins"],
                            "defaultBufferAfterMins": s["default_buffer_after_mins"],
                            "defaultCancellationCutoffMins": s["default_cancellation_cutoff_mins"],
                            "requireApprovalForAll": bool(s["require_approval_for_all"]),
                            "allowAdminOverride": bool(s["allow_admin_override"]),
                            "updatedBy": s["updated_by"],
                            "updatedAt": s["updated_at"],
                        },
                    }
                if method == "PATCH":
                    s = conn.execute("SELECT * FROM facility_scheduler_settings WHERE organization_id = ?", (org_id,)).fetchone()
                    cur_weights = json.loads(s["scoring_weights_json"]) if s else {}
                    new_weights = body.get("scoringWeights") if isinstance(body.get("scoringWeights"), dict) else cur_weights
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        UPDATE facility_scheduler_settings SET
                          scoring_weights_json = ?, default_buffer_before_mins = ?, default_buffer_after_mins = ?,
                          default_cancellation_cutoff_mins = ?, require_approval_for_all = ?, allow_admin_override = ?,
                          updated_by = ?, updated_at = ?
                        WHERE organization_id = ?
                        """,
                        (
                            json.dumps(new_weights),
                            max(0, int(body.get("defaultBufferBeforeMins") if body.get("defaultBufferBeforeMins") is not None else s["default_buffer_before_mins"])),
                            max(0, int(body.get("defaultBufferAfterMins") if body.get("defaultBufferAfterMins") is not None else s["default_buffer_after_mins"])),
                            max(0, int(body.get("defaultCancellationCutoffMins") if body.get("defaultCancellationCutoffMins") is not None else s["default_cancellation_cutoff_mins"])),
                            1 if body.get("requireApprovalForAll", bool(s["require_approval_for_all"])) else 0,
                            1 if body.get("allowAdminOverride", bool(s["allow_admin_override"])) else 0,
                            str(body.get("actorId") or "ADMIN"),
                            now, org_id,
                        ),
                    )
                    insert_audit(conn, event="FACILITY_SETTINGS_UPDATED", actor_id=str(body.get("actorId") or ""), tenant_id=org_id, resource_type="SETTINGS", resource_id=org_id)
                    conn.commit()
                    return 200, {"ok": True}

            if sub[0] == "audit-logs" and method == "GET":
                q = (qs.get("q") or [""])[0].strip().lower()
                clauses = ["tenant_id = ?", "event LIKE 'FACILITY_%'"]
                params = [org_id]
                if q:
                    clauses.append("(LOWER(event) LIKE ? OR LOWER(actor_id) LIKE ? OR LOWER(details_json) LIKE ?)")
                    like = f"%{q}%"
                    params.extend([like, like, like])
                rows = conn.execute(
                    f"SELECT * FROM py_audit_ledger WHERE {' AND '.join(clauses)} ORDER BY created_at DESC LIMIT 200",
                    params,
                ).fetchall()
                return 200, {
                    "ok": True,
                    "items": [
                        {
                            "id": r["id"],
                            "event": r["event"],
                            "actorId": r["actor_id"],
                            "actorRole": r["actor_role"],
                            "organizationId": r["tenant_id"],
                            "resourceType": r["resource_type"],
                            "resourceId": r["resource_id"],
                            "ipAddress": r["ip_address"],
                            "details": json.loads(r["details_json"] or "{}"),
                            "createdAt": r["created_at"],
                        }
                        for r in rows
                    ],
                }

            return 404, {"ok": False, "error": f"Unknown facility endpoint: {path}"}
        finally:
            conn.close()
