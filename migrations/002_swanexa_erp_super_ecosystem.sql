-- =========================================================================
-- SWANEXA AI — COMPLETE INSTITUTIONAL ERP SUPER ECOSYSTEM MIGRATION
-- Company: Swanaya Media Enterprises
-- Product: SWANEXA AI
-- Migration: 002_swanexa_erp_super_ecosystem.sql
-- Scope: Modules 01-10 + Results Engine + Ecosystem Hub (Multi-Tenant PostgreSQL)
-- =========================================================================

-- MODULE 01: BONAFIDE CERTIFICATES & OFFICIAL REQUEST LETTERS
CREATE TABLE IF NOT EXISTS letter_templates (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  code VARCHAR(64) NOT NULL,
  title VARCHAR(240) NOT NULL,
  category VARCHAR(48) NOT NULL CHECK (category IN ('BONAFIDE', 'STUDY_CERTIFICATE', 'INTERNSHIP_PERMISSION', 'OFFICIAL_REQUEST')),
  body_template TEXT NOT NULL,
  requires_tutor_verify BOOLEAN NOT NULL DEFAULT TRUE,
  requires_hod_verify BOOLEAN NOT NULL DEFAULT TRUE,
  requires_office_process BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(160) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, code)
);

CREATE TABLE IF NOT EXISTS certificate_requests (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  request_no VARCHAR(64) NOT NULL,
  template_id VARCHAR(128) REFERENCES letter_templates(id) ON DELETE SET NULL,
  category VARCHAR(48) NOT NULL,
  student_id VARCHAR(128) NOT NULL,
  student_name VARCHAR(200) NOT NULL,
  register_number VARCHAR(64) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  course_name VARCHAR(200) NOT NULL,
  purpose TEXT NOT NULL,
  addressed_to VARCHAR(240),
  custom_details TEXT,
  workflow_status VARCHAR(40) NOT NULL CHECK (workflow_status IN (
    'SUBMITTED', 'TUTOR_VERIFIED', 'HOD_VERIFIED', 'OFFICE_PROCESSED', 'PRINCIPAL_APPROVED', 'RETURNED', 'REJECTED'
  )),
  tutor_remark TEXT,
  hod_remark TEXT,
  office_remark TEXT,
  principal_remark TEXT,
  digital_signature_hash VARCHAR(256),
  qr_verification_code VARCHAR(128),
  issued_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, request_no)
);
CREATE INDEX IF NOT EXISTS idx_cert_req_tenant_status ON certificate_requests (institution_id, environment, workflow_status);

-- MODULE 02: EXAMINATION SEAT LOCATOR
CREATE TABLE IF NOT EXISTS examination_centres (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  code VARCHAR(64) NOT NULL,
  name VARCHAR(200) NOT NULL,
  campus_address VARCHAR(300) NOT NULL,
  chief_superintendent VARCHAR(160) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, code)
);

CREATE TABLE IF NOT EXISTS examination_rooms (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  centre_id VARCHAR(128) NOT NULL REFERENCES examination_centres(id) ON DELETE CASCADE,
  building VARCHAR(120) NOT NULL,
  floor_label VARCHAR(64) NOT NULL,
  room_code VARCHAR(64) NOT NULL,
  rows_count INT NOT NULL CHECK (rows_count > 0),
  cols_count INT NOT NULL CHECK (cols_count > 0),
  total_capacity INT NOT NULL CHECK (total_capacity > 0),
  invigilator_id VARCHAR(128),
  invigilator_name VARCHAR(160),
  UNIQUE (institution_id, environment, centre_id, room_code)
);

CREATE TABLE IF NOT EXISTS seat_allocations (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  exam_session_id VARCHAR(128) NOT NULL,
  exam_title VARCHAR(240) NOT NULL,
  exam_date VARCHAR(32) NOT NULL,
  exam_slot VARCHAR(64) NOT NULL,
  room_id VARCHAR(128) NOT NULL REFERENCES examination_rooms(id) ON DELETE CASCADE,
  seat_number VARCHAR(32) NOT NULL,
  row_index INT NOT NULL,
  col_index INT NOT NULL,
  student_id VARCHAR(128) NOT NULL,
  student_name VARCHAR(200) NOT NULL,
  register_number VARCHAR(64) NOT NULL,
  course_code VARCHAR(64) NOT NULL,
  hall_ticket_no VARCHAR(80) NOT NULL,
  attendance_status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (attendance_status IN ('PENDING', 'PRESENT', 'ABSENT', 'MALPRACTICE')),
  allocated_by VARCHAR(160) NOT NULL,
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, exam_session_id, register_number),
  UNIQUE (institution_id, environment, exam_session_id, room_id, seat_number)
);
CREATE INDEX IF NOT EXISTS idx_seat_alloc_reg ON seat_allocations (institution_id, environment, register_number);

