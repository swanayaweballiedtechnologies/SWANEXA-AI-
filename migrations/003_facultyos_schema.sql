-- ============================================================================
-- SWANEXA AI — FACULTYOS MULTI-INSTITUTION SCHEMA MIGRATION (003)
-- Additive PostgreSQL schema preserving all existing LMS/ERP tables & data.
-- ============================================================================

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  campus_name TEXT NOT NULL DEFAULT 'Main Campus',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  hod_faculty_id TEXT,
  hod_name TEXT,
  programmes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, code)
);

CREATE TABLE IF NOT EXISTS faculty (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  user_id TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  designation TEXT NOT NULL,
  qualification TEXT NOT NULL,
  specialisation TEXT NOT NULL,
  experience_years NUMERIC(4,1) NOT NULL DEFAULT 0,
  primary_department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  campus_name TEXT NOT NULL DEFAULT 'Main Campus',
  employment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'TRANSFERRED', 'DEACTIVATED')),
  joining_date DATE NOT NULL,
  weekly_target_hours INTEGER NOT NULL DEFAULT 16,
  qr_badge_code TEXT NOT NULL,
  documents_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, employee_id)
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  user_id TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  designation TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  campus_name TEXT NOT NULL DEFAULT 'Main Campus',
  shift_name TEXT NOT NULL DEFAULT 'Day Shift',
  shift_start TEXT NOT NULL DEFAULT '09:00',
  shift_end TEXT NOT NULL DEFAULT '17:30',
  employment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'TRANSFERRED', 'DEACTIVATED')),
  joining_date DATE NOT NULL,
  qr_badge_code TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, employee_id)
);

CREATE TABLE IF NOT EXISTS faculty_departments (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  allocation_role TEXT NOT NULL DEFAULT 'MEMBER',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (faculty_id, department_id)
);

CREATE TABLE IF NOT EXISTS faculty_subjects (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE RESTRICT,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  programme TEXT NOT NULL,
  semester TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  weekly_hours INTEGER NOT NULL DEFAULT 4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  campus_name TEXT NOT NULL DEFAULT 'Main Campus',
  room_code TEXT NOT NULL,
  room_name TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  capacity INTEGER NOT NULL DEFAULT 60,
  room_type TEXT NOT NULL DEFAULT 'LECTURE_HALL',
  UNIQUE (institution_id, room_code)
);

CREATE TABLE IF NOT EXISTS timetables (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL,
  programme TEXT NOT NULL,
  semester TEXT NOT NULL,
  section_name TEXT NOT NULL DEFAULT 'A',
  effective_from DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS timetable_periods (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  timetable_id TEXT NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT')),
  period_number INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE RESTRICT,
  substitute_faculty_id TEXT REFERENCES faculty(id) ON DELETE SET NULL,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE RESTRICT,
  period_status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (period_status IN ('SCHEDULED', 'SUBSTITUTED', 'CANCELLED')),
  remarks TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faculty_workload (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL,
  assigned_hours INTEGER NOT NULL DEFAULT 0,
  target_hours INTEGER NOT NULL DEFAULT 16,
  substituted_hours INTEGER NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, faculty_id, academic_year)
);

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE RESTRICT,
  timetable_period_id TEXT REFERENCES timetable_periods(id) ON DELETE SET NULL,
  programme TEXT NOT NULL,
  semester TEXT NOT NULL,
  section_name TEXT NOT NULL DEFAULT 'A',
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  session_date DATE NOT NULL,
  period_label TEXT NOT NULL,
  location_note TEXT,
  qr_window_seconds INTEGER NOT NULL DEFAULT 25,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS qr_tokens (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  session_id TEXT NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  nonce TEXT NOT NULL UNIQUE,
  token_signature TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  session_id TEXT NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  register_number TEXT NOT NULL,
  student_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE', 'ON_DUTY', 'ON_LEAVE')),
  verification_method TEXT NOT NULL CHECK (verification_method IN ('QR_SCAN', 'MANUAL', 'LEAVE_SYNC')),
  scanned_token_nonce TEXT,
  marked_by TEXT NOT NULL,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance_corrections (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  attendance_record_id TEXT NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  original_status TEXT NOT NULL,
  corrected_status TEXT NOT NULL,
  reason TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  correction_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (correction_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faculty_attendance (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  late_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  early_departure BOOLEAN NOT NULL DEFAULT FALSE,
  working_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'LATE', 'HALF_DAY', 'ON_LEAVE', 'ABSENT')),
  qr_method TEXT NOT NULL DEFAULT 'QR_ID_SCAN',
  correction_note TEXT,
  UNIQUE (institution_id, faculty_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  late_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  early_departure BOOLEAN NOT NULL DEFAULT FALSE,
  working_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'LATE', 'HALF_DAY', 'ON_LEAVE', 'ABSENT')),
  shift_name TEXT NOT NULL DEFAULT 'Day Shift',
  UNIQUE (institution_id, staff_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS leave_balances (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  applicant_id TEXT NOT NULL,
  applicant_type TEXT NOT NULL CHECK (applicant_type IN ('FACULTY', 'STAFF')),
  academic_year TEXT NOT NULL,
  casual_remaining INTEGER NOT NULL DEFAULT 12,
  earned_remaining INTEGER NOT NULL DEFAULT 15,
  medical_remaining INTEGER NOT NULL DEFAULT 10,
  on_duty_remaining INTEGER NOT NULL DEFAULT 10,
  UNIQUE (institution_id, applicant_id, academic_year)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  applicant_id TEXT NOT NULL,
  applicant_type TEXT NOT NULL CHECK (applicant_type IN ('FACULTY', 'STAFF')),
  applicant_name TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('CASUAL', 'EARNED', 'MEDICAL', 'ON_DUTY')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days INTEGER NOT NULL,
  reason TEXT NOT NULL,
  attachment_name TEXT,
  workflow_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (workflow_status IN ('SUBMITTED', 'HOD_APPROVED', 'PRINCIPAL_APPROVED', 'REJECTED')),
  hod_reviewed_by TEXT,
  hod_reviewed_at TIMESTAMPTZ,
  principal_reviewed_by TEXT,
  principal_reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS facultyos_notifications (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  recipient_id TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS facultyos_audit_logs (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facultyos_faculty_inst ON faculty(institution_id, primary_department_id);
CREATE INDEX IF NOT EXISTS idx_facultyos_staff_inst ON staff(institution_id, department_id);
CREATE INDEX IF NOT EXISTS idx_facultyos_periods_inst_day ON timetable_periods(institution_id, day_of_week, period_number);
CREATE INDEX IF NOT EXISTS idx_facultyos_att_session ON attendance_records(institution_id, session_id, student_id);
CREATE INDEX IF NOT EXISTS idx_facultyos_leaves_inst ON leave_requests(institution_id, workflow_status, applicant_id);
CREATE INDEX IF NOT EXISTS idx_facultyos_audit_inst ON facultyos_audit_logs(institution_id, created_at DESC);
