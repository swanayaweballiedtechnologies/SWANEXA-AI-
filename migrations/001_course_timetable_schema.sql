-- SWANNEXA AI — Course Management & Timetable Scheduling Relational Schema (PostgreSQL)
-- Dual-level College ERP & Professional Academy LMS tables with strict tenant isolation.

CREATE TABLE IF NOT EXISTS academic_programmes (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  code VARCHAR(32) NOT NULL,
  name VARCHAR(200) NOT NULL,
  department_name VARCHAR(160) NOT NULL,
  hod_name VARCHAR(160),
  duration_semesters INTEGER NOT NULL DEFAULT 6,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  programme_id VARCHAR(64) REFERENCES academic_programmes(id) ON DELETE SET NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(200) NOT NULL,
  level VARCHAR(32) NOT NULL DEFAULT 'DIPLOMA',
  mode VARCHAR(24) NOT NULL DEFAULT 'HYBRID',
  fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  credit_total INTEGER NOT NULL DEFAULT 24,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS semesters (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  programme_id VARCHAR(64) REFERENCES academic_programmes(id) ON DELETE CASCADE,
  course_id VARCHAR(64) REFERENCES courses(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(32) NOT NULL,
  academic_year VARCHAR(32) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS faculty (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64),
  employee_code VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(200) NOT NULL,
  department VARCHAR(160) NOT NULL,
  qualification VARCHAR(160),
  specialization VARCHAR(200),
  max_weekly_hours INTEGER NOT NULL DEFAULT 24,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS trainers (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64),
  trainer_code VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(200) NOT NULL,
  track_specialty VARCHAR(200) NOT NULL,
  delivery_mode VARCHAR(24) NOT NULL DEFAULT 'HYBRID',
  max_weekly_hours INTEGER NOT NULL DEFAULT 28,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS subjects (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  course_id VARCHAR(64) NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester_id VARCHAR(64) REFERENCES semesters(id) ON DELETE SET NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(200) NOT NULL,
  paper_type VARCHAR(24) NOT NULL CHECK (paper_type IN ('THEORY', 'PRACTICAL', 'HYBRID', 'PROJECT', 'MODULE')),
  credits INTEGER NOT NULL DEFAULT 4,
  weekly_hours INTEGER NOT NULL DEFAULT 4,
  assigned_teacher_id VARCHAR(64),
  module_number INTEGER,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS batches (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  course_id VARCHAR(64) NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester_id VARCHAR(64) REFERENCES semesters(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(32) NOT NULL,
  intake_capacity INTEGER NOT NULL DEFAULT 40,
  enrolled_count INTEGER NOT NULL DEFAULT 0,
  lead_teacher_id VARCHAR(64),
  mode VARCHAR(24) NOT NULL DEFAULT 'HYBRID',
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS classrooms (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  room_type VARCHAR(32) NOT NULL CHECK (room_type IN ('LECTURE_HALL', 'COMPUTER_LAB', 'STUDIO_LAB', 'EXAM_HALL', 'ONLINE_VIRTUAL')),
  capacity INTEGER NOT NULL DEFAULT 40,
  building VARCHAR(120) NOT NULL,
  floor VARCHAR(40),
  equipment_summary TEXT,
  is_virtual BOOLEAN NOT NULL DEFAULT FALSE,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS timetable_templates (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  name VARCHAR(160) NOT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  active_weekdays JSONB NOT NULL,
  periods_config JSONB NOT NULL,
  holidays JSONB NOT NULL DEFAULT '[]'::jsonb,
  requires_principal_approval BOOLEAN NOT NULL DEFAULT TRUE,
  allow_weekend_sessions BOOLEAN NOT NULL DEFAULT FALSE,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS timetable_entries (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  programme_id VARCHAR(64) NOT NULL,
  course_id VARCHAR(64) NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  batch_id VARCHAR(64) NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  subject_id VARCHAR(64) NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  assigned_teacher_id VARCHAR(64) NOT NULL,
  substitute_teacher_id VARCHAR(64),
  room_id VARCHAR(64) NOT NULL REFERENCES classrooms(id) ON DELETE RESTRICT,
  weekday VARCHAR(8) NOT NULL CHECK (weekday IN ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN')),
  start_time VARCHAR(8) NOT NULL,
  end_time VARCHAR(8) NOT NULL,
  schedule_status VARCHAR(32) NOT NULL CHECK (schedule_status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'ARCHIVED')),
  semester_id VARCHAR(64),
  template_id VARCHAR(64),
  period_type VARCHAR(32) NOT NULL DEFAULT 'THEORY',
  delivery_mode VARCHAR(24) NOT NULL DEFAULT 'OFFLINE',
  meeting_link TEXT,
  recurrence_rule VARCHAR(24) NOT NULL DEFAULT 'WEEKLY',
  effective_date DATE,
  module_title VARCHAR(200),
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  submitted_by VARCHAR(160),
  approved_by VARCHAR(160),
  approved_at TIMESTAMPTZ,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tt_scope ON timetable_entries (institution_id, education_type, weekday, schedule_status);
CREATE INDEX IF NOT EXISTS idx_tt_teacher ON timetable_entries (institution_id, assigned_teacher_id, weekday, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_tt_room ON timetable_entries (institution_id, room_id, weekday, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_tt_batch ON timetable_entries (institution_id, batch_id, weekday, start_time, end_time);

CREATE TABLE IF NOT EXISTS faculty_availability (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  teacher_role VARCHAR(16) NOT NULL CHECK (teacher_role IN ('FACULTY', 'TRAINER')),
  weekday VARCHAR(8) NOT NULL CHECK (weekday IN ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN')),
  available_from VARCHAR(8) NOT NULL,
  available_to VARCHAR(8) NOT NULL,
  is_unavailable_block BOOLEAN NOT NULL DEFAULT FALSE,
  reason VARCHAR(200),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS room_availability (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  room_id VARCHAR(64) NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  weekday VARCHAR(8) NOT NULL CHECK (weekday IN ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN')),
  open_from VARCHAR(8) NOT NULL,
  open_to VARCHAR(8) NOT NULL,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_note VARCHAR(200),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS timetable_changes (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  entry_id VARCHAR(64) NOT NULL,
  action VARCHAR(40) NOT NULL,
  changed_by_id VARCHAR(64) NOT NULL,
  changed_by_name VARCHAR(160) NOT NULL,
  changed_by_role VARCHAR(40) NOT NULL,
  summary TEXT NOT NULL,
  previous_snapshot JSONB,
  new_snapshot JSONB,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS class_sessions (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  education_type VARCHAR(16) NOT NULL CHECK (education_type IN ('COLLEGE', 'ACADEMY')),
  timetable_entry_id VARCHAR(64) NOT NULL REFERENCES timetable_entries(id) ON DELETE CASCADE,
  batch_id VARCHAR(64) NOT NULL,
  subject_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  room_id VARCHAR(64) NOT NULL,
  session_date DATE NOT NULL,
  start_time VARCHAR(8) NOT NULL,
  end_time VARCHAR(8) NOT NULL,
  topic_covered VARCHAR(240),
  delivery_mode VARCHAR(24) NOT NULL DEFAULT 'OFFLINE',
  status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS attendance (
  id VARCHAR(64) PRIMARY KEY,
  institution_id VARCHAR(64) NOT NULL,
  class_session_id VARCHAR(64) NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
  student_id VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
  marked_by VARCHAR(160) NOT NULL,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remarks VARCHAR(200),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);
