-- ============================================================================
-- SWANNEXA AI — UNIFIED POSTGRESQL 16 MASTER DATABASE SCHEMA
-- Product: SWANEXA AI · Technology Division: Swanaya Web Allied Technologies
-- Parent Organization: Swanaya Media Enterprises
-- Reconciles legacy schemas (001_course_timetable, 002_erp_super_ecosystem,
-- 003_facultyos) + multi-institution tenancy, 21-role RBAC, Fees, LMS & Audit
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. MULTI-INSTITUTION TENANCY & SAAS SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS institutions (
    id VARCHAR(80) PRIMARY KEY,
    institution_code VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    institution_type VARCHAR(40) NOT NULL DEFAULT 'COLLEGE', -- UNIVERSITY, AUTONOMOUS_COLLEGE, COLLEGE, SCHOOL, ACADEMY, SKILL_CENTRE
    package_type VARCHAR(40) NOT NULL DEFAULT 'MONTHLY_SAAS', -- MONTHLY_SAAS, INSTITUTIONAL_SALES, ENTERPRISE_WHITELABEL
    package_price_inr NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE', -- TRIAL_ACTIVE, ACTIVE, SUSPENDED, EXPIRED
    custom_domain VARCHAR(255) DEFAULT '',
    logo_url TEXT DEFAULT '',
    branding_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    official_email VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255) NOT NULL DEFAULT '',
    phone VARCHAR(40) DEFAULT '',
    city VARCHAR(120) DEFAULT '',
    environment_mode VARCHAR(24) NOT NULL DEFAULT 'PRODUCTION',
    trial_expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campuses (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    campus_code VARCHAR(40) NOT NULL,
    name VARCHAR(255) NOT NULL,
    address TEXT DEFAULT '',
    city VARCHAR(120) DEFAULT '',
    is_main_campus BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (institution_id, campus_code)
);