-- MODULE 04: SEMESTER & ACADEMIC PLANNER
CREATE TABLE IF NOT EXISTS academic_years (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  label VARCHAR(64) NOT NULL,
  start_date VARCHAR(32) NOT NULL,
  end_date VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('UPCOMING', 'ACTIVE', 'COMPLETED')),
  UNIQUE (institution_id, environment, label)
);

CREATE TABLE IF NOT EXISTS semester_plans (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  academic_year_id VARCHAR(128) NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  title VARCHAR(240) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  semester_number INT NOT NULL,
  commencement_date VARCHAR(32) NOT NULL,
  instruction_end_date VARCHAR(32) NOT NULL,
  exam_start_date VARCHAR(32) NOT NULL,
  exam_end_date VARCHAR(32) NOT NULL,
  working_days_target INT NOT NULL DEFAULT 90,
  progress_percentage INT NOT NULL DEFAULT 0,
  approval_status VARCHAR(32) NOT NULL CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED')),
  approved_by VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS academic_calendar_events (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  semester_plan_id VARCHAR(128) REFERENCES semester_plans(id) ON DELETE CASCADE,
  title VARCHAR(240) NOT NULL,
  event_type VARCHAR(40) NOT NULL CHECK (event_type IN ('HOLIDAY', 'EXAM', 'ASSIGNMENT_DEADLINE', 'PROJECT_SUBMISSION', 'INTERNSHIP', 'MILESTONE', 'COMMENCEMENT')),
  start_date VARCHAR(32) NOT NULL,
  end_date VARCHAR(32) NOT NULL,
  department_name VARCHAR(160),
  description TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE
);

-- MODULE 05 & 06: EVENTS & ACTIVITIES + VENUE & RESOURCE BOOKING
CREATE TABLE IF NOT EXISTS venue_resources (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  code VARCHAR(64) NOT NULL,
  name VARCHAR(200) NOT NULL,
  resource_type VARCHAR(40) NOT NULL CHECK (resource_type IN ('AUDITORIUM', 'SEMINAR_HALL', 'CLASSROOM', 'LABORATORY', 'EQUIPMENT')),
  building VARCHAR(120) NOT NULL,
  capacity INT NOT NULL DEFAULT 1,
  amenities TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE',
  UNIQUE (institution_id, environment, code)
);

CREATE TABLE IF NOT EXISTS venue_bookings (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  resource_id VARCHAR(128) NOT NULL REFERENCES venue_resources(id) ON DELETE CASCADE,
  resource_name VARCHAR(200) NOT NULL,
  purpose VARCHAR(240) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  booking_date VARCHAR(32) NOT NULL,
  start_time VARCHAR(16) NOT NULL,
  end_time VARCHAR(16) NOT NULL,
  requested_by VARCHAR(160) NOT NULL,
  requested_by_role VARCHAR(64) NOT NULL,
  approval_status VARCHAR(24) NOT NULL CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  approved_by VARCHAR(160),
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutional_events (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  title VARCHAR(240) NOT NULL,
  category VARCHAR(48) NOT NULL CHECK (category IN ('CULTURAL', 'WORKSHOP', 'SEMINAR', 'GUEST_LECTURE', 'INDUSTRIAL_VISIT', 'LLL_EVENT', 'SPORTS', 'COMPETITION', 'ASSOCIATION')),
  department_name VARCHAR(160) NOT NULL,
  coordinator_name VARCHAR(160) NOT NULL,
  event_date VARCHAR(32) NOT NULL,
  start_time VARCHAR(16) NOT NULL,
  end_time VARCHAR(16) NOT NULL,
  venue_id VARCHAR(128),
  venue_name VARCHAR(200) NOT NULL,
  industry_partner VARCHAR(200),
  destination_city VARCHAR(120),
  itinerary_notes TEXT,
  safety_cleared BOOLEAN NOT NULL DEFAULT FALSE,
  lll_credits NUMERIC(4, 1),
  budget_allocated NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expense_actual NUMERIC(12, 2) NOT NULL DEFAULT 0,
  max_participants INT NOT NULL DEFAULT 200,
  approval_status VARCHAR(24) NOT NULL CHECK (approval_status IN ('PENDING_PRINCIPAL', 'APPROVED', 'COMPLETED', 'REJECTED')),
  approved_by VARCHAR(160),
  summary_report TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  event_id VARCHAR(128) NOT NULL REFERENCES institutional_events(id) ON DELETE CASCADE,
  participant_id VARCHAR(128) NOT NULL,
  participant_name VARCHAR(200) NOT NULL,
  register_number VARCHAR(64) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  guardian_consent BOOLEAN NOT NULL DEFAULT FALSE,
  attended BOOLEAN NOT NULL DEFAULT FALSE,
  certificate_issued BOOLEAN NOT NULL DEFAULT FALSE,
  certificate_code VARCHAR(80),
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, event_id, participant_id)
);

CREATE TABLE IF NOT EXISTS department_event_announcements (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  title VARCHAR(240) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  target_audience VARCHAR(160) NOT NULL,
  event_type VARCHAR(48) NOT NULL,
  event_date VARCHAR(32) NOT NULL,
  venue VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  priority VARCHAR(16) NOT NULL CHECK (priority IN ('NORMAL', 'HIGH', 'URGENT')),
  status VARCHAR(32) NOT NULL CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'ARCHIVED')),
  created_by VARCHAR(160) NOT NULL,
  approved_by VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- MODULE 08 & 09: COURSE CREATOR & ONLINE SYLLABUS CREATOR
