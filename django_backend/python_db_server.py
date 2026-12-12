#!/usr/bin/env python3
"""
SWANNEXA AI — Server-Controlled Python 3.11 + SQLite Relational Database Engine
WAL-mode relational SQLite database (.swanexa-data/swanexa_python.db) supporting:
- Legacy /collections/* & /files/* endpoints (preserving existing integrations)
- Full normalized relational /v1/* endpoints across 13 core tables:
  1. rbac_users         2. rbac_roles         3. courses
  4. course_configs     5. form_templates     6. form_fields
  7. applications       8. form_submissions   9. documents (+ uploaded_files BLOBs)
 10. notifications     11. admin_settings    12. py_audit_ledger
 13. system_configs

Strictly bound to loopback (127.0.0.1) and protected via ephemeral HMAC IPC secret.
No browser client can connect directly; all access routes through the backend API.
"""
import base64
from datetime import datetime, timezone
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import urllib.parse
import uuid

from facility_db_engine import init_facility_schema, seed_facility_defaults, handle_facility_request

HOST = os.environ.get("PYTHON_DB_HOST", "127.0.0.1")
PORT = int(os.environ.get("PYTHON_DB_PORT", "8001"))
DATA_DIR = Path(os.environ.get("SWANNEXA_DATA_DIR", str(Path(__file__).resolve().parent.parent / ".swanexa-data")))
DB_PATH = Path(os.environ.get("PYTHON_DB_PATH", str(DATA_DIR / "swanexa_python.db")))
IPC_SECRET = os.environ.get("PYTHON_DB_IPC_SECRET", "")

_DB_LOCK = threading.RLock()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False, timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    return conn


def _safe_add_column(conn: sqlite3.Connection, table: str, column: str, col_def: str) -> None:
    existing = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in existing:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}")