CREATE TABLE IF NOT EXISTS saas_trial_requests (
    id VARCHAR(80) PRIMARY KEY,
    institution_name VARCHAR(255) NOT NULL,
    official_email VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255) NOT NULL,
    phone VARCHAR(40) DEFAULT '',
    city VARCHAR(120) DEFAULT '',
    institution_type VARCHAR(40) NOT NULL DEFAULT 'COLLEGE',
    package_type VARCHAR(40) NOT NULL DEFAULT 'MONTHLY_SAAS',
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    remarks TEXT DEFAULT '',
    provisioned_institution_id VARCHAR(80) REFERENCES institutions(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_quote_enquiries (
    id VARCHAR(80) PRIMARY KEY,
    organization_name VARCHAR(255) NOT NULL,
    official_email VARCHAR(255) NOT NULL,
    phone VARCHAR(40) DEFAULT '',
    package_tier VARCHAR(60) NOT NULL, -- Monthly SaaS (1000), Institutional Sales (50000), White-Label (200000)
    estimated_users INTEGER NOT NULL DEFAULT 500,
    requirements TEXT DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'NEW',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. RBAC USERS & SECURITY AUDIT LEDGER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS swanexa_users (
    id BIGSERIAL PRIMARY KEY,
    legacy_id VARCHAR(80) UNIQUE,
    username VARCHAR(150) UNIQUE NOT NULL,
    email VARCHAR(254) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL, -- PBKDF2 or legacy scrypt_legacy$<salt>$<hash>
    first_name VARCHAR(150) DEFAULT '',
    last_name VARCHAR(150) DEFAULT '',
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(40) NOT NULL DEFAULT 'STUDENT',
    institution_id VARCHAR(80) REFERENCES institutions(id) ON DELETE CASCADE,
    campus_id VARCHAR(80) REFERENCES campuses(id) ON DELETE SET NULL,
    department_code VARCHAR(40) DEFAULT '',
    employee_or_student_id VARCHAR(64) DEFAULT '',
    phone VARCHAR(40) DEFAULT '',
    whatsapp_phone VARCHAR(40) DEFAULT '',
    preferred_course_id VARCHAR(80) DEFAULT '',
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_staff BOOLEAN NOT NULL DEFAULT FALSE,
    is_superuser BOOLEAN NOT NULL DEFAULT FALSE,
    last_login TIMESTAMPTZ,
    date_joined TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON swanexa_users(institution_id, role);

CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) REFERENCES institutions(id) ON DELETE SET NULL,
    actor_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    actor_name VARCHAR(255) NOT NULL,
    actor_role VARCHAR(40) NOT NULL,
    module_name VARCHAR(64) NOT NULL,
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80) DEFAULT '',
    entity_id VARCHAR(80) DEFAULT '',
    ip_address INET,
    details TEXT DEFAULT '',
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant_created ON audit_logs(institution_id, created_at DESC);

CREATE TABLE IF NOT EXISTS database_backups (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) REFERENCES institutions(id) ON DELETE SET NULL,
    backup_filename VARCHAR(255) NOT NULL,
    storage_uri TEXT DEFAULT '',
    size_bytes BIGINT NOT NULL DEFAULT 0,
    checksum_sha256 VARCHAR(128) DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
    triggered_by VARCHAR(150) DEFAULT 'SYSTEM_CELERY',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. ACADEMICS, DEPARTMENTS, TIMETABLE & OFFICIAL CERTIFICATES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    campus_id VARCHAR(80) REFERENCES campuses(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    short_name VARCHAR(64) DEFAULT '',
    hod_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    office_location VARCHAR(255) DEFAULT '',
    email VARCHAR(255) DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (institution_id, code)
);

CREATE TABLE IF NOT EXISTS academic_programmes (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    department_id VARCHAR(80) REFERENCES departments(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    level VARCHAR(24) NOT NULL DEFAULT 'UG',
    duration_semesters INTEGER NOT NULL DEFAULT 6,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (institution_id, code)
);

CREATE TABLE IF NOT EXISTS academic_courses (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    programme_id VARCHAR(80) REFERENCES academic_programmes(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    credits INTEGER NOT NULL DEFAULT 4,
    total_semesters INTEGER NOT NULL DEFAULT 6,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (institution_id, code)
);

CREATE TABLE IF NOT EXISTS semesters (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    course_id VARCHAR(80) REFERENCES academic_courses(id) ON DELETE CASCADE,
    semester_number INTEGER NOT NULL,
    label VARCHAR(64) NOT NULL,
    academic_year VARCHAR(24) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS subjects (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    department_id VARCHAR(80) REFERENCES departments(id) ON DELETE SET NULL,
    semester_id VARCHAR(80) REFERENCES semesters(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    subject_type VARCHAR(24) NOT NULL DEFAULT 'THEORY',
    weekly_hours INTEGER NOT NULL DEFAULT 4,
    credits NUMERIC(4, 1) NOT NULL DEFAULT 4.0,
    UNIQUE (institution_id, code)
);

CREATE TABLE IF NOT EXISTS batches (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    course_id VARCHAR(80) REFERENCES academic_courses(id) ON DELETE SET NULL,
    semester_id VARCHAR(80) REFERENCES semesters(id) ON DELETE SET NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    student_count INTEGER NOT NULL DEFAULT 0,
    shift VARCHAR(24) NOT NULL DEFAULT 'MORNING',
    UNIQUE (institution_id, code)
);

-- Unified Classrooms reconciling 001_course_timetable & 003_facultyos
CREATE TABLE IF NOT EXISTS classrooms (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    campus_id VARCHAR(80) REFERENCES campuses(id) ON DELETE SET NULL,
    department_id VARCHAR(80) REFERENCES departments(id) ON DELETE SET NULL,
    room_code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    building VARCHAR(120) DEFAULT '',
    floor_number VARCHAR(32) DEFAULT '1',
    room_type VARCHAR(32) NOT NULL DEFAULT 'LECTURE_HALL',
    capacity INTEGER NOT NULL DEFAULT 60,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (institution_id, room_code)
);

-- ----------------------------------------------------------------------------
-- 4. FACULTYOS: FACULTY, STAFF, WORKLOAD & LEAVE WORKFLOWS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS faculty_profiles (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    primary_department_id VARCHAR(80) REFERENCES departments(id) ON DELETE SET NULL,
    employee_code VARCHAR(40) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    designation VARCHAR(120) NOT NULL DEFAULT 'Assistant Professor',
    qualification VARCHAR(255) DEFAULT '',
    specialisation VARCHAR(255) DEFAULT '',
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40) DEFAULT '',
    weekly_target_hours INTEGER NOT NULL DEFAULT 18,
    max_weekly_hours INTEGER NOT NULL DEFAULT 22,
    qr_badge_code VARCHAR(120) UNIQUE,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    joined_on DATE,
    UNIQUE (institution_id, employee_code)
);

CREATE TABLE IF NOT EXISTS staff_profiles (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    department_id VARCHAR(80) REFERENCES departments(id) ON DELETE SET NULL,
    staff_code VARCHAR(40) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    staff_category VARCHAR(40) NOT NULL DEFAULT 'LAB_TECH',
    designation VARCHAR(120) NOT NULL,
    shift VARCHAR(32) NOT NULL DEFAULT 'MORNING',
    email VARCHAR(255) DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    UNIQUE (institution_id, staff_code)
);

CREATE TABLE IF NOT EXISTS timetable_entries (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    semester_id VARCHAR(80) REFERENCES semesters(id) ON DELETE SET NULL,
    batch_id VARCHAR(80) NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    subject_id VARCHAR(80) NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    faculty_id VARCHAR(80) NOT NULL REFERENCES faculty_profiles(id) ON DELETE CASCADE,
    classroom_id VARCHAR(80) REFERENCES classrooms(id) ON DELETE SET NULL,
    day_of_week VARCHAR(16) NOT NULL,
    period_number INTEGER NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    workflow_status VARCHAR(24) NOT NULL DEFAULT 'PUBLISHED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_timetable_conflict ON timetable_entries(institution_id, day_of_week, period_number);

CREATE TABLE IF NOT EXISTS leave_requests (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    applicant_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    faculty_id VARCHAR(80) REFERENCES faculty_profiles(id) ON DELETE SET NULL,
    leave_type VARCHAR(32) NOT NULL DEFAULT 'CASUAL',
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT NOT NULL,
    workflow_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_HOD',
    hod_remarks TEXT DEFAULT '',
    principal_remarks TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. QR CODE ATTENDANCE SYSTEM
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_sessions (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    timetable_entry_id VARCHAR(80) REFERENCES timetable_entries(id) ON DELETE SET NULL,
    subject_id VARCHAR(80) REFERENCES subjects(id) ON DELETE SET NULL,
    batch_id VARCHAR(80) REFERENCES batches(id) ON DELETE SET NULL,
    faculty_id VARCHAR(80) REFERENCES faculty_profiles(id) ON DELETE SET NULL,
    classroom_id VARCHAR(80) REFERENCES classrooms(id) ON DELETE SET NULL,
    session_date DATE NOT NULL DEFAULT CURRENT_DATE,
    active_qr_nonce VARCHAR(128) NOT NULL,
    nonce_expires_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN', -- OPEN, CLOSED, LOCKED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    session_id VARCHAR(80) NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    student_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE CASCADE,
    student_identifier VARCHAR(80) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PRESENT', -- PRESENT, ABSENT, LATE, OD
    scan_method VARCHAR(24) NOT NULL DEFAULT 'QR_SCAN',
    verified_nonce VARCHAR(128) DEFAULT '',
    marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (session_id, student_identifier)
);

CREATE TABLE IF NOT EXISTS attendance_corrections (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    record_id VARCHAR(80) NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
    requested_by_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    requested_status VARCHAR(24) NOT NULL,
    reason TEXT NOT NULL,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    reviewed_by_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. FEES COLLECTION, RECEIPTS, RECONCILIATION & CONDONATION
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fee_structures (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    programme_id VARCHAR(80) REFERENCES academic_programmes(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    billing_cycle VARCHAR(24) NOT NULL DEFAULT 'SEMESTER', -- MONTHLY, SEMESTER, ANNUAL
    tuition_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    exam_fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    lab_fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    due_day_of_cycle INTEGER NOT NULL DEFAULT 10,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fee_invoices (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    fee_structure_id VARCHAR(80) REFERENCES fee_structures(id) ON DELETE SET NULL,
    student_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    student_identifier VARCHAR(80) NOT NULL,
    invoice_number VARCHAR(64) UNIQUE NOT NULL,
    total_due NUMERIC(12, 2) NOT NULL,
    amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
    fine_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    due_date DATE NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING, PARTIAL, PAID, OVERDUE, WAIVED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_tenant_status ON fee_invoices(institution_id, status);

CREATE TABLE IF NOT EXISTS fee_payments (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    invoice_id VARCHAR(80) NOT NULL REFERENCES fee_invoices(id) ON DELETE CASCADE,
    receipt_number VARCHAR(64) UNIQUE NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    payment_mode VARCHAR(24) NOT NULL DEFAULT 'ONLINE_UPI', -- ONLINE_UPI, CARD, NETBANKING, CASH, CHEQUE, DD
    transaction_reference VARCHAR(120) DEFAULT '',
    reconciled BOOLEAN NOT NULL DEFAULT FALSE,
    receipt_pdf_path TEXT DEFAULT '',
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. EXAMINATION CONTROL, CENTRE PORTAL, SEAT ALLOCATION & MARKS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS examination_centres (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    centre_code VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    city VARCHAR(120) DEFAULT '',
    controller_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (institution_id, centre_code)
);

CREATE TABLE IF NOT EXISTS examination_sessions (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    centre_id VARCHAR(80) REFERENCES examination_centres(id) ON DELETE SET NULL,
    subject_id VARCHAR(80) REFERENCES subjects(id) ON DELETE SET NULL,
    exam_code VARCHAR(64) NOT NULL,
    title VARCHAR(255) NOT NULL,
    exam_date DATE NOT NULL,
    session_slot VARCHAR(24) NOT NULL DEFAULT 'FN', -- FN, AN
    start_time TIME NOT NULL DEFAULT '09:30:00',
    end_time TIME NOT NULL DEFAULT '12:30:00',
    status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED'
);

CREATE TABLE IF NOT EXISTS examination_rooms (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    centre_id VARCHAR(80) NOT NULL REFERENCES examination_centres(id) ON DELETE CASCADE,
    room_code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    rows_count INTEGER NOT NULL DEFAULT 5,
    cols_count INTEGER NOT NULL DEFAULT 6,
    invigilator_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS seat_allocations (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    exam_session_id VARCHAR(80) NOT NULL REFERENCES examination_sessions(id) ON DELETE CASCADE,
    room_id VARCHAR(80) NOT NULL REFERENCES examination_rooms(id) ON DELETE CASCADE,
    student_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    register_number VARCHAR(64) NOT NULL,
    student_name VARCHAR(255) NOT NULL,
    seat_number VARCHAR(24) NOT NULL,
    row_index INTEGER NOT NULL,
    col_index INTEGER NOT NULL,
    hall_ticket_code VARCHAR(120) UNIQUE NOT NULL,
    qr_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at TIMESTAMPTZ,
    UNIQUE (exam_session_id, room_id, seat_number)
);

CREATE TABLE IF NOT EXISTS marks_entries (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    exam_session_id VARCHAR(80) REFERENCES examination_sessions(id) ON DELETE SET NULL,
    student_identifier VARCHAR(64) NOT NULL,
    subject_code VARCHAR(32) NOT NULL,
    internal_marks NUMERIC(5, 2) NOT NULL DEFAULT 0,
    external_marks NUMERIC(5, 2) NOT NULL DEFAULT 0,
    total_marks NUMERIC(5, 2) NOT NULL DEFAULT 0,
    grade_letter VARCHAR(8) DEFAULT '',
    workflow_status VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
);

-- ----------------------------------------------------------------------------
-- 8. LMS, CERTIFICATES, CAMPUS NAVIGATION & EVENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS certificate_requests (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    student_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    certificate_type VARCHAR(64) NOT NULL DEFAULT 'BONAFIDE',
    purpose TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
    verification_code VARCHAR(80) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms_courses (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    subject_id VARCHAR(80) REFERENCES subjects(id) ON DELETE SET NULL,
    code VARCHAR(40) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT DEFAULT '',
    instructor_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE SET NULL,
    workflow_status VARCHAR(24) NOT NULL DEFAULT 'PUBLISHED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms_assignments (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    lms_course_id VARCHAR(80) NOT NULL REFERENCES lms_courses(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    instructions TEXT NOT NULL,
    max_score NUMERIC(6, 2) NOT NULL DEFAULT 100.00,
    due_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lms_submissions (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    assignment_id VARCHAR(80) NOT NULL REFERENCES lms_assignments(id) ON DELETE CASCADE,
    student_user_id BIGINT REFERENCES swanexa_users(id) ON DELETE CASCADE,
    submission_text TEXT DEFAULT '',
    attachment_url TEXT DEFAULT '',
    score NUMERIC(6, 2),
    feedback TEXT DEFAULT '',
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (assignment_id, student_user_id)
);

CREATE TABLE IF NOT EXISTS campus_nav_nodes (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    campus_id VARCHAR(80) REFERENCES campuses(id) ON DELETE SET NULL,
    building_name VARCHAR(120) NOT NULL,
    floor_label VARCHAR(32) NOT NULL,
    label VARCHAR(160) NOT NULL,
    node_type VARCHAR(40) NOT NULL DEFAULT 'ROOM',
    coord_x NUMERIC(8, 2) NOT NULL DEFAULT 0,
    coord_y NUMERIC(8, 2) NOT NULL DEFAULT 0,
    qr_code_slug VARCHAR(120) UNIQUE
);

CREATE TABLE IF NOT EXISTS campus_nav_edges (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    from_node_id VARCHAR(80) NOT NULL REFERENCES campus_nav_nodes(id) ON DELETE CASCADE,
    to_node_id VARCHAR(80) NOT NULL REFERENCES campus_nav_nodes(id) ON DELETE CASCADE,
    distance_meters NUMERIC(8, 2) NOT NULL DEFAULT 10.0,
    is_accessible BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS institutional_events (
    id VARCHAR(80) PRIMARY KEY,
    institution_id VARCHAR(80) NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'SEMINAR',
    venue_label VARCHAR(160) DEFAULT '',
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'APPROVED'
);