CREATE TABLE IF NOT EXISTS course_blueprints (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  code VARCHAR(64) NOT NULL,
  title VARCHAR(240) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  duration_label VARCHAR(64) NOT NULL,
  total_semesters INT NOT NULL DEFAULT 6,
  total_credits INT NOT NULL DEFAULT 120,
  course_director_name VARCHAR(160) NOT NULL,
  tutor_name VARCHAR(160),
  description TEXT NOT NULL,
  approval_status VARCHAR(32) NOT NULL CHECK (approval_status IN ('DRAFT', 'HOD_PENDING', 'PRINCIPAL_PENDING', 'PUBLISHED', 'ARCHIVED', 'RETURNED')),
  published_to_students BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, code)
);

CREATE TABLE IF NOT EXISTS syllabus_documents (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  course_blueprint_id VARCHAR(128) REFERENCES course_blueprints(id) ON DELETE CASCADE,
  course_title VARCHAR(240) NOT NULL,
  semester_number INT NOT NULL,
  subject_code VARCHAR(64) NOT NULL,
  subject_title VARCHAR(240) NOT NULL,
  credits INT NOT NULL DEFAULT 4,
  theory_hours INT NOT NULL DEFAULT 45,
  practical_hours INT NOT NULL DEFAULT 15,
  version_number INT NOT NULL DEFAULT 1,
  approval_status VARCHAR(32) NOT NULL CHECK (approval_status IN ('DRAFT', 'HOD_APPROVED', 'PUBLISHED', 'RETURNED')),
  authored_by VARCHAR(160) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- MODULE 10 & RESULTS ENGINE: CONFIGURABLE GRADING, MARKS ENTRY, APPROVAL & REVALUATION
CREATE TABLE IF NOT EXISTS grading_scales (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  programme_name VARCHAR(160) NOT NULL,
  passing_percentage NUMERIC(5, 2) NOT NULL DEFAULT 40,
  internal_weightage NUMERIC(5, 2) NOT NULL DEFAULT 30,
  external_weightage NUMERIC(5, 2) NOT NULL DEFAULT 70,
  grades_json JSONB NOT NULL,
  updated_by VARCHAR(160) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marks_entries (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  exam_type VARCHAR(48) NOT NULL CHECK (exam_type IN ('SEMESTER_REGULAR', 'INTERNAL_ASSESSMENT', 'PRACTICAL_PROJECT', 'SUPPLEMENTARY')),
  semester_number INT NOT NULL,
  course_code VARCHAR(64) NOT NULL,
  subject_code VARCHAR(64) NOT NULL,
  subject_name VARCHAR(200) NOT NULL,
  credits INT NOT NULL DEFAULT 4,
  student_id VARCHAR(128) NOT NULL,
  student_name VARCHAR(200) NOT NULL,
  register_number VARCHAR(64) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  internal_marks NUMERIC(6, 2) NOT NULL DEFAULT 0,
  assignment_marks NUMERIC(6, 2) NOT NULL DEFAULT 0,
  seminar_marks NUMERIC(6, 2) NOT NULL DEFAULT 0,
  practical_marks NUMERIC(6, 2) NOT NULL DEFAULT 0,
  external_marks NUMERIC(6, 2) NOT NULL DEFAULT 0,
  max_marks NUMERIC(6, 2) NOT NULL DEFAULT 100,
  min_pass_marks NUMERIC(6, 2) NOT NULL DEFAULT 40,
  total_obtained NUMERIC(6, 2) NOT NULL DEFAULT 0,
  percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
  letter_grade VARCHAR(8) NOT NULL,
  grade_points NUMERIC(4, 2) NOT NULL DEFAULT 0,
  pass_status VARCHAR(16) NOT NULL CHECK (pass_status IN ('PASS', 'ARREAR')),
  workflow_status VARCHAR(32) NOT NULL CHECK (workflow_status IN (
    'DRAFT', 'SUBMITTED_TO_HOD', 'RETURNED_FOR_CORRECTION', 'CONTROLLER_LOCKED', 'PUBLISHED'
  )),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  version_no INT NOT NULL DEFAULT 1,
  faculty_name VARCHAR(160) NOT NULL,
  remarks TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, environment, exam_type, semester_number, subject_code, register_number)
);

CREATE TABLE IF NOT EXISTS revaluation_requests (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  marks_entry_id VARCHAR(128) NOT NULL REFERENCES marks_entries(id) ON DELETE CASCADE,
  student_id VARCHAR(128) NOT NULL,
  student_name VARCHAR(200) NOT NULL,
  register_number VARCHAR(64) NOT NULL,
  subject_code VARCHAR(64) NOT NULL,
  subject_name VARCHAR(200) NOT NULL,
  request_type VARCHAR(32) NOT NULL CHECK (request_type IN ('REVALUATION', 'RETOTALING', 'PHOTOCOPY')),
  previous_marks NUMERIC(6, 2) NOT NULL,
  revised_marks NUMERIC(6, 2),
  reason TEXT NOT NULL,
  status VARCHAR(32) NOT NULL CHECK (status IN ('REQUESTED', 'UNDER_REVIEW', 'REVISED', 'NO_CHANGE', 'REJECTED')),
  reviewed_by VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ECOSYSTEM HUB: EMPLOYERS, RESEARCH HUB & DIGITAL CAMPUS TWIN
CREATE TABLE IF NOT EXISTS employer_postings (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  company_name VARCHAR(200) NOT NULL,
  role_title VARCHAR(200) NOT NULL,
  package_ctc VARCHAR(80) NOT NULL,
  eligible_departments TEXT NOT NULL,
  min_cgpa NUMERIC(4, 2) NOT NULL DEFAULT 6.0,
  drive_date VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('OPEN', 'SHORTLISTING', 'CLOSED')),
  applicants_count INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS research_projects (
  id VARCHAR(128) PRIMARY KEY,
  institution_id VARCHAR(128) NOT NULL,
  environment VARCHAR(16) NOT NULL CHECK (environment IN ('PRODUCTION', 'DEMO')),
  title VARCHAR(240) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  lead_investigator VARCHAR(160) NOT NULL,
  funding_agency VARCHAR(160) NOT NULL,
  grant_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  patent_status VARCHAR(64) NOT NULL,
  stage VARCHAR(32) NOT NULL CHECK (stage IN ('PROPOSED', 'ACTIVE_LAB', 'PEER_REVIEW', 'PUBLISHED'))
);