def init_database() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with _DB_LOCK:
        conn = _get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS institutions (
                    id TEXT PRIMARY KEY,
                    institution_code TEXT UNIQUE,
                    name TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'ACTIVE',
                    package_type TEXT DEFAULT 'MONTHLY_SAAS',
                    official_email TEXT DEFAULT '',
                    data_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS rbac_users (
                    id TEXT PRIMARY KEY,
                    username TEXT UNIQUE NOT NULL,
                    email TEXT NOT NULL,
                    full_name TEXT NOT NULL,
                    role TEXT NOT NULL,
                    tenant_id TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'ACTIVE',
                    is_demo INTEGER NOT NULL DEFAULT 0,
                    data_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_py_users_tenant_role ON rbac_users(tenant_id, role);
                CREATE INDEX IF NOT EXISTS idx_py_users_email ON rbac_users(email);

                CREATE TABLE IF NOT EXISTS rbac_roles (
                    role_key TEXT PRIMARY KEY,
                    display_name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    permissions_json TEXT NOT NULL DEFAULT '[]',
                    is_system INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS courses (
                    id TEXT PRIMARY KEY,
                    code TEXT UNIQUE NOT NULL,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    category TEXT NOT NULL DEFAULT 'General',
                    level TEXT NOT NULL DEFAULT 'DIPLOMA',
                    duration TEXT NOT NULL DEFAULT '6 Months',
                    mode TEXT NOT NULL DEFAULT 'HYBRID',
                    fee_inr INTEGER NOT NULL DEFAULT 0,
                    eligibility TEXT NOT NULL DEFAULT '',
                    coordinator TEXT NOT NULL DEFAULT 'Academic Director',
                    department TEXT NOT NULL DEFAULT 'Academic Studies',
                    thumbnail_url TEXT NOT NULL DEFAULT '',
                    is_active INTEGER NOT NULL DEFAULT 1,
                    learning_objectives_json TEXT NOT NULL DEFAULT '[]',
                    career_outcomes_json TEXT NOT NULL DEFAULT '[]',
                    created_by TEXT NOT NULL DEFAULT 'SYSTEM',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_courses_active_cat ON courses(is_active, category, level);

                CREATE TABLE IF NOT EXISTS course_configs (
                    course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
                    registration_open INTEGER NOT NULL DEFAULT 1,
                    allow_form_editing INTEGER NOT NULL DEFAULT 1,
                    prevent_duplicates INTEGER NOT NULL DEFAULT 1,
                    require_document_upload INTEGER NOT NULL DEFAULT 1,
                    max_file_size_mb INTEGER NOT NULL DEFAULT 5,
                    allowed_file_types_json TEXT NOT NULL DEFAULT '["application/pdf","image/jpeg","image/png","image/webp"]',
                    auto_notify_admin INTEGER NOT NULL DEFAULT 1,
                    updated_by TEXT NOT NULL DEFAULT 'SYSTEM',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS form_templates (
                    id TEXT PRIMARY KEY,
                    course_id TEXT UNIQUE NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                    title TEXT NOT NULL,
                    instructions TEXT NOT NULL DEFAULT '',
                    success_message TEXT NOT NULL DEFAULT '',
                    version INTEGER NOT NULL DEFAULT 1,
                    is_active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS form_fields (
                    id TEXT PRIMARY KEY,
                    template_id TEXT NOT NULL REFERENCES form_templates(id) ON DELETE CASCADE,
                    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                    field_key TEXT NOT NULL,
                    label TEXT NOT NULL,
                    section TEXT NOT NULL DEFAULT 'custom',
                    field_type TEXT NOT NULL DEFAULT 'text',
                    placeholder TEXT NOT NULL DEFAULT '',
                    help_text TEXT NOT NULL DEFAULT '',
                    is_required INTEGER NOT NULL DEFAULT 0,
                    is_system INTEGER NOT NULL DEFAULT 0,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    options_json TEXT NOT NULL DEFAULT '[]',
                    validation_rules_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(course_id, field_key)
                );
                CREATE INDEX IF NOT EXISTS idx_form_fields_course_order ON form_fields(course_id, sort_order);

                CREATE TABLE IF NOT EXISTS applications (
                    id TEXT PRIMARY KEY,
                    reference_number TEXT UNIQUE NOT NULL,
                    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                    template_id TEXT NOT NULL REFERENCES form_templates(id) ON DELETE CASCADE,
                    user_id TEXT NOT NULL DEFAULT '',
                    applicant_name TEXT NOT NULL,
                    applicant_email TEXT NOT NULL,
                    applicant_phone TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'SUBMITTED',
                    reviewer_id TEXT NOT NULL DEFAULT '',
                    reviewer_name TEXT NOT NULL DEFAULT '',
                    review_remarks TEXT NOT NULL DEFAULT '',
                    allow_edit_override INTEGER NOT NULL DEFAULT 0,
                    submitted_at TEXT NOT NULL,
                    reviewed_at TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_apps_course_email ON applications(course_id, applicant_email);
                CREATE INDEX IF NOT EXISTS idx_apps_user ON applications(user_id);
                CREATE INDEX IF NOT EXISTS idx_apps_status ON applications(status);
                CREATE INDEX IF NOT EXISTS idx_apps_ref ON applications(reference_number);

                CREATE TABLE IF NOT EXISTS form_submissions (
                    id TEXT PRIMARY KEY,
                    application_id TEXT UNIQUE NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
                    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                    template_version INTEGER NOT NULL DEFAULT 1,
                    answers_json TEXT NOT NULL DEFAULT '{}',
                    validation_snapshot_json TEXT NOT NULL DEFAULT '{}',
                    submitted_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_submissions_course ON form_submissions(course_id);

                CREATE TABLE IF NOT EXISTS uploaded_files (
                    id TEXT PRIMARY KEY,
                    storage_path TEXT UNIQUE NOT NULL,
                    content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
                    size_bytes INTEGER NOT NULL DEFAULT 0,
                    data_blob BLOB NOT NULL,
                    uploaded_by TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    application_id TEXT NOT NULL DEFAULT '',
                    course_id TEXT NOT NULL DEFAULT '',
                    user_id TEXT NOT NULL DEFAULT '',
                    document_type TEXT NOT NULL DEFAULT 'SUPPORTING_DOCUMENT',
                    original_filename TEXT NOT NULL,
                    storage_path TEXT UNIQUE NOT NULL,
                    mime_type TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'UPLOADED',
                    review_notes TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_docs_app ON documents(application_id);
                CREATE INDEX IF NOT EXISTS idx_docs_user ON documents(user_id);

                CREATE TABLE IF NOT EXISTS notifications (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL DEFAULT '',
                    recipient_role TEXT NOT NULL DEFAULT '',
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'INFO',
                    event_type TEXT NOT NULL DEFAULT 'SYSTEM',
                    reference_id TEXT NOT NULL DEFAULT '',
                    is_read INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    read_at TEXT NOT NULL DEFAULT ''
                );
                CREATE INDEX IF NOT EXISTS idx_notifs_user_read ON notifications(user_id, is_read);
                CREATE INDEX IF NOT EXISTS idx_notifs_role ON notifications(recipient_role);

                CREATE TABLE IF NOT EXISTS admin_settings (
                    setting_key TEXT PRIMARY KEY,
                    setting_value_json TEXT NOT NULL DEFAULT '{}',
                    updated_by TEXT NOT NULL DEFAULT 'SYSTEM',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS system_configs (
                    config_key TEXT PRIMARY KEY,
                    environment TEXT NOT NULL DEFAULT 'local',
                    config_value_json TEXT NOT NULL DEFAULT '{}',
                    is_public INTEGER NOT NULL DEFAULT 0,
                    updated_by TEXT NOT NULL DEFAULT 'SYSTEM',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS kv_documents (
                    collection TEXT NOT NULL,
                    doc_id TEXT NOT NULL,
                    tenant_id TEXT DEFAULT '',
                    owner_id TEXT DEFAULT '',
                    status TEXT DEFAULT '',
                    data_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (collection, doc_id)
                );
                CREATE INDEX IF NOT EXISTS idx_kv_col_status ON kv_documents(collection, status);
                CREATE INDEX IF NOT EXISTS idx_kv_col_owner ON kv_documents(collection, owner_id);
                CREATE INDEX IF NOT EXISTS idx_kv_col_tenant ON kv_documents(collection, tenant_id);

                CREATE TABLE IF NOT EXISTS py_audit_ledger (
                    id TEXT PRIMARY KEY,
                    event TEXT NOT NULL,
                    actor_id TEXT DEFAULT '',
                    tenant_id TEXT DEFAULT '',
                    details_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_py_audit_created ON py_audit_ledger(created_at DESC);
                """
            )
            _safe_add_column(conn, "py_audit_ledger", "actor_role", "TEXT DEFAULT ''")
            _safe_add_column(conn, "py_audit_ledger", "resource_type", "TEXT DEFAULT ''")
            _safe_add_column(conn, "py_audit_ledger", "resource_id", "TEXT DEFAULT ''")
            _safe_add_column(conn, "py_audit_ledger", "ip_address", "TEXT DEFAULT ''")
            init_facility_schema(conn)
            conn.commit()
            _seed_from_legacy_json_if_empty(conn)
            _seed_relational_platform_defaults(conn)
            seed_facility_defaults(conn)
        finally:
            conn.close()


def _seed_from_legacy_json_if_empty(conn: sqlite3.Connection) -> None:
    """Non-destructively indexes existing .swanexa-data JSON stores into SQLite on initial boot."""
    now = _utc_now()
    inst_count = conn.execute("SELECT COUNT(*) FROM institutions").fetchone()[0]
    saas_path = DATA_DIR / "saas_store.json"
    if inst_count == 0 and saas_path.exists():
        try:
            saas = json.loads(saas_path.read_text(encoding="utf-8"))
            for t in saas.get("tenants", []):
                tid = str(t.get("id", ""))
                if not tid:
                    continue
                conn.execute(
                    """
                    INSERT OR IGNORE INTO institutions
                    (id, institution_code, name, status, package_type, official_email, data_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        tid,
                        t.get("tenantCode") or tid[:12].upper(),
                        t.get("institutionName", "SWANNEXA Institution"),
                        t.get("status", "ACTIVE"),
                        t.get("packageType", "MONTHLY_SAAS"),
                        t.get("officialEmail", ""),
                        json.dumps(t),
                        t.get("createdAt", now),
                        now,
                    ),
                )
        except Exception:
            pass

    user_count = conn.execute("SELECT COUNT(*) FROM rbac_users").fetchone()[0]
    auth_path = DATA_DIR / "auth_users.json"
    if user_count == 0 and auth_path.exists():
        try:
            auth_data = json.loads(auth_path.read_text(encoding="utf-8"))
            for u in auth_data.get("users", []):
                uid = str(u.get("id", ""))
                if not uid:
                    continue
                safe_u = {
                    k: v
                    for k, v in u.items()
                    if k
                    not in {
                        "passwordHash",
                        "passwordSalt",
                        "verificationTokenHash",
                        "resetTokenHash",
                        "emailChangeTokenHash",
                    }
                }
                conn.execute(
                    """
                    INSERT OR IGNORE INTO rbac_users
                    (id, username, email, full_name, role, tenant_id, status, is_demo, data_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        uid,
                        u.get("username", uid),
                        u.get("email", ""),
                        u.get("name", ""),
                        u.get("role", "REGISTERED_USER"),
                        u.get("tenantId", ""),
                        u.get("status", "ACTIVE"),
                        1 if u.get("isDemo") else 0,
                        json.dumps(safe_u),
                        u.get("createdAt", now),
                        now,
                    ),
                )
                conn.execute(
                    """
                    INSERT OR IGNORE INTO kv_documents
                    (collection, doc_id, tenant_id, owner_id, status, data_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        "users",
                        uid,
                        u.get("tenantId", ""),
                        uid,
                        u.get("status", "ACTIVE"),
                        json.dumps(safe_u),
                        u.get("createdAt", now),
                        now,
                    ),
                )
        except Exception:
            pass

    conn.commit()


def _create_default_course_form_bundle(conn: sqlite3.Connection, course_id: str, course_title: str, custom_fields: list[dict], now: str) -> None:
    tmpl_id = f"tmpl-{course_id}"
    conn.execute(
        """
        INSERT OR IGNORE INTO form_templates
        (id, course_id, title, instructions, success_message, version, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)
        """,
        (
            tmpl_id,
            course_id,
            f"{course_title} — Admission & Registration Form",
            "Complete all required personal, qualification, contact, and course-specific sections. Attach clear PDF or image copies where requested.",
            "Your application has been securely recorded. Save your reference number to track review updates.",
            now,
            now,
        ),
    )

    base_fields = [
        {
            "field_key": "full_name",
            "label": "Applicant Full Name",
            "section": "personal_info",
            "field_type": "text",
            "placeholder": "Enter legal full name",
            "help_text": "As it should appear on official academic records.",
            "is_required": 1,
            "is_system": 1,
            "options": [],
            "validation": {"minLength": 2, "maxLength": 120},
        },
        {
            "field_key": "date_of_birth",
            "label": "Date of Birth",
            "section": "personal_info",
            "field_type": "date",
            "placeholder": "",
            "help_text": "",
            "is_required": 1,
            "is_system": 1,
            "options": [],
            "validation": {},
        },
        {
            "field_key": "email",
            "label": "Email Address",
            "section": "contact_details",
            "field_type": "email",
            "placeholder": "applicant@example.com",
            "help_text": "Notifications and reference confirmations are sent here.",
            "is_required": 1,
            "is_system": 1,
            "options": [],
            "validation": {"format": "email"},
        },
        {
            "field_key": "phone",
            "label": "Mobile / WhatsApp Number",
            "section": "contact_details",
            "field_type": "tel",
            "placeholder": "+91 94460 00000",
            "help_text": "Include country code for admission alerts.",
            "is_required": 1,
            "is_system": 1,
            "options": [],
            "validation": {"minLength": 7, "maxLength": 20},
        },
        {
            "field_key": "city_state",
            "label": "City & State / Location",
            "section": "contact_details",
            "field_type": "text",
            "placeholder": "Thiruvananthapuram, Kerala",
            "help_text": "",
            "is_required": 1,
            "is_system": 0,
            "options": [],
            "validation": {"minLength": 2, "maxLength": 120},
        },
        {
            "field_key": "highest_qualification",
            "label": "Highest Educational Qualification",
            "section": "qualifications",
            "field_type": "select",
            "placeholder": "Select qualification",
            "help_text": "",
            "is_required": 1,
            "is_system": 1,
            "options": [
                "12th Standard / Higher Secondary",
                "Diploma / Polytechnic",
                "Undergraduate / Bachelor Degree",
                "Postgraduate / Master Degree",
                "Working Professional / Equivalent",
            ],
            "validation": {},
        },
        {
            "field_key": "institution_last_attended",
            "label": "School / College / University Name",
            "section": "qualifications",
            "field_type": "text",
            "placeholder": "Name of previous institution",
            "help_text": "",
            "is_required": 1,
            "is_system": 0,
            "options": [],
            "validation": {"minLength": 2, "maxLength": 160},
        },
        {
            "field_key": "academic_score",
            "label": "Percentage / CGPA",
            "section": "qualifications",
            "field_type": "text",
            "placeholder": "e.g. 82% or 8.4 CGPA",
            "help_text": "",
            "is_required": 0,
            "is_system": 0,
            "options": [],
            "validation": {"maxLength": 40},
        },
        {
            "field_key": "study_mode",
            "label": "Preferred Learning Mode",
            "section": "course_specific",
            "field_type": "select",
            "placeholder": "Choose mode",
            "help_text": "",
            "is_required": 1,
            "is_system": 0,
            "options": ["HYBRID", "PHYSICAL", "ONLINE"],
            "validation": {},
        },
    ]

    all_fields = base_fields + custom_fields
    for idx, f in enumerate(all_fields, start=1):
        fid = f"fld-{course_id}-{f['field_key']}"
        conn.execute(
            """
            INSERT OR IGNORE INTO form_fields
            (id, template_id, course_id, field_key, label, section, field_type, placeholder, help_text, is_required, is_system, sort_order, options_json, validation_rules_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fid,
                tmpl_id,
                course_id,
                f["field_key"],
                f["label"],
                f.get("section", "custom"),
                f.get("field_type", "text"),
                f.get("placeholder", ""),
                f.get("help_text", ""),
                int(f.get("is_required", 0)),
                int(f.get("is_system", 0)),
                idx,
                json.dumps(f.get("options", [])),
                json.dumps(f.get("validation", {})),
                now,
                now,
            ),
        )


def _seed_relational_platform_defaults(conn: sqlite3.Connection) -> None:
    now = _utc_now()
    roles = [
        ("SUPER_ADMIN", "Super Admin", "Full platform governance, security configuration, database backup & role control.", ["*"]),
        ("ADMIN", "Admin", "Institution administration, user activation, course approvals & reporting.", ["users:manage", "courses:manage", "forms:manage", "applications:review", "documents:verify", "reports:export", "settings:manage", "notifications:broadcast"]),
        ("STAFF", "Staff", "Review applications, verify uploaded documents & update applicant notifications.", ["applications:read", "applications:review", "documents:verify", "notifications:send"]),
        ("COURSE_MANAGER", "Course Manager", "Manage courses, customize course-wise form schemas & inspect course applications.", ["courses:manage", "forms:manage", "applications:read", "applications:review"]),
        ("REGISTERED_USER", "Registered User", "Browse courses, submit course-wise applications, upload documents & track statuses.", ["courses:read", "applications:create", "applications:edit_own", "documents:upload_own"]),
    ]
    for rk, name, desc, perms in roles:
        conn.execute(
            """
            INSERT OR IGNORE INTO rbac_roles (role_key, display_name, description, permissions_json, is_system, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)
            """,
            (rk, name, desc, json.dumps(perms), now, now),
        )

    course_cnt = conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0]
    if course_cnt == 0:
        seed_courses = [
            {
                "id": "c-1",
                "code": "SMA-ADWDVC",
                "title": "Advanced Diploma in Web Development & Visual Computing",
                "description": "Production full-stack TypeScript, Python backend APIs, relational SQL architectures, and visual interface engineering.",
                "category": "Software & Web Engineering",
                "level": "ADVANCED",
                "duration": "12 Months",
                "mode": "HYBRID",
                "fee_inr": 145000,
                "eligibility": "12th Standard / Undergraduate / Basic Coding Literacy",
                "coordinator": "Prof. Ananya Menon",
                "department": "Media & Computer Engineering",
                "objectives": ["Full-stack TypeScript & Python APIs", "Relational PostgreSQL & SQLite Architecture", "Production Security & Deployment"],
                "outcomes": ["Full-Stack Software Engineer", "Backend API Architect", "Technical Product Specialist"],
                "custom_fields": [
                    {
                        "field_key": "github_portfolio_url",
                        "label": "GitHub / Portfolio Link",
                        "section": "course_specific",
                        "field_type": "text",
                        "placeholder": "https://github.com/username",
                        "help_text": "Optional link to repositories or sample UI projects.",
                        "is_required": 0,
                        "options": [],
                        "validation": {"maxLength": 240},
                    },
                    {
                        "field_key": "primary_programming_stack",
                        "label": "Current Coding Experience Track",
                        "section": "course_specific",
                        "field_type": "select",
                        "placeholder": "Choose experience",
                        "help_text": "",
                        "is_required": 1,
                        "options": ["HTML/CSS Foundations", "JavaScript / TypeScript", "Python / Backend APIs", "Complete Beginner"],
                        "validation": {},
                    },
                    {
                        "field_key": "statement_of_purpose",
                        "label": "Engineering Statement of Purpose",
                        "section": "course_specific",
                        "field_type": "textarea",
                        "placeholder": "Describe the systems or web products you aim to build...",
                        "help_text": "",
                        "is_required": 1,
                        "options": [],
                        "validation": {"minLength": 15, "maxLength": 1500},
                    },
                    {
                        "field_key": "academic_transcript_doc",
                        "label": "Latest Marksheet / Academic Transcript (PDF or Image)",
                        "section": "documents",
                        "field_type": "file",
                        "placeholder": "",
                        "help_text": "Upload PDF, JPG, or PNG (max 5 MB).",
                        "is_required": 1,
                        "options": [],
                        "validation": {},
                    },
                ],
            },
            {
                "id": "c-2",
                "code": "SMA-DAIMPIDM",
                "title": "Diploma in AI Media Production & Interactive Digital Media",
                "description": "Cinema post-production, generative media pipelines, sound design, and multi-platform digital storytelling.",
                "category": "AI Media & Cinema",
                "level": "DIPLOMA",
                "duration": "9 Months",
                "mode": "PHYSICAL",
                "fee_inr": 125000,
                "eligibility": "12th Standard / Creative Media Enthusiasts",
                "coordinator": "Rohan Varma",
                "department": "Cinema & AI Labs",
                "objectives": ["Non-linear AI Video Workflows", "Studio Lighting & Color Grading", "Brand Campaign Production"],
                "outcomes": ["AI Media Producer", "Post-Production Lead", "Creative Technologist"],
                "custom_fields": [
                    {
                        "field_key": "creative_specialization",
                        "label": "Primary Studio Focus",
                        "section": "course_specific",
                        "field_type": "select",
                        "placeholder": "Select focus",
                        "help_text": "",
                        "is_required": 1,
                        "options": ["Cinematography & Editing", "AI Visual Effects", "Sound & Motion Design", "Digital Brand Campaigns"],
                        "validation": {},
                    },
                    {
                        "field_key": "showreel_link",
                        "label": "Showreel / Creative Work URL",
                        "section": "course_specific",
                        "field_type": "text",
                        "placeholder": "https://vimeo.com/... or Drive link",
                        "help_text": "Share any edited video, photography, or design deck if available.",
                        "is_required": 0,
                        "options": [],
                        "validation": {"maxLength": 240},
                    },
                    {
                        "field_key": "creative_statement",
                        "label": "Creative Vision & Production Goals",
                        "section": "course_specific",
                        "field_type": "textarea",
                        "placeholder": "Explain your interest in media production and interactive film...",
                        "help_text": "",
                        "is_required": 1,
                        "options": [],
                        "validation": {"minLength": 15, "maxLength": 1500},
                    },
                    {
                        "field_key": "id_proof_doc",
                        "label": "Government ID / Student ID Proof (PDF or Image)",
                        "section": "documents",
                        "field_type": "file",
                        "placeholder": "",
                        "help_text": "Required for campus studio lab access.",
                        "is_required": 1,
                        "options": [],
                        "validation": {},
                    },
                ],
            },
            {
                "id": "c-3",
                "code": "SMA-AIBC",
                "title": "AI & Business Communication Leadership",
                "description": "Executive communication, enterprise AI workflow design, consulting presentations, and stakeholder strategy.",
                "category": "Business & Strategy",
                "level": "INTERMEDIATE",
                "duration": "6 Months",
                "mode": "ONLINE",
                "fee_inr": 68000,
                "eligibility": "Graduates & Working Professionals",
                "coordinator": "Meera Iyer",
                "department": "Executive Studies",
                "objectives": ["Executive Pitch & Writing Precision", "Enterprise AI Operations", "Client Discovery & Consulting"],
                "outcomes": ["AI Transformation Lead", "Business Operations Manager", "Strategy Consultant"],
                "custom_fields": [
                    {
                        "field_key": "organization_role",
                        "label": "Current Organization / Role",
                        "section": "course_specific",
                        "field_type": "text",
                        "placeholder": "e.g. Operations Analyst or Final Year BBA",
                        "help_text": "",
                        "is_required": 1,
                        "options": [],
                        "validation": {"minLength": 2, "maxLength": 140},
                    },
                    {
                        "field_key": "work_experience_years",
                        "label": "Total Experience",
                        "section": "course_specific",
                        "field_type": "select",
                        "placeholder": "Select range",
                        "help_text": "",
                        "is_required": 1,
                        "options": ["Fresher / Student", "1-3 Years", "3-7 Years", "7+ Years Leadership"],
                        "validation": {},
                    },
                    {
                        "field_key": "leadership_objective",
                        "label": "Key Communication Outcome Sought",
                        "section": "course_specific",
                        "field_type": "textarea",
                        "placeholder": "Share your enterprise communication or AI productivity objectives...",
                        "help_text": "",
                        "is_required": 1,
                        "options": [],
                        "validation": {"minLength": 10, "maxLength": 1200},
                    },
                    {
                        "field_key": "resume_cv_doc",
                        "label": "Resume / CV (PDF)",
                        "section": "documents",
                        "field_type": "file",
                        "placeholder": "",
                        "help_text": "Optional supporting resume for executive cohort placement.",
                        "is_required": 0,
                        "options": [],
                        "validation": {},
                    },
                ],
            },
            {
                "id": "c-4",
                "code": "SMA-DSAI",
                "title": "Applied Data Science, Analytics & Neural Systems",
                "description": "Statistical modeling, Python data engineering, SQL analytics, and applied evaluation frameworks.",
                "category": "Data Science & AI",
                "level": "ADVANCED",
                "duration": "10 Months",
                "mode": "HYBRID",
                "fee_inr": 135000,
                "eligibility": "B.Tech / B.Sc / Quantitative Background",
                "coordinator": "Dr. Arjun Nair",
                "department": "AI & Full-Stack Engineering",
                "objectives": ["SQL & Python Data Pipelines", "Predictive & Decision Modeling", "Model Evaluation & Monitoring"],
                "outcomes": ["Data Scientist", "ML Engineer", "Analytics Architect"],
                "custom_fields": [
                    {
                        "field_key": "math_statistics_background",
                        "label": "Quantitative / Mathematics Proficiency",
                        "section": "course_specific",
                        "field_type": "select",
                        "placeholder": "Select proficiency",
                        "help_text": "",
                        "is_required": 1,
                        "options": ["College Linear Algebra & Statistics", "High School Calculus", "Applied Excel/SQL Analytics", "Needs Foundation Bridge"],
                        "validation": {},
                    },
                    {
                        "field_key": "statement_of_purpose",
                        "label": "Analytical Project Interest",
                        "section": "course_specific",
                        "field_type": "textarea",
                        "placeholder": "Describe a dataset or domain problem you wish to analyze...",
                        "help_text": "",
                        "is_required": 1,
                        "options": [],
                        "validation": {"minLength": 15, "maxLength": 1500},
                    },
                    {
                        "field_key": "degree_certificate_doc",
                        "label": "Degree / Transcript Proof (PDF or Image)",
                        "section": "documents",
                        "field_type": "file",
                        "placeholder": "",
                        "help_text": "Upload PDF, JPG, or PNG copy.",
                        "is_required": 1,
                        "options": [],
                        "validation": {},
                    },
                ],
            },
        ]

        for c in seed_courses:
            conn.execute(
                """
                INSERT OR IGNORE INTO courses
                (id, code, title, description, category, level, duration, mode, fee_inr, eligibility, coordinator, department, thumbnail_url, is_active, learning_objectives_json, career_outcomes_json, created_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?, ?, 'SYSTEM', ?, ?)
                """,
                (
                    c["id"],
                    c["code"],
                    c["title"],
                    c["description"],
                    c["category"],
                    c["level"],
                    c["duration"],
                    c["mode"],
                    c["fee_inr"],
                    c["eligibility"],
                    c["coordinator"],
                    c["department"],
                    json.dumps(c["objectives"]),
                    json.dumps(c["outcomes"]),
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO course_configs
                (course_id, registration_open, allow_form_editing, prevent_duplicates, require_document_upload, max_file_size_mb, allowed_file_types_json, auto_notify_admin, updated_by, created_at, updated_at)
                VALUES (?, 1, 1, 1, 1, 5, '["application/pdf","image/jpeg","image/png","image/webp"]', 1, 'SYSTEM', ?, ?)
                """,
                (c["id"], now, now),
            )
            _create_default_course_form_bundle(conn, c["id"], c["title"], c["custom_fields"], now)

    default_admin_settings = {
        "platformName": "SWANNEXA",
        "organization": "Swanaya Media Enterprises",
        "supportEmail": "admissions@swanexa.ai",
        "supportPhone": "+91 8289900297",
        "allowPublicRegistration": True,
        "defaultMaxUploadMb": 5,
        "maintenanceMode": False,
        "duplicateProtectionStrict": True,
    }
    conn.execute(
        """
        INSERT OR IGNORE INTO admin_settings (setting_key, setting_value_json, updated_by, updated_at)
        VALUES ('platform_defaults', ?, 'SYSTEM', ?)
        """,
        (json.dumps(default_admin_settings), now),
    )

    conn.execute(
        """
        INSERT OR IGNORE INTO system_configs (config_key, environment, config_value_json, is_public, updated_by, updated_at)
        VALUES ('runtime_profile', 'local', ?, 1, 'SYSTEM', ?)
        """,
        (
            json.dumps({
                "architecture": "Frontend -> Express API v1 -> Python SQLite DB",
                "schedulerMode": "EVENT_DRIVEN",
                "apiVersion": "v1",
                "databaseEngine": "Python 3.11 + SQLite WAL",
            }),
            now,
        ),
    )
    conn.commit()


def _is_safe_storage_path(storage_path: str) -> bool:
    if not storage_path or ".." in storage_path or storage_path.startswith("/") or "\\" in storage_path:
        return False
    return True


def _serialize_course(row: sqlite3.Row, conn: sqlite3.Connection | None = None) -> dict:
    item = {
        "id": row["id"],
        "code": row["code"],
        "title": row["title"],
        "name": row["title"],
        "description": row["description"],
        "category": row["category"],
        "level": row["level"],
        "duration": row["duration"],
        "mode": row["mode"],
        "fee": row["fee_inr"],
        "feeInr": row["fee_inr"],
        "eligibility": row["eligibility"],
        "coordinator": row["coordinator"],
        "department": row["department"],
        "thumbnailUrl": row["thumbnail_url"],
        "isActive": bool(row["is_active"]),
        "status": "ACTIVE" if row["is_active"] else "ARCHIVED",
        "learningObjectives": json.loads(row["learning_objectives_json"] or "[]"),
        "careerOutcomes": json.loads(row["career_outcomes_json"] or "[]"),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }
    if conn is not None:
        cfg = conn.execute("SELECT * FROM course_configs WHERE course_id = ?", (row["id"],)).fetchone()
        tmpl = conn.execute("SELECT * FROM form_templates WHERE course_id = ?", (row["id"],)).fetchone()
        fcount = conn.execute("SELECT COUNT(*) FROM form_fields WHERE course_id = ?", (row["id"],)).fetchone()[0]
        app_count = conn.execute("SELECT COUNT(*) FROM applications WHERE course_id = ?", (row["id"],)).fetchone()[0]
        if cfg:
            item["config"] = _serialize_course_config(cfg)
        if tmpl:
            item["formTemplateId"] = tmpl["id"]
            item["formVersion"] = tmpl["version"]
        item["formFieldCount"] = fcount
        item["applicationCount"] = app_count
    return item


def _serialize_course_config(row: sqlite3.Row) -> dict:
    return {
        "courseId": row["course_id"],
        "registrationOpen": bool(row["registration_open"]),
        "allowFormEditing": bool(row["allow_form_editing"]),
        "preventDuplicates": bool(row["prevent_duplicates"]),
        "requireDocumentUpload": bool(row["require_document_upload"]),
        "maxFileSizeMb": row["max_file_size_mb"],
        "allowedFileTypes": json.loads(row["allowed_file_types_json"] or "[]"),
        "autoNotifyAdmin": bool(row["auto_notify_admin"]),
        "updatedBy": row["updated_by"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _serialize_field(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "templateId": row["template_id"],
        "courseId": row["course_id"],
        "fieldKey": row["field_key"],
        "label": row["label"],
        "section": row["section"],
        "fieldType": row["field_type"],
        "placeholder": row["placeholder"],
        "helpText": row["help_text"],
        "isRequired": bool(row["is_required"]),
        "isSystem": bool(row["is_system"]),
        "sortOrder": row["sort_order"],
        "options": json.loads(row["options_json"] or "[]"),
        "validationRules": json.loads(row["validation_rules_json"] or "{}"),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _insert_notification(
    conn: sqlite3.Connection,
    *,
    user_id: str = "",
    recipient_role: str = "",
    title: str,
    message: str,
    category: str = "INFO",
    event_type: str = "SYSTEM",
    reference_id: str = "",
) -> dict:
    now = _utc_now()
    nid = f"ntf-{uuid.uuid4().hex[:12]}"
    conn.execute(
        """
        INSERT INTO notifications
        (id, user_id, recipient_role, title, message, category, event_type, reference_id, is_read, created_at, read_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, '')
        """,
        (nid, user_id, recipient_role, title, message, category, event_type, reference_id, now),
    )
    return {
        "id": nid,
        "userId": user_id,
        "recipientRole": recipient_role,
        "title": title,
        "message": message,
        "category": category,
        "eventType": event_type,
        "referenceId": reference_id,
        "isRead": False,
        "createdAt": now,
    }


def _insert_audit(
    conn: sqlite3.Connection,
    *,
    event: str,
    actor_id: str = "",
    actor_role: str = "",
    tenant_id: str = "",
    resource_type: str = "",
    resource_id: str = "",
    ip_address: str = "",
    details: dict | None = None,
) -> str:
    now = _utc_now()
    aid = f"pyaud-{uuid.uuid4().hex[:12]}"
    conn.execute(
        """
        INSERT INTO py_audit_ledger
        (id, event, actor_id, actor_role, tenant_id, resource_type, resource_id, ip_address, details_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            aid,
            event,
            actor_id,
            actor_role,
            tenant_id,
            resource_type,
            resource_id,
            ip_address,
            json.dumps(details or {}),
            now,
        ),
    )
    return aid


def _validate_answers_against_fields(fields: list[sqlite3.Row], answers: dict, document_ids: list[str]) -> tuple[bool, list[str], dict]:
    errors: list[str] = []
    sanitized: dict = {}
    for f in fields:
        key = f["field_key"]
        label = f["label"]
        ftype = f["field_type"]
        required = bool(f["is_required"])
        options = json.loads(f["options_json"] or "[]")
        rules = json.loads(f["validation_rules_json"] or "{}")
        raw_val = answers.get(key)

        if ftype == "file":
            has_doc = bool(raw_val) or len(document_ids) > 0
            if required and not has_doc:
                errors.append(f"{label} requires an uploaded PDF or image document.")
            if raw_val is not None:
                sanitized[key] = str(raw_val)[:300]
            continue

        if ftype == "checkbox":
            bool_val = bool(raw_val)
            if required and not bool_val:
                errors.append(f"{label} confirmation is required.")
            sanitized[key] = bool_val
            continue

        val_str = "" if raw_val is None else str(raw_val).strip()
        if required and not val_str:
            errors.append(f"{label} is required.")
            continue

        if val_str:
            min_len = rules.get("minLength")
            max_len = rules.get("maxLength")
            if isinstance(min_len, int) and len(val_str) < min_len:
                errors.append(f"{label} must be at least {min_len} characters.")
            if isinstance(max_len, int) and len(val_str) > max_len:
                errors.append(f"{label} must not exceed {max_len} characters.")
            if ftype == "email" and ("@" not in val_str or "." not in val_str.split("@")[-1]):
                errors.append(f"{label} must be a valid email address.")
            if ftype == "select" and options and val_str not in options:
                errors.append(f"{label} must be one of the configured options.")

        sanitized[key] = val_str

    return len(errors) == 0, errors, sanitized


class PythonDbHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        return

    def _send_json(self, status_code: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _send_bytes(self, status_code: int, content_type: str, data: bytes, filename: str = "") -> None:
        self.send_response(status_code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if filename:
            safe_fn = filename.replace('"', "")
            self.send_header("Content-Disposition", f'inline; filename="{safe_fn}"')
        self.end_headers()
        self.wfile.write(data)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        if length > 20 * 1024 * 1024:
            raise ValueError("Payload exceeds 20MB limit")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _authorized(self) -> bool:
        if not IPC_SECRET:
            return True
        presented = self.headers.get("X-Python-DB-Secret", "")
        return hmac.compare_digest(presented, IPC_SECRET)

    # ------------------------------------------------------------------
    # GET ROUTER
    # ------------------------------------------------------------------
    def do_GET(self) -> None:  # noqa: N802
        if not self._authorized():
            self._send_json(401, {"ok": False, "error": "Unauthorized IPC caller"})
            return

        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        qs = urllib.parse.parse_qs(parsed.query)
        parts = [p for p in path.split("/") if p]

        if len(parts) >= 2 and parts[0] == "v1" and parts[1] == "facility":
            code, payload = handle_facility_request(
                method="GET", path=path, qs=qs, body={},
                db_lock=_DB_LOCK, get_conn=_get_conn,
                insert_audit=_insert_audit, insert_notification=_insert_notification,
            )
            self._send_json(code, payload)
            return

        # 1. Health & Telemetry
        if path == "/health":
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    tables = [
                        r["name"]
                        for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").fetchall()
                    ]
                    col_counts = {
                        r["collection"]: r["cnt"]
                        for r in conn.execute("SELECT collection, COUNT(*) AS cnt FROM kv_documents GROUP BY collection").fetchall()
                    }
                    counts = {
                        "institutions": conn.execute("SELECT COUNT(*) FROM institutions").fetchone()[0],
                        "rbacUsers": conn.execute("SELECT COUNT(*) FROM rbac_users").fetchone()[0],
                        "rbacRoles": conn.execute("SELECT COUNT(*) FROM rbac_roles").fetchone()[0],
                        "courses": conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0],
                        "formTemplates": conn.execute("SELECT COUNT(*) FROM form_templates").fetchone()[0],
                        "formFields": conn.execute("SELECT COUNT(*) FROM form_fields").fetchone()[0],
                        "applications": conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0],
                        "documents": conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0],
                        "notifications": conn.execute("SELECT COUNT(*) FROM notifications").fetchone()[0],
                        "uploadedFiles": conn.execute("SELECT COUNT(*) FROM uploaded_files").fetchone()[0],
                        "auditLedger": conn.execute("SELECT COUNT(*) FROM py_audit_ledger").fetchone()[0],
                        "collections": col_counts,
                    }
                finally:
                    conn.close()
            db_bytes = DB_PATH.stat().st_size if DB_PATH.exists() else 0
            self._send_json(
                200,
                {
                    "ok": True,
                    "engine": "Python + SQLite",
                    "pythonVersion": sys.version.split()[0],
                    "sqliteVersion": sqlite3.sqlite_version,
                    "dbFile": DB_PATH.name,
                    "dbSizeBytes": db_bytes,
                    "tables": tables,
                    "counts": counts,
                },
            )
            return

        # 2. Legacy Binary File Raw Download
        if path == "/files/raw":
            storage_path = (qs.get("path") or [""])[0]
            if not _is_safe_storage_path(storage_path):
                self._send_json(400, {"ok": False, "error": "Invalid storage path"})
                return
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    row = conn.execute(
                        "SELECT content_type, data_blob FROM uploaded_files WHERE storage_path = ?",
                        (storage_path,),
                    ).fetchone()
                finally:
                    conn.close()
            if not row:
                self._send_json(404, {"ok": False, "error": "File not found"})
                return
            self._send_bytes(200, row["content_type"], bytes(row["data_blob"]))
            return

        # 3. Audit Ledger Read
        if path in ("/audit", "/v1/audit"):
            limit = min(max(int((qs.get("limit") or ["100"])[0]), 1), 500)
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    rows = conn.execute(
                        """
                        SELECT id, event, actor_id, actor_role, tenant_id, resource_type, resource_id, ip_address, details_json, created_at
                        FROM py_audit_ledger
                        ORDER BY created_at DESC
                        LIMIT ?
                        """,
                        (limit,),
                    ).fetchall()
                finally:
                    conn.close()
            items = [
                {
                    "id": r["id"],
                    "event": r["event"],
                    "actorId": r["actor_id"],
                    "actorRole": r["actor_role"] or "",
                    "tenantId": r["tenant_id"],
                    "resourceType": r["resource_type"] or "",
                    "resourceId": r["resource_id"] or "",
                    "ipAddress": r["ip_address"] or "",
                    "details": json.loads(r["details_json"] or "{}"),
                    "createdAt": r["created_at"],
                }
                for r in rows
            ]
            self._send_json(200, {"ok": True, "items": items})
            return

        # 4. Hot SQLite Database Backup Export (/v1/backup)
        if path == "/v1/backup":
            tmp_fd, tmp_path = tempfile.mkstemp(prefix="swanexa_backup_", suffix=".db")
            os.close(tmp_fd)
            try:
                with _DB_LOCK:
                    src_conn = _get_conn()
                    dst_conn = sqlite3.connect(tmp_path)
                    try:
                        src_conn.backup(dst_conn)
                    finally:
                        dst_conn.close()
                        src_conn.close()
                raw_bytes = Path(tmp_path).read_bytes()
            finally:
                try:
                    os.unlink(tmp_path)
                except OSError:
                    pass
            stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
            self._send_bytes(200, "application/vnd.sqlite3", raw_bytes, f"swanexa-db-backup-{stamp}.db")
            return

        # 5. V1 Relational API Reads
        if len(parts) >= 2 and parts[0] == "v1":
            resource = parts[1]

            # /v1/roles
            if resource == "roles" and len(parts) == 2:
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        rows = conn.execute("SELECT * FROM rbac_roles ORDER BY role_key").fetchall()
                    finally:
                        conn.close()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "items": [
                            {
                                "roleKey": r["role_key"],
                                "displayName": r["display_name"],
                                "description": r["description"],
                                "permissions": json.loads(r["permissions_json"] or "[]"),
                                "isSystem": bool(r["is_system"]),
                            }
                            for r in rows
                        ],
                    },
                )
                return

            # /v1/users (paginated + filtered)
            if resource == "users" and len(parts) == 2:
                search = (qs.get("q") or [""])[0].strip().lower()
                role_filter = (qs.get("role") or [""])[0].strip().upper()
                page = max(int((qs.get("page") or ["1"])[0]), 1)
                limit = min(max(int((qs.get("limit") or ["25"])[0]), 1), 200)
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        clauses = ["1=1"]
                        params: list = []
                        if role_filter and role_filter != "ALL":
                            clauses.append("UPPER(role) = ?")
                            params.append(role_filter)
                        if search:
                            clauses.append("(LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(username) LIKE ?)")
                            like = f"%{search}%"
                            params.extend([like, like, like])
                        where_sql = " AND ".join(clauses)
                        total = conn.execute(f"SELECT COUNT(*) FROM rbac_users WHERE {where_sql}", params).fetchone()[0]
                        rows = conn.execute(
                            f"SELECT * FROM rbac_users WHERE {where_sql} ORDER BY created_at DESC LIMIT ? OFFSET ?",
                            params + [limit, (page - 1) * limit],
                        ).fetchall()
                    finally:
                        conn.close()
                items = [
                    {
                        "id": r["id"],
                        "username": r["username"],
                        "email": r["email"],
                        "name": r["full_name"],
                        "role": r["role"],
                        "tenantId": r["tenant_id"],
                        "status": r["status"],
                        "isDemo": bool(r["is_demo"]),
                        "createdAt": r["created_at"],
                        "updatedAt": r["updated_at"],
                    }
                    for r in rows
                ]
                self._send_json(200, {"ok": True, "items": items, "meta": {"page": page, "limit": limit, "total": total}})
                return

            # /v1/courses (search, category, level, active pagination)
            if resource == "courses" and len(parts) == 2:
                search = (qs.get("q") or [""])[0].strip().lower()
                category = (qs.get("category") or [""])[0].strip()
                level = (qs.get("level") or [""])[0].strip().upper()
                include_inactive = (qs.get("includeInactive") or ["false"])[0].lower() == "true"
                page = max(int((qs.get("page") or ["1"])[0]), 1)
                limit = min(max(int((qs.get("limit") or ["50"])[0]), 1), 200)
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        clauses = [] if include_inactive else ["is_active = 1"]
                        params: list = []
                        if category and category.upper() != "ALL":
                            clauses.append("category = ?")
                            params.append(category)
                        if level and level != "ALL":
                            clauses.append("UPPER(level) = ?")
                            params.append(level)
                        if search:
                            clauses.append("(LOWER(title) LIKE ? OR LOWER(code) LIKE ? OR LOWER(description) LIKE ?)")
                            like = f"%{search}%"
                            params.extend([like, like, like])
                        where_sql = " AND ".join(clauses) if clauses else "1=1"
                        total = conn.execute(f"SELECT COUNT(*) FROM courses WHERE {where_sql}", params).fetchone()[0]
                        rows = conn.execute(
                            f"SELECT * FROM courses WHERE {where_sql} ORDER BY created_at ASC LIMIT ? OFFSET ?",
                            params + [limit, (page - 1) * limit],
                        ).fetchall()
                        items = [_serialize_course(r, conn) for r in rows]
                    finally:
                        conn.close()
                self._send_json(200, {"ok": True, "items": items, "meta": {"page": page, "limit": limit, "total": total}})
                return

            # /v1/courses/:id or /v1/courses/:id/form or /v1/courses/:id/config
            if resource == "courses" and len(parts) in (3, 4):
                course_id = urllib.parse.unquote(parts[2])
                sub = parts[3] if len(parts) == 4 else ""
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        c_row = conn.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
                        if not c_row:
                            self._send_json(404, {"ok": False, "error": "Course not found"})
                            return
                        cfg_row = conn.execute("SELECT * FROM course_configs WHERE course_id = ?", (course_id,)).fetchone()
                        tmpl_row = conn.execute("SELECT * FROM form_templates WHERE course_id = ?", (course_id,)).fetchone()
                        field_rows = conn.execute(
                            "SELECT * FROM form_fields WHERE course_id = ? ORDER BY sort_order ASC, created_at ASC",
                            (course_id,),
                        ).fetchall()
                        if sub == "config":
                            self._send_json(200, {"ok": True, "config": _serialize_course_config(cfg_row) if cfg_row else None})
                            return
                        course_obj = _serialize_course(c_row, conn)
                        form_obj = {
                            "template": {
                                "id": tmpl_row["id"],
                                "courseId": tmpl_row["course_id"],
                                "title": tmpl_row["title"],
                                "instructions": tmpl_row["instructions"],
                                "successMessage": tmpl_row["success_message"],
                                "version": tmpl_row["version"],
                                "isActive": bool(tmpl_row["is_active"]),
                                "updatedAt": tmpl_row["updated_at"],
                            } if tmpl_row else None,
                            "fields": [_serialize_field(fr) for fr in field_rows],
                            "config": _serialize_course_config(cfg_row) if cfg_row else None,
                        }
                        if sub == "form":
                            self._send_json(200, {"ok": True, "course": course_obj, **form_obj})
                        else:
                            self._send_json(200, {"ok": True, "course": course_obj, "form": form_obj})
                    finally:
                        conn.close()
                return

            # /v1/applications (paginated + filtered)
            if resource == "applications" and len(parts) == 2:
                course_id = (qs.get("courseId") or [""])[0].strip()
                status_filter = (qs.get("status") or [""])[0].strip().upper()
                user_id = (qs.get("userId") or [""])[0].strip()
                email_filter = (qs.get("email") or [""])[0].strip().lower()
                search = (qs.get("q") or [""])[0].strip().lower()
                page = max(int((qs.get("page") or ["1"])[0]), 1)
                limit = min(max(int((qs.get("limit") or ["50"])[0]), 1), 200)
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        clauses = ["1=1"]
                        params: list = []
                        if course_id and course_id != "ALL":
                            clauses.append("a.course_id = ?")
                            params.append(course_id)
                        if status_filter and status_filter != "ALL":
                            clauses.append("UPPER(a.status) = ?")
                            params.append(status_filter)
                        if user_id and email_filter:
                            clauses.append("(a.user_id = ? OR LOWER(a.applicant_email) = ?)")
                            params.extend([user_id, email_filter])
                        elif user_id:
                            clauses.append("a.user_id = ?")
                            params.append(user_id)
                        elif email_filter:
                            clauses.append("LOWER(a.applicant_email) = ?")
                            params.append(email_filter)
                        if search:
                            clauses.append("(LOWER(a.reference_number) LIKE ? OR LOWER(a.applicant_name) LIKE ? OR LOWER(a.applicant_email) LIKE ? OR LOWER(c.title) LIKE ?)")
                            like = f"%{search}%"
                            params.extend([like, like, like, like])
                        where_sql = " AND ".join(clauses)
                        total = conn.execute(
                            f"SELECT COUNT(*) FROM applications a JOIN courses c ON c.id = a.course_id WHERE {where_sql}",
                            params,
                        ).fetchone()[0]
                        rows = conn.execute(
                            f"""
                            SELECT a.*, c.title AS course_title, c.code AS course_code,
                                   fs.answers_json, fs.template_version
                            FROM applications a
                            JOIN courses c ON c.id = a.course_id
                            LEFT JOIN form_submissions fs ON fs.application_id = a.id
                            WHERE {where_sql}
                            ORDER BY a.submitted_at DESC
                            LIMIT ? OFFSET ?
                            """,
                            params + [limit, (page - 1) * limit],
                        ).fetchall()
                        items = []
                        for r in rows:
                            docs = conn.execute(
                                "SELECT id, document_type, original_filename, mime_type, size_bytes, status, review_notes, created_at FROM documents WHERE application_id = ?",
                                (r["id"],),
                            ).fetchall()
                            items.append({
                                "id": r["id"],
                                "referenceNumber": r["reference_number"],
                                "courseId": r["course_id"],
                                "courseCode": r["course_code"],
                                "courseTitle": r["course_title"],
                                "templateId": r["template_id"],
                                "templateVersion": r["template_version"] or 1,
                                "userId": r["user_id"],
                                "applicantName": r["applicant_name"],
                                "applicantEmail": r["applicant_email"],
                                "applicantPhone": r["applicant_phone"],
                                "status": r["status"],
                                "reviewerId": r["reviewer_id"],
                                "reviewerName": r["reviewer_name"],
                                "reviewRemarks": r["review_remarks"],
                                "allowEditOverride": bool(r["allow_edit_override"]),
                                "answers": json.loads(r["answers_json"] or "{}"),
                                "documents": [
                                    {
                                        "id": d["id"],
                                        "documentType": d["document_type"],
                                        "originalFilename": d["original_filename"],
                                        "mimeType": d["mime_type"],
                                        "sizeBytes": d["size_bytes"],
                                        "status": d["status"],
                                        "reviewNotes": d["review_notes"],
                                        "createdAt": d["created_at"],
                                    }
                                    for d in docs
                                ],
                                "submittedAt": r["submitted_at"],
                                "reviewedAt": r["reviewed_at"],
                                "createdAt": r["created_at"],
                                "updatedAt": r["updated_at"],
                            })
                    finally:
                        conn.close()
                self._send_json(200, {"ok": True, "items": items, "meta": {"page": page, "limit": limit, "total": total}})
                return

            # /v1/applications/:id
            if resource == "applications" and len(parts) == 3:
                app_id = urllib.parse.unquote(parts[2])
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        r = conn.execute(
                            """
                            SELECT a.*, c.title AS course_title, c.code AS course_code, fs.answers_json, fs.template_version
                            FROM applications a
                            JOIN courses c ON c.id = a.course_id
                            LEFT JOIN form_submissions fs ON fs.application_id = a.id
                            WHERE a.id = ? OR a.reference_number = ?
                            """,
                            (app_id, app_id),
                        ).fetchone()
                        if not r:
                            self._send_json(404, {"ok": False, "error": "Application not found"})
                            return
                        docs = conn.execute(
                            "SELECT id, document_type, original_filename, mime_type, size_bytes, status, review_notes, created_at FROM documents WHERE application_id = ?",
                            (r["id"],),
                        ).fetchall()
                    finally:
                        conn.close()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "application": {
                            "id": r["id"],
                            "referenceNumber": r["reference_number"],
                            "courseId": r["course_id"],
                            "courseCode": r["course_code"],
                            "courseTitle": r["course_title"],
                            "userId": r["user_id"],
                            "applicantName": r["applicant_name"],
                            "applicantEmail": r["applicant_email"],
                            "applicantPhone": r["applicant_phone"],
                            "status": r["status"],
                            "reviewerName": r["reviewer_name"],
                            "reviewRemarks": r["review_remarks"],
                            "answers": json.loads(r["answers_json"] or "{}"),
                            "documents": [
                                {
                                    "id": d["id"],
                                    "documentType": d["document_type"],
                                    "originalFilename": d["original_filename"],
                                    "mimeType": d["mime_type"],
                                    "sizeBytes": d["size_bytes"],
                                    "status": d["status"],
                                    "reviewNotes": d["review_notes"],
                                    "createdAt": d["created_at"],
                                }
                                for d in docs
                            ],
                            "submittedAt": r["submitted_at"],
                            "reviewedAt": r["reviewed_at"],
                            "createdAt": r["created_at"],
                            "updatedAt": r["updated_at"],
                        },
                    },
                )
                return

            # /v1/documents or /v1/documents/:id or /v1/documents/:id/download
            if resource == "documents":
                if len(parts) == 2:
                    user_id = (qs.get("userId") or [""])[0].strip()
                    app_id = (qs.get("applicationId") or [""])[0].strip()
                    with _DB_LOCK:
                        conn = _get_conn()
                        try:
                            clauses = ["1=1"]
                            params: list = []
                            if user_id:
                                clauses.append("user_id = ?")
                                params.append(user_id)
                            if app_id:
                                clauses.append("application_id = ?")
                                params.append(app_id)
                            rows = conn.execute(
                                f"SELECT * FROM documents WHERE {' AND '.join(clauses)} ORDER BY created_at DESC LIMIT 200",
                                params,
                            ).fetchall()
                        finally:
                            conn.close()
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "items": [
                                {
                                    "id": d["id"],
                                    "applicationId": d["application_id"],
                                    "courseId": d["course_id"],
                                    "userId": d["user_id"],
                                    "documentType": d["document_type"],
                                    "originalFilename": d["original_filename"],
                                    "mimeType": d["mime_type"],
                                    "sizeBytes": d["size_bytes"],
                                    "status": d["status"],
                                    "reviewNotes": d["review_notes"],
                                    "createdAt": d["created_at"],
                                }
                                for d in rows
                            ],
                        },
                    )
                    return

                doc_id = urllib.parse.unquote(parts[2])
                if len(parts) == 3:
                    with _DB_LOCK:
                        conn = _get_conn()
                        try:
                            d = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
                        finally:
                            conn.close()
                    if not d:
                        self._send_json(404, {"ok": False, "error": "Document not found"})
                        return
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "document": {
                                "id": d["id"],
                                "applicationId": d["application_id"],
                                "courseId": d["course_id"],
                                "userId": d["user_id"],
                                "documentType": d["document_type"],
                                "originalFilename": d["original_filename"],
                                "storagePath": d["storage_path"],
                                "mimeType": d["mime_type"],
                                "sizeBytes": d["size_bytes"],
                                "status": d["status"],
                                "reviewNotes": d["review_notes"],
                                "createdAt": d["created_at"],
                            },
                        },
                    )
                    return

                if len(parts) == 4 and parts[3] == "download":
                    with _DB_LOCK:
                        conn = _get_conn()
                        try:
                            d = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
                            if not d:
                                self._send_json(404, {"ok": False, "error": "Document not found"})
                                return
                            blob_row = conn.execute(
                                "SELECT content_type, data_blob FROM uploaded_files WHERE storage_path = ?",
                                (d["storage_path"],),
                            ).fetchone()
                        finally:
                            conn.close()
                    if not blob_row:
                        self._send_json(404, {"ok": False, "error": "File binary missing"})
                        return
                    self._send_bytes(200, blob_row["content_type"], bytes(blob_row["data_blob"]), d["original_filename"])
                    return

            # /v1/notifications
            if resource == "notifications" and len(parts) == 2:
                user_id = (qs.get("userId") or [""])[0].strip()
                role = (qs.get("role") or [""])[0].strip().upper()
                is_admin = (qs.get("isAdmin") or ["false"])[0].lower() == "true"
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        if is_admin:
                            rows = conn.execute("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100").fetchall()
                        else:
                            rows = conn.execute(
                                """
                                SELECT * FROM notifications
                                WHERE user_id = ?
                                   OR recipient_role = ?
                                   OR (user_id = '' AND recipient_role = 'ALL')
                                ORDER BY created_at DESC LIMIT 100
                                """,
                                (user_id, role),
                            ).fetchall()
                    finally:
                        conn.close()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "items": [
                            {
                                "id": n["id"],
                                "userId": n["user_id"],
                                "recipientRole": n["recipient_role"],
                                "title": n["title"],
                                "message": n["message"],
                                "category": n["category"],
                                "eventType": n["event_type"],
                                "referenceId": n["reference_id"],
                                "isRead": bool(n["is_read"]),
                                "createdAt": n["created_at"],
                                "readAt": n["read_at"],
                            }
                            for n in rows
                        ],
                    },
                )
                return

            # /v1/settings
            if resource == "settings" and len(parts) == 2:
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        rows = conn.execute("SELECT * FROM admin_settings").fetchall()
                        sys_rows = conn.execute("SELECT * FROM system_configs").fetchall()
                    finally:
                        conn.close()
                settings_map = {r["setting_key"]: json.loads(r["setting_value_json"] or "{}") for r in rows}
                system_map = {
                    r["config_key"]: {
                        "environment": r["environment"],
                        "value": json.loads(r["config_value_json"] or "{}"),
                        "isPublic": bool(r["is_public"]),
                        "updatedAt": r["updated_at"],
                    }
                    for r in sys_rows
                }
                self._send_json(200, {"ok": True, "adminSettings": settings_map, "systemConfigs": system_map})
                return

            # /v1/reports/summary
            if resource == "reports" and len(parts) == 3 and parts[2] == "summary":
                with _DB_LOCK:
                    conn = _get_conn()
                    try:
                        total_courses = conn.execute("SELECT COUNT(*) FROM courses WHERE is_active = 1").fetchone()[0]
                        total_apps = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0]
                        by_status = {
                            r["status"]: r["cnt"]
                            for r in conn.execute("SELECT status, COUNT(*) AS cnt FROM applications GROUP BY status").fetchall()
                        }
                        by_course = [
                            {"courseId": r["course_id"], "courseCode": r["code"], "courseTitle": r["title"], "count": r["cnt"]}
                            for r in conn.execute(
                                """
                                SELECT c.id AS course_id, c.code, c.title, COUNT(a.id) AS cnt
                                FROM courses c
                                LEFT JOIN applications a ON a.course_id = c.id
                                GROUP BY c.id
                                ORDER BY cnt DESC
                                """
                            ).fetchall()
                        ]
                        total_docs = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
                        total_users = conn.execute("SELECT COUNT(*) FROM rbac_users").fetchone()[0]
                    finally:
                        conn.close()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "summary": {
                            "totalCourses": total_courses,
                            "totalApplications": total_apps,
                            "totalDocuments": total_docs,
                            "totalUsers": total_users,
                            "applicationsByStatus": by_status,
                            "applicationsByCourse": by_course,
                            "generatedAt": _utc_now(),
                        },
                    },
                )
                return

        # 6. Legacy KV Collection Reads
        if len(parts) == 2 and parts[0] == "collections":
            collection = urllib.parse.unquote(parts[1])
            clauses = ["collection = ?"]
            params = [collection]
            if "status" in qs and qs["status"][0]:
                clauses.append("status = ?")
                params.append(qs["status"][0])
            if "userId" in qs and qs["userId"][0]:
                clauses.append("owner_id = ?")
                params.append(qs["userId"][0])
            if "tenantId" in qs and qs["tenantId"][0]:
                clauses.append("tenant_id = ?")
                params.append(qs["tenantId"][0])

            sql = f"SELECT doc_id, data_json, created_at, updated_at FROM kv_documents WHERE {' AND '.join(clauses)} ORDER BY created_at DESC"
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    rows = conn.execute(sql, params).fetchall()
                finally:
                    conn.close()

            items = []
            for r in rows:
                doc_obj = json.loads(r["data_json"])
                doc_obj.setdefault("id", r["doc_id"])
                items.append(doc_obj)

            for filter_key in ("active", "approvalStatus"):
                if filter_key in qs and qs[filter_key][0] != "":
                    raw_val = qs[filter_key][0]
                    target_val: object = raw_val
                    if raw_val.lower() == "true":
                        target_val = True
                    elif raw_val.lower() == "false":
                        target_val = False
                    items = [d for d in items if d.get(filter_key) == target_val]

            self._send_json(200, {"ok": True, "items": items})
            return

        if len(parts) == 3 and parts[0] == "collections":
            collection = urllib.parse.unquote(parts[1])
            doc_id = urllib.parse.unquote(parts[2])
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    row = conn.execute(
                        "SELECT data_json FROM kv_documents WHERE collection = ? AND doc_id = ?",
                        (collection, doc_id),
                    ).fetchone()
                finally:
                    conn.close()
            if not row:
                self._send_json(404, {"ok": False, "error": "Document not found"})
                return
            doc_obj = json.loads(row["data_json"])
            doc_obj.setdefault("id", doc_id)
            self._send_json(200, {"ok": True, "item": doc_obj})
            return

        self._send_json(404, {"ok": False, "error": "Unknown Python DB route"})

    # ------------------------------------------------------------------
    # POST ROUTER
    # ------------------------------------------------------------------
    def do_POST(self) -> None:  # noqa: N802
        if not self._authorized():
            self._send_json(401, {"ok": False, "error": "Unauthorized IPC caller"})
            return
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        parts = [p for p in path.split("/") if p]
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if len(parts) >= 2 and parts[0] == "v1" and parts[1] == "facility":
            qs = urllib.parse.parse_qs(parsed.query)
            code, payload = handle_facility_request(
                method="POST", path=path, qs=qs, body=body,
                db_lock=_DB_LOCK, get_conn=_get_conn,
                insert_audit=_insert_audit, insert_notification=_insert_notification,
            )
            self._send_json(code, payload)
            return

        # V1 Courses Create
        if path == "/v1/courses":
            now = _utc_now()
            cid = str(body.get("id") or f"c-{uuid.uuid4().hex[:8]}")
            code = str(body.get("code") or cid.upper()).strip()
            title = str(body.get("title") or "").strip()
            if not title:
                self._send_json(400, {"ok": False, "error": "Course title is required."})
                return
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO courses
                        (id, code, title, description, category, level, duration, mode, fee_inr, eligibility, coordinator, department, thumbnail_url, is_active, learning_objectives_json, career_outcomes_json, created_by, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            cid,
                            code,
                            title,
                            str(body.get("description") or ""),
                            str(body.get("category") or "General"),
                            str(body.get("level") or "DIPLOMA").upper(),
                            str(body.get("duration") or "6 Months"),
                            str(body.get("mode") or "HYBRID").upper(),
                            int(body.get("feeInr") or body.get("fee") or 0),
                            str(body.get("eligibility") or "Open to eligible candidates"),
                            str(body.get("coordinator") or "Academic Director"),
                            str(body.get("department") or "Academic Studies"),
                            str(body.get("thumbnailUrl") or ""),
                            1 if body.get("isActive", True) else 0,
                            json.dumps(body.get("learningObjectives") or []),
                            json.dumps(body.get("careerOutcomes") or []),
                            str(body.get("actorId") or "ADMIN"),
                            now,
                            now,
                        ),
                    )
                    conn.execute(
                        """
                        INSERT INTO course_configs
                        (course_id, registration_open, allow_form_editing, prevent_duplicates, require_document_upload, max_file_size_mb, allowed_file_types_json, auto_notify_admin, updated_by, created_at, updated_at)
                        VALUES (?, 1, 1, 1, 1, 5, '["application/pdf","image/jpeg","image/png","image/webp"]', 1, ?, ?, ?)
                        """,
                        (cid, str(body.get("actorId") or "ADMIN"), now, now),
                    )
                    _create_default_course_form_bundle(conn, cid, title, [], now)
                    _insert_audit(
                        conn,
                        event="COURSE_CREATED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or ""),
                        resource_type="COURSE",
                        resource_id=cid,
                        ip_address=str(body.get("ipAddress") or ""),
                        details={"code": code, "title": title},
                    )
                    conn.commit()
                    row = conn.execute("SELECT * FROM courses WHERE id = ?", (cid,)).fetchone()
                    created = _serialize_course(row, conn)
                except sqlite3.IntegrityError as exc:
                    conn.rollback()
                    self._send_json(409, {"ok": False, "error": f"Course code conflict: {exc}"})
                    return
                finally:
                    conn.close()
            self._send_json(201, {"ok": True, "course": created})
            return

        # V1 Add Field to Course Form (/v1/forms/:courseId/fields)
        if len(parts) == 4 and parts[0] == "v1" and parts[1] == "forms" and parts[3] == "fields":
            course_id = urllib.parse.unquote(parts[2])
            now = _utc_now()
            field_key = str(body.get("fieldKey") or "").strip().lower().replace(" ", "_")
            label = str(body.get("label") or "").strip()
            if not field_key or not label:
                self._send_json(400, {"ok": False, "error": "fieldKey and label are required."})
                return
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    tmpl = conn.execute("SELECT * FROM form_templates WHERE course_id = ?", (course_id,)).fetchone()
                    if not tmpl:
                        self._send_json(404, {"ok": False, "error": "Form template not found for course."})
                        return
                    max_sort = conn.execute("SELECT COALESCE(MAX(sort_order), 0) FROM form_fields WHERE course_id = ?", (course_id,)).fetchone()[0]
                    fid = f"fld-{course_id}-{field_key}-{uuid.uuid4().hex[:6]}"
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO form_fields
                        (id, template_id, course_id, field_key, label, section, field_type, placeholder, help_text, is_required, is_system, sort_order, options_json, validation_rules_json, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
                        """,
                        (
                            fid,
                            tmpl["id"],
                            course_id,
                            field_key,
                            label,
                            str(body.get("section") or "custom"),
                            str(body.get("fieldType") or "text"),
                            str(body.get("placeholder") or ""),
                            str(body.get("helpText") or ""),
                            1 if body.get("isRequired") else 0,
                            int(body.get("sortOrder") or (max_sort + 1)),
                            json.dumps(body.get("options") or []),
                            json.dumps(body.get("validationRules") or {}),
                            now,
                            now,
                        ),
                    )
                    conn.execute("UPDATE form_templates SET version = version + 1, updated_at = ? WHERE id = ?", (now, tmpl["id"]))
                    _insert_audit(
                        conn,
                        event="FORM_FIELD_ADDED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or ""),
                        resource_type="FORM_FIELD",
                        resource_id=fid,
                        details={"courseId": course_id, "fieldKey": field_key, "label": label},
                    )
                    conn.commit()
                    row = conn.execute("SELECT * FROM form_fields WHERE id = ?", (fid,)).fetchone()
                    field_obj = _serialize_field(row)
                except sqlite3.IntegrityError:
                    conn.rollback()
                    self._send_json(409, {"ok": False, "error": f"Field key '{field_key}' already exists on this course form."})
                    return
                finally:
                    conn.close()
            self._send_json(201, {"ok": True, "field": field_obj})
            return

        # V1 Transactional Document Upload (/v1/documents)
        if path == "/v1/documents":
            now = _utc_now()
            doc_id = f"doc-{uuid.uuid4().hex[:12]}"
            storage_path = str(body.get("storagePath") or "").strip()
            original_filename = str(body.get("originalFilename") or "document").strip()
            mime_type = str(body.get("mimeType") or "application/octet-stream").strip()
            data_b64 = str(body.get("dataBase64") or "")
            if not _is_safe_storage_path(storage_path) or not data_b64:
                self._send_json(400, {"ok": False, "error": "Valid storagePath and file payload required."})
                return
            try:
                blob = base64.b64decode(data_b64, validate=True)
            except Exception:
                self._send_json(400, {"ok": False, "error": "Invalid file encoding."})
                return
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    fid = f"file-{uuid.uuid4().hex[:12]}"
                    conn.execute(
                        """
                        INSERT INTO uploaded_files (id, storage_path, content_type, size_bytes, data_blob, uploaded_by, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (fid, storage_path, mime_type, len(blob), sqlite3.Binary(blob), str(body.get("userId") or ""), now),
                    )
                    conn.execute(
                        """
                        INSERT INTO documents
                        (id, application_id, course_id, user_id, document_type, original_filename, storage_path, mime_type, size_bytes, status, review_notes, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'UPLOADED', '', ?, ?)
                        """,
                        (
                            doc_id,
                            str(body.get("applicationId") or ""),
                            str(body.get("courseId") or ""),
                            str(body.get("userId") or ""),
                            str(body.get("documentType") or "SUPPORTING_DOCUMENT"),
                            original_filename,
                            storage_path,
                            mime_type,
                            len(blob),
                            now,
                            now,
                        ),
                    )
                    _insert_audit(
                        conn,
                        event="DOCUMENT_UPLOADED",
                        actor_id=str(body.get("userId") or ""),
                        resource_type="DOCUMENT",
                        resource_id=doc_id,
                        ip_address=str(body.get("ipAddress") or ""),
                        details={"filename": original_filename, "mimeType": mime_type, "sizeBytes": len(blob)},
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(
                201,
                {
                    "ok": True,
                    "document": {
                        "id": doc_id,
                        "originalFilename": original_filename,
                        "mimeType": mime_type,
                        "sizeBytes": len(blob),
                        "status": "UPLOADED",
                        "createdAt": now,
                    },
                },
            )
            return

        # V1 Transactional Course Application Submission (/v1/applications)
        if path == "/v1/applications":
            now = _utc_now()
            course_id = str(body.get("courseId") or "").strip()
            user_id = str(body.get("userId") or "").strip()
            answers = body.get("answers") if isinstance(body.get("answers"), dict) else {}
            doc_ids = [str(x) for x in (body.get("documentIds") or []) if x]
            if not course_id:
                self._send_json(400, {"ok": False, "error": "courseId is required."})
                return

            with _DB_LOCK:
                conn = _get_conn()
                try:
                    c_row = conn.execute("SELECT * FROM courses WHERE id = ? AND is_active = 1", (course_id,)).fetchone()
                    if not c_row:
                        self._send_json(404, {"ok": False, "error": "Course not found or archived."})
                        return
                    cfg_row = conn.execute("SELECT * FROM course_configs WHERE course_id = ?", (course_id,)).fetchone()
                    if cfg_row and not bool(cfg_row["registration_open"]):
                        self._send_json(400, {"ok": False, "error": "Registrations for this course are currently closed by admin."})
                        return
                    tmpl_row = conn.execute("SELECT * FROM form_templates WHERE course_id = ?", (course_id,)).fetchone()
                    if not tmpl_row:
                        self._send_json(500, {"ok": False, "error": "Course form template missing."})
                        return
                    fields = conn.execute(
                        "SELECT * FROM form_fields WHERE course_id = ? ORDER BY sort_order ASC",
                        (course_id,),
                    ).fetchall()

                    valid, errors, sanitized = _validate_answers_against_fields(fields, answers, doc_ids)
                    if not valid:
                        self._send_json(400, {"ok": False, "error": errors[0], "validationErrors": errors})
                        return

                    applicant_name = str(sanitized.get("full_name") or body.get("applicantName") or "").strip()
                    applicant_email = str(sanitized.get("email") or body.get("applicantEmail") or "").strip().lower()
                    applicant_phone = str(sanitized.get("phone") or body.get("applicantPhone") or "").strip()

                    if not applicant_name or not applicant_email:
                        self._send_json(400, {"ok": False, "error": "Applicant full name and email address are required."})
                        return

                    prevent_dups = True if not cfg_row else bool(cfg_row["prevent_duplicates"])
                    if prevent_dups:
                        dup = conn.execute(
                            """
                            SELECT id, reference_number, status FROM applications
                            WHERE course_id = ?
                              AND (LOWER(applicant_email) = ? OR (? != '' AND user_id = ?))
                              AND status NOT IN ('REJECTED', 'WITHDRAWN')
                            LIMIT 1
                            """,
                            (course_id, applicant_email, user_id, user_id),
                        ).fetchone()
                        if dup:
                            self._send_json(
                                409,
                                {
                                    "ok": False,
                                    "error": f"Duplicate application prevented. An active submission already exists ({dup['reference_number']} · {dup['status']}).",
                                    "existingReferenceNumber": dup["reference_number"],
                                },
                            )
                            return

                    app_id = f"app-{uuid.uuid4().hex[:12]}"
                    seq = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0] + 101
                    ref_no = f"SWX-{datetime.now(timezone.utc).year}-{seq:05d}"
                    sub_id = f"sub-{uuid.uuid4().hex[:12]}"

                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO applications
                        (id, reference_number, course_id, template_id, user_id, applicant_name, applicant_email, applicant_phone, status, reviewer_id, reviewer_name, review_remarks, allow_edit_override, submitted_at, reviewed_at, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', '', '', '', 0, ?, '', ?, ?)
                        """,
                        (app_id, ref_no, course_id, tmpl_row["id"], user_id, applicant_name, applicant_email, applicant_phone, now, now, now),
                    )
                    conn.execute(
                        """
                        INSERT INTO form_submissions
                        (id, application_id, course_id, template_version, answers_json, validation_snapshot_json, submitted_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (sub_id, app_id, course_id, tmpl_row["version"], json.dumps(sanitized), json.dumps({"validatedFields": len(fields)}), now, now),
                    )
                    if doc_ids:
                        placeholders = ",".join("?" for _ in doc_ids)
                        conn.execute(
                            f"UPDATE documents SET application_id = ?, course_id = ?, updated_at = ? WHERE id IN ({placeholders})",
                            [app_id, course_id, now] + doc_ids,
                        )

                    # Event-driven notifications
                    if user_id:
                        _insert_notification(
                            conn,
                            user_id=user_id,
                            recipient_role="",
                            title="Course Application Confirmed",
                            message=f"Application {ref_no} for {c_row['title']} was submitted and queued for review.",
                            category="SUCCESS",
                            event_type="APPLICATION_SUBMITTED",
                            reference_id=app_id,
                        )
                    _insert_notification(
                        conn,
                        user_id="",
                        recipient_role="ADMIN",
                        title="New Course Application Received",
                        message=f"{applicant_name} applied for {c_row['title']} (Ref: {ref_no}).",
                        category="INFO",
                        event_type="APPLICATION_SUBMITTED",
                        reference_id=app_id,
                    )
                    _insert_audit(
                        conn,
                        event="APPLICATION_SUBMITTED",
                        actor_id=user_id or applicant_email,
                        actor_role=str(body.get("actorRole") or "REGISTERED_USER"),
                        resource_type="APPLICATION",
                        resource_id=app_id,
                        ip_address=str(body.get("ipAddress") or ""),
                        details={"referenceNumber": ref_no, "courseId": course_id, "applicantEmail": applicant_email},
                    )
                    conn.commit()
                except Exception as exc:
                    conn.rollback()
                    self._send_json(500, {"ok": False, "error": f"Application persistence failed: {exc}"})
                    return
                finally:
                    conn.close()

            self._send_json(
                201,
                {
                    "ok": True,
                    "application": {
                        "id": app_id,
                        "referenceNumber": ref_no,
                        "courseId": course_id,
                        "courseTitle": c_row["title"],
                        "status": "SUBMITTED",
                        "applicantName": applicant_name,
                        "applicantEmail": applicant_email,
                        "submittedAt": now,
                    },
                },
            )
            return

        # V1 Notification Broadcast (/v1/notifications/broadcast)
        if path == "/v1/notifications/broadcast":
            title = str(body.get("title") or "").strip()
            message = str(body.get("message") or "").strip()
            if not title or not message:
                self._send_json(400, {"ok": False, "error": "Notification title and message are required."})
                return
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    notif = _insert_notification(
                        conn,
                        user_id=str(body.get("userId") or ""),
                        recipient_role=str(body.get("recipientRole") or "ALL").upper(),
                        title=title,
                        message=message,
                        category=str(body.get("category") or "ANNOUNCEMENT").upper(),
                        event_type="ADMIN_ANNOUNCEMENT",
                        reference_id="",
                    )
                    _insert_audit(
                        conn,
                        event="NOTIFICATION_BROADCAST",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or "ADMIN"),
                        resource_type="NOTIFICATION",
                        resource_id=notif["id"],
                        details={"title": title, "recipientRole": notif["recipientRole"]},
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(201, {"ok": True, "notification": notif})
            return

        # V1 Sync User into rbac_users (/v1/users/sync)
        if path == "/v1/users/sync":
            uid = str(body.get("id") or "").strip()
            if not uid:
                self._send_json(400, {"ok": False, "error": "User id is required."})
                return
            now = _utc_now()
            username = str(body.get("username") or "").strip().lower()
            email = str(body.get("email") or "").strip().lower()
            full_name = str(body.get("name") or username or email).strip()
            role = str(body.get("role") or "REGISTERED_USER").strip().upper()
            tenant_id = str(body.get("tenantId") or "ten-swanaya-academy").strip()
            status = str(body.get("status") or "ACTIVE").strip().upper()
            is_demo = 1 if body.get("isDemo") else 0
            send_welcome = bool(body.get("sendWelcomeNotification"))
            data_obj = {
                "id": uid,
                "username": username,
                "email": email,
                "name": full_name,
                "role": role,
                "tenantId": tenant_id,
                "status": status,
                "phone": str(body.get("phone") or ""),
                "department": str(body.get("department") or ""),
                "preferredCourseId": str(body.get("preferredCourseId") or ""),
                "updatedAt": now,
            }
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO rbac_users
                        (id, tenant_id, username, email, full_name, role, status, is_demo, data_json, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            tenant_id=excluded.tenant_id,
                            username=excluded.username,
                            email=excluded.email,
                            full_name=excluded.full_name,
                            role=excluded.role,
                            status=excluded.status,
                            data_json=excluded.data_json,
                            updated_at=excluded.updated_at
                        """,
                        (uid, tenant_id, username, email, full_name, role, status, is_demo, json.dumps(data_obj), now, now),
                    )
                    if send_welcome:
                        _insert_notification(
                            conn,
                            user_id=uid,
                            title="Welcome to SWANNEXA Course Platform",
                            message="Your account is active. Explore courses, upload documents, and track your application progress anytime.",
                            category="SUCCESS",
                            event_type="ACCOUNT_REGISTERED",
                            reference_id=uid,
                        )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "id": uid})
            return

        # Legacy Binary Upload
        if path == "/files/upload":
            storage_path = str(body.get("storagePath", "")).strip()
            content_type = str(body.get("contentType", "application/octet-stream")).strip()
            data_b64 = str(body.get("dataBase64", ""))
            uploaded_by = str(body.get("uploadedBy", ""))
            if not _is_safe_storage_path(storage_path) or not data_b64:
                self._send_json(400, {"ok": False, "error": "Valid storagePath and dataBase64 required"})
                return
            try:
                blob = base64.b64decode(data_b64, validate=True)
            except Exception:
                self._send_json(400, {"ok": False, "error": "Invalid base64 payload"})
                return
            now = _utc_now()
            fid = f"file-{uuid.uuid4().hex[:12]}"
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute(
                        """
                        INSERT INTO uploaded_files (id, storage_path, content_type, size_bytes, data_blob, uploaded_by, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(storage_path) DO UPDATE SET
                            content_type=excluded.content_type,
                            size_bytes=excluded.size_bytes,
                            data_blob=excluded.data_blob,
                            uploaded_by=excluded.uploaded_by
                        """,
                        (fid, storage_path, content_type, len(blob), sqlite3.Binary(blob), uploaded_by, now),
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(201, {"ok": True, "storagePath": storage_path, "sizeBytes": len(blob)})
            return

        # Audit Entry
        if path == "/audit":
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    aid = _insert_audit(
                        conn,
                        event=str(body.get("event", "SYSTEM_EVENT")),
                        actor_id=str(body.get("actorId", "")),
                        actor_role=str(body.get("actorRole", "")),
                        tenant_id=str(body.get("tenantId", "")),
                        resource_type=str(body.get("resourceType", "")),
                        resource_id=str(body.get("resourceId", "")),
                        ip_address=str(body.get("ipAddress", "")),
                        details=body.get("details") if isinstance(body.get("details"), dict) else {},
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(201, {"ok": True, "id": aid})
            return

        if len(parts) == 2 and parts[0] == "collections":
            collection = urllib.parse.unquote(parts[1])
            doc_id = str(body.get("id") or f"{collection[:4]}-{uuid.uuid4().hex[:10]}")
            self._upsert_document(collection, doc_id, body, merge=False)
            return

        self._send_json(404, {"ok": False, "error": "Unknown Python DB POST route"})

    # ------------------------------------------------------------------
    # PUT ROUTER
    # ------------------------------------------------------------------
    def do_PUT(self) -> None:  # noqa: N802
        if not self._authorized():
            self._send_json(401, {"ok": False, "error": "Unauthorized IPC caller"})
            return
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        parts = [p for p in path.split("/") if p]
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        # Update Course (/v1/courses/:id)
        if len(parts) == 3 and parts[0] == "v1" and parts[1] == "courses":
            course_id = urllib.parse.unquote(parts[2])
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    existing = conn.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
                    if not existing:
                        self._send_json(404, {"ok": False, "error": "Course not found"})
                        return
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        UPDATE courses SET
                            code = ?, title = ?, description = ?, category = ?, level = ?,
                            duration = ?, mode = ?, fee_inr = ?, eligibility = ?, coordinator = ?,
                            department = ?, thumbnail_url = ?, is_active = ?,
                            learning_objectives_json = ?, career_outcomes_json = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            str(body.get("code") or existing["code"]),
                            str(body.get("title") or existing["title"]),
                            str(body.get("description") if body.get("description") is not None else existing["description"]),
                            str(body.get("category") or existing["category"]),
                            str(body.get("level") or existing["level"]).upper(),
                            str(body.get("duration") or existing["duration"]),
                            str(body.get("mode") or existing["mode"]).upper(),
                            int(body.get("feeInr") if body.get("feeInr") is not None else (body.get("fee") if body.get("fee") is not None else existing["fee_inr"])),
                            str(body.get("eligibility") if body.get("eligibility") is not None else existing["eligibility"]),
                            str(body.get("coordinator") or existing["coordinator"]),
                            str(body.get("department") or existing["department"]),
                            str(body.get("thumbnailUrl") if body.get("thumbnailUrl") is not None else existing["thumbnail_url"]),
                            1 if body.get("isActive", bool(existing["is_active"])) else 0,
                            json.dumps(body["learningObjectives"]) if isinstance(body.get("learningObjectives"), list) else existing["learning_objectives_json"],
                            json.dumps(body["careerOutcomes"]) if isinstance(body.get("careerOutcomes"), list) else existing["career_outcomes_json"],
                            now,
                            course_id,
                        ),
                    )
                    _insert_audit(
                        conn,
                        event="COURSE_UPDATED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or ""),
                        resource_type="COURSE",
                        resource_id=course_id,
                        details={"title": str(body.get("title") or existing["title"])},
                    )
                    conn.commit()
                    row = conn.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
                    updated = _serialize_course(row, conn)
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "course": updated})
            return

        # Update Course Config (/v1/courses/:id/config)
        if len(parts) == 4 and parts[0] == "v1" and parts[1] == "courses" and parts[3] == "config":
            course_id = urllib.parse.unquote(parts[2])
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    c_row = conn.execute("SELECT id FROM courses WHERE id = ?", (course_id,)).fetchone()
                    if not c_row:
                        self._send_json(404, {"ok": False, "error": "Course not found"})
                        return
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO course_configs
                        (course_id, registration_open, allow_form_editing, prevent_duplicates, require_document_upload, max_file_size_mb, allowed_file_types_json, auto_notify_admin, updated_by, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(course_id) DO UPDATE SET
                            registration_open=excluded.registration_open,
                            allow_form_editing=excluded.allow_form_editing,
                            prevent_duplicates=excluded.prevent_duplicates,
                            require_document_upload=excluded.require_document_upload,
                            max_file_size_mb=excluded.max_file_size_mb,
                            allowed_file_types_json=excluded.allowed_file_types_json,
                            auto_notify_admin=excluded.auto_notify_admin,
                            updated_by=excluded.updated_by,
                            updated_at=excluded.updated_at
                        """,
                        (
                            course_id,
                            1 if body.get("registrationOpen", True) else 0,
                            1 if body.get("allowFormEditing", True) else 0,
                            1 if body.get("preventDuplicates", True) else 0,
                            1 if body.get("requireDocumentUpload", True) else 0,
                            max(1, min(int(body.get("maxFileSizeMb") or 5), 15)),
                            json.dumps(body.get("allowedFileTypes") or ["application/pdf", "image/jpeg", "image/png", "image/webp"]),
                            1 if body.get("autoNotifyAdmin", True) else 0,
                            str(body.get("actorId") or "ADMIN"),
                            now,
                            now,
                        ),
                    )
                    _insert_audit(
                        conn,
                        event="COURSE_CONFIG_UPDATED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or ""),
                        resource_type="COURSE_CONFIG",
                        resource_id=course_id,
                    )
                    conn.commit()
                    cfg_row = conn.execute("SELECT * FROM course_configs WHERE course_id = ?", (course_id,)).fetchone()
                    cfg = _serialize_course_config(cfg_row)
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "config": cfg})
            return

        # Save Course Form Template + Fields (/v1/forms/:courseId)
        if len(parts) == 3 and parts[0] == "v1" and parts[1] == "forms":
            course_id = urllib.parse.unquote(parts[2])
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    c_row = conn.execute("SELECT id, title FROM courses WHERE id = ?", (course_id,)).fetchone()
                    if not c_row:
                        self._send_json(404, {"ok": False, "error": "Course not found"})
                        return
                    tmpl = conn.execute("SELECT * FROM form_templates WHERE course_id = ?", (course_id,)).fetchone()
                    tmpl_id = tmpl["id"] if tmpl else f"tmpl-{course_id}"
                    conn.execute("BEGIN IMMEDIATE")
                    if tmpl:
                        conn.execute(
                            """
                            UPDATE form_templates SET title = ?, instructions = ?, success_message = ?, version = version + 1, is_active = ?, updated_at = ?
                            WHERE id = ?
                            """,
                            (
                                str(body.get("title") or tmpl["title"]),
                                str(body.get("instructions") if body.get("instructions") is not None else tmpl["instructions"]),
                                str(body.get("successMessage") if body.get("successMessage") is not None else tmpl["success_message"]),
                                1 if body.get("isActive", True) else 0,
                                now,
                                tmpl_id,
                            ),
                        )
                    else:
                        conn.execute(
                            """
                            INSERT INTO form_templates (id, course_id, title, instructions, success_message, version, is_active, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)
                            """,
                            (
                                tmpl_id,
                                course_id,
                                str(body.get("title") or f"{c_row['title']} Registration Form"),
                                str(body.get("instructions") or ""),
                                str(body.get("successMessage") or ""),
                                now,
                                now,
                            ),
                        )

                    if isinstance(body.get("fields"), list):
                        conn.execute("DELETE FROM form_fields WHERE course_id = ?", (course_id,))
                        for idx, f in enumerate(body["fields"], start=1):
                            fkey = str(f.get("fieldKey") or f"field_{idx}").strip().lower().replace(" ", "_")
                            flabel = str(f.get("label") or f"Field {idx}").strip()
                            fid = str(f.get("id") or f"fld-{course_id}-{fkey}")
                            conn.execute(
                                """
                                INSERT INTO form_fields
                                (id, template_id, course_id, field_key, label, section, field_type, placeholder, help_text, is_required, is_system, sort_order, options_json, validation_rules_json, created_at, updated_at)
                                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                                """,
                                (
                                    fid,
                                    tmpl_id,
                                    course_id,
                                    fkey,
                                    flabel,
                                    str(f.get("section") or "custom"),
                                    str(f.get("fieldType") or "text"),
                                    str(f.get("placeholder") or ""),
                                    str(f.get("helpText") or ""),
                                    1 if f.get("isRequired") else 0,
                                    1 if f.get("isSystem") else 0,
                                    idx,
                                    json.dumps(f.get("options") or []),
                                    json.dumps(f.get("validationRules") or {}),
                                    now,
                                    now,
                                ),
                            )
                    _insert_audit(
                        conn,
                        event="COURSE_FORM_SCHEMA_SAVED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or ""),
                        resource_type="FORM_TEMPLATE",
                        resource_id=tmpl_id,
                        details={"courseId": course_id, "fieldCount": len(body.get("fields") or [])},
                    )
                    conn.commit()
                    tmpl_row = conn.execute("SELECT * FROM form_templates WHERE id = ?", (tmpl_id,)).fetchone()
                    fields = conn.execute("SELECT * FROM form_fields WHERE course_id = ? ORDER BY sort_order ASC", (course_id,)).fetchall()
                finally:
                    conn.close()
            self._send_json(
                200,
                {
                    "ok": True,
                    "template": {
                        "id": tmpl_row["id"],
                        "courseId": tmpl_row["course_id"],
                        "title": tmpl_row["title"],
                        "instructions": tmpl_row["instructions"],
                        "successMessage": tmpl_row["success_message"],
                        "version": tmpl_row["version"],
                        "isActive": bool(tmpl_row["is_active"]),
                        "updatedAt": tmpl_row["updated_at"],
                    },
                    "fields": [_serialize_field(fr) for fr in fields],
                },
            )
            return

        # Save Platform Settings (/v1/settings)
        if path == "/v1/settings":
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        INSERT INTO admin_settings (setting_key, setting_value_json, updated_by, updated_at)
                        VALUES ('platform_defaults', ?, ?, ?)
                        ON CONFLICT(setting_key) DO UPDATE SET
                            setting_value_json=excluded.setting_value_json,
                            updated_by=excluded.updated_by,
                            updated_at=excluded.updated_at
                        """,
                        (json.dumps(body.get("adminSettings") or {}), str(body.get("actorId") or "ADMIN"), now),
                    )
                    _insert_audit(
                        conn,
                        event="PLATFORM_SETTINGS_UPDATED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or "ADMIN"),
                        resource_type="SETTINGS",
                        resource_id="platform_defaults",
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "updatedAt": now})
            return

        if len(parts) == 3 and parts[0] == "collections":
            self._upsert_document(urllib.parse.unquote(parts[1]), urllib.parse.unquote(parts[2]), body, merge=False)
            return
        self._send_json(404, {"ok": False, "error": "Unknown Python DB PUT route"})

    # ------------------------------------------------------------------
    # PATCH ROUTER
    # ------------------------------------------------------------------
    def do_PATCH(self) -> None:  # noqa: N802
        if not self._authorized():
            self._send_json(401, {"ok": False, "error": "Unauthorized IPC caller"})
            return
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        parts = [p for p in path.split("/") if p]
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if len(parts) >= 2 and parts[0] == "v1" and parts[1] == "facility":
            qs = urllib.parse.parse_qs(parsed.query)
            code, payload = handle_facility_request(
                method="PATCH", path=path, qs=qs, body=body,
                db_lock=_DB_LOCK, get_conn=_get_conn,
                insert_audit=_insert_audit, insert_notification=_insert_notification,
            )
            self._send_json(code, payload)
            return

        # Owner Edit Application (/v1/applications/:id)
        if len(parts) == 3 and parts[0] == "v1" and parts[1] == "applications":
            app_id = urllib.parse.unquote(parts[2])
            now = _utc_now()
            answers = body.get("answers") if isinstance(body.get("answers"), dict) else None
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    app_row = conn.execute("SELECT * FROM applications WHERE id = ?", (app_id,)).fetchone()
                    if not app_row:
                        self._send_json(404, {"ok": False, "error": "Application not found"})
                        return
                    cfg_row = conn.execute("SELECT * FROM course_configs WHERE course_id = ?", (app_row["course_id"],)).fetchone()
                    allow_cfg = True if not cfg_row else bool(cfg_row["allow_form_editing"])
                    if not allow_cfg and not bool(app_row["allow_edit_override"]):
                        self._send_json(403, {"ok": False, "error": "Editing is disabled for this course configuration."})
                        return
                    if app_row["status"] not in ("SUBMITTED", "CHANGES_REQUESTED"):
                        self._send_json(400, {"ok": False, "error": f"Application cannot be edited while in status {app_row['status']}."})
                        return
                    if answers is not None:
                        fields = conn.execute("SELECT * FROM form_fields WHERE course_id = ? ORDER BY sort_order ASC", (app_row["course_id"],)).fetchall()
                        docs = [r["id"] for r in conn.execute("SELECT id FROM documents WHERE application_id = ?", (app_id,)).fetchall()]
                        valid, errors, sanitized = _validate_answers_against_fields(fields, answers, docs)
                        if not valid:
                            self._send_json(400, {"ok": False, "error": errors[0], "validationErrors": errors})
                            return
                        conn.execute("BEGIN IMMEDIATE")
                        conn.execute("UPDATE form_submissions SET answers_json = ?, updated_at = ? WHERE application_id = ?", (json.dumps(sanitized), now, app_id))
                        conn.execute(
                            """
                            UPDATE applications SET applicant_name = ?, applicant_phone = ?, status = 'SUBMITTED', updated_at = ?
                            WHERE id = ?
                            """,
                            (
                                str(sanitized.get("full_name") or app_row["applicant_name"]),
                                str(sanitized.get("phone") or app_row["applicant_phone"]),
                                now,
                                app_id,
                            ),
                        )
                        _insert_audit(
                            conn,
                            event="APPLICATION_EDITED_BY_APPLICANT",
                            actor_id=str(body.get("actorId") or app_row["user_id"]),
                            resource_type="APPLICATION",
                            resource_id=app_id,
                        )
                        conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "updatedAt": now})
            return

        # Admin Review Application (/v1/applications/:id/review)
        if len(parts) == 4 and parts[0] == "v1" and parts[1] == "applications" and parts[3] == "review":
            app_id = urllib.parse.unquote(parts[2])
            new_status = str(body.get("status") or "").strip().upper()
            remarks = str(body.get("remarks") or "").strip()
            if new_status not in ("UNDER_REVIEW", "APPROVED", "REJECTED", "CHANGES_REQUESTED"):
                self._send_json(400, {"ok": False, "error": "Invalid review status."})
                return
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    app_row = conn.execute(
                        "SELECT a.*, c.title AS course_title FROM applications a JOIN courses c ON c.id = a.course_id WHERE a.id = ?",
                        (app_id,),
                    ).fetchone()
                    if not app_row:
                        self._send_json(404, {"ok": False, "error": "Application not found"})
                        return
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        """
                        UPDATE applications SET
                            status = ?, reviewer_id = ?, reviewer_name = ?, review_remarks = ?,
                            allow_edit_override = ?, reviewed_at = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            new_status,
                            str(body.get("reviewerId") or ""),
                            str(body.get("reviewerName") or "Admin Reviewer"),
                            remarks,
                            1 if new_status == "CHANGES_REQUESTED" else 0,
                            now,
                            now,
                            app_id,
                        ),
                    )
                    if app_row["user_id"]:
                        cat = "SUCCESS" if new_status == "APPROVED" else ("ERROR" if new_status == "REJECTED" else "INFO")
                        _insert_notification(
                            conn,
                            user_id=app_row["user_id"],
                            title=f"Application {new_status.replace('_', ' ')}",
                            message=f"Your application {app_row['reference_number']} for {app_row['course_title']} is now {new_status}. {remarks}".strip(),
                            category=cat,
                            event_type=f"APPLICATION_{new_status}",
                            reference_id=app_id,
                        )
                    _insert_audit(
                        conn,
                        event=f"APPLICATION_{new_status}",
                        actor_id=str(body.get("reviewerId") or ""),
                        actor_role=str(body.get("reviewerRole") or "ADMIN"),
                        resource_type="APPLICATION",
                        resource_id=app_id,
                        details={"referenceNumber": app_row["reference_number"], "remarks": remarks},
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "status": new_status, "reviewedAt": now})
            return

        # Verify/Update Document Status (/v1/documents/:id/status)
        if len(parts) == 4 and parts[0] == "v1" and parts[1] == "documents" and parts[3] == "status":
            doc_id = urllib.parse.unquote(parts[2])
            new_status = str(body.get("status") or "").strip().upper()
            notes = str(body.get("reviewNotes") or "").strip()
            if new_status not in ("UPLOADED", "VERIFIED", "REJECTED"):
                self._send_json(400, {"ok": False, "error": "Invalid document status."})
                return
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    d = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
                    if not d:
                        self._send_json(404, {"ok": False, "error": "Document not found"})
                        return
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute("UPDATE documents SET status = ?, review_notes = ?, updated_at = ? WHERE id = ?", (new_status, notes, now, doc_id))
                    if d["user_id"]:
                        _insert_notification(
                            conn,
                            user_id=d["user_id"],
                            title=f"Document {new_status}",
                            message=f"Uploaded file '{d['original_filename']}' marked as {new_status}. {notes}".strip(),
                            category="SUCCESS" if new_status == "VERIFIED" else "INFO",
                            event_type="DOCUMENT_STATUS_UPDATED",
                            reference_id=doc_id,
                        )
                    _insert_audit(
                        conn,
                        event="DOCUMENT_STATUS_UPDATED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or "ADMIN"),
                        resource_type="DOCUMENT",
                        resource_id=doc_id,
                        details={"status": new_status, "notes": notes},
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "status": new_status})
            return

        # Update User Role/Status (/v1/users/:id)
        if len(parts) == 3 and parts[0] == "v1" and parts[1] == "users":
            uid = urllib.parse.unquote(parts[2])
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    u = conn.execute("SELECT * FROM rbac_users WHERE id = ?", (uid,)).fetchone()
                    if not u:
                        self._send_json(404, {"ok": False, "error": "User not found"})
                        return
                    new_role = str(body.get("role") or u["role"]).upper()
                    new_status = str(body.get("status") or u["status"]).upper()
                    new_name = str(body.get("name") or u["full_name"]).strip()
                    data_obj = json.loads(u["data_json"] or "{}")
                    data_obj.update({"role": new_role, "status": new_status, "name": new_name, "updatedAt": now})
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute(
                        "UPDATE rbac_users SET role = ?, status = ?, full_name = ?, data_json = ?, updated_at = ? WHERE id = ?",
                        (new_role, new_status, new_name, json.dumps(data_obj), now, uid),
                    )
                    _insert_audit(
                        conn,
                        event="USER_ROLE_OR_STATUS_UPDATED",
                        actor_id=str(body.get("actorId") or ""),
                        actor_role=str(body.get("actorRole") or "ADMIN"),
                        resource_type="USER",
                        resource_id=uid,
                        details={"role": new_role, "status": new_status},
                    )
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True, "role": new_role, "status": new_status})
            return

        # Mark Notification Read (/v1/notifications/:id/read)
        if len(parts) == 4 and parts[0] == "v1" and parts[1] == "notifications" and parts[3] == "read":
            nid = urllib.parse.unquote(parts[2])
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ?", (now, nid))
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True})
            return

        if len(parts) == 3 and parts[0] == "collections":
            self._upsert_document(urllib.parse.unquote(parts[1]), urllib.parse.unquote(parts[2]), body, merge=True)
            return
        self._send_json(404, {"ok": False, "error": "Unknown Python DB PATCH route"})

    # ------------------------------------------------------------------
    # DELETE ROUTER
    # ------------------------------------------------------------------
    def do_DELETE(self) -> None:  # noqa: N802
        if not self._authorized():
            self._send_json(401, {"ok": False, "error": "Unauthorized IPC caller"})
            return
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        qs = urllib.parse.parse_qs(parsed.query)
        parts = [p for p in path.split("/") if p]

        if len(parts) >= 2 and parts[0] == "v1" and parts[1] == "facility":
            code, payload = handle_facility_request(
                method="DELETE", path=path, qs=qs, body={},
                db_lock=_DB_LOCK, get_conn=_get_conn,
                insert_audit=_insert_audit, insert_notification=_insert_notification,
            )
            self._send_json(code, payload)
            return

        # Archive Course (/v1/courses/:id)
        if len(parts) == 3 and parts[0] == "v1" and parts[1] == "courses":
            course_id = urllib.parse.unquote(parts[2])
            now = _utc_now()
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("UPDATE courses SET is_active = 0, updated_at = ? WHERE id = ?", (now, course_id))
                    _insert_audit(conn, event="COURSE_ARCHIVED", resource_type="COURSE", resource_id=course_id)
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True})
            return

        # Delete Form Field (/v1/forms/:courseId/fields/:fieldId)
        if len(parts) == 5 and parts[0] == "v1" and parts[1] == "forms" and parts[3] == "fields":
            course_id = urllib.parse.unquote(parts[2])
            field_id = urllib.parse.unquote(parts[4])
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    f = conn.execute("SELECT is_system FROM form_fields WHERE id = ? AND course_id = ?", (field_id, course_id)).fetchone()
                    if not f:
                        self._send_json(404, {"ok": False, "error": "Field not found"})
                        return
                    if bool(f["is_system"]):
                        self._send_json(400, {"ok": False, "error": "Core system identity fields cannot be deleted; toggle required status if needed."})
                        return
                    conn.execute("DELETE FROM form_fields WHERE id = ? AND course_id = ?", (field_id, course_id))
                    _insert_audit(conn, event="FORM_FIELD_DELETED", resource_type="FORM_FIELD", resource_id=field_id, details={"courseId": course_id})
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True})
            return

        # Delete Document (/v1/documents/:id)
        if len(parts) == 3 and parts[0] == "v1" and parts[1] == "documents":
            doc_id = urllib.parse.unquote(parts[2])
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    d = conn.execute("SELECT storage_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
                    if not d:
                        self._send_json(404, {"ok": False, "error": "Document not found"})
                        return
                    conn.execute("BEGIN IMMEDIATE")
                    conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
                    conn.execute("DELETE FROM uploaded_files WHERE storage_path = ?", (d["storage_path"],))
                    _insert_audit(conn, event="DOCUMENT_DELETED", resource_type="DOCUMENT", resource_id=doc_id)
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True})
            return

        if path == "/files/raw":
            storage_path = (qs.get("path") or [""])[0]
            if not _is_safe_storage_path(storage_path):
                self._send_json(400, {"ok": False, "error": "Invalid storage path"})
                return
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("DELETE FROM uploaded_files WHERE storage_path = ?", (storage_path,))
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True})
            return

        if len(parts) == 3 and parts[0] == "collections":
            collection = urllib.parse.unquote(parts[1])
            doc_id = urllib.parse.unquote(parts[2])
            with _DB_LOCK:
                conn = _get_conn()
                try:
                    conn.execute("DELETE FROM kv_documents WHERE collection = ? AND doc_id = ?", (collection, doc_id))
                    conn.commit()
                finally:
                    conn.close()
            self._send_json(200, {"ok": True})
            return

        self._send_json(404, {"ok": False, "error": "Unknown Python DB DELETE route"})

    def _upsert_document(self, collection: str, doc_id: str, payload: dict, merge: bool) -> None:
        now = _utc_now()
        with _DB_LOCK:
            conn = _get_conn()
            try:
                existing = None
                if merge:
                    row = conn.execute(
                        "SELECT data_json, created_at FROM kv_documents WHERE collection = ? AND doc_id = ?",
                        (collection, doc_id),
                    ).fetchone()
                    if row:
                        existing = json.loads(row["data_json"])
                        created_at = row["created_at"]
                    else:
                        created_at = str(payload.get("createdAt") or now)
                else:
                    created_at = str(payload.get("createdAt") or now)

                merged = {**(existing or {}), **payload, "id": doc_id}
                merged.setdefault("createdAt", created_at)
                merged["updatedAt"] = str(payload.get("updatedAt") or now)
                tenant_id = str(merged.get("tenantId") or merged.get("institutionId") or "")
                owner_id = str(merged.get("userId") or merged.get("authorId") or doc_id)
                status_val = str(merged.get("status") or "")

                conn.execute(
                    """
                    INSERT INTO kv_documents (collection, doc_id, tenant_id, owner_id, status, data_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(collection, doc_id) DO UPDATE SET
                        tenant_id=excluded.tenant_id,
                        owner_id=excluded.owner_id,
                        status=excluded.status,
                        data_json=excluded.data_json,
                        updated_at=excluded.updated_at
                    """,
                    (collection, doc_id, tenant_id, owner_id, status_val, json.dumps(merged), created_at, now),
                )
                conn.commit()
            finally:
                conn.close()

        self._send_json(200, {"ok": True, "id": doc_id, "item": merged})


def main() -> None:
    init_database()
    server = ThreadingHTTPServer((HOST, PORT), PythonDbHandler)
    print(f"[Python DB] SWANNEXA SQLite engine listening on http://{HOST}:{PORT} ({DB_PATH.name})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
