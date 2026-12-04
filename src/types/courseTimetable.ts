/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type EducationType = 'COLLEGE' | 'ACADEMY';
export type WeekdayCode = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
export type ScheduleStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'ARCHIVED';
export type PeriodType =
  | 'THEORY'
  | 'PRACTICAL'
  | 'TUTORIAL'
  | 'WORKSHOP'
  | 'ONLINE_LIVE'
  | 'ASSIGNMENT_DEADLINE'
  | 'EXAM';
export type DeliveryMode = 'OFFLINE' | 'ONLINE' | 'HYBRID';
export type RecurrenceRule = 'WEEKLY' | 'BIWEEKLY' | 'ONE_TIME';
export type EnvironmentScope = 'PRODUCTION' | 'DEMO';

export interface AcademicProgramme {
  id: string;
  institution_id: string;
  education_type: EducationType;
  code: string;
  name: string;
  department_name: string;
  hod_name: string;
  duration_semesters: number;
  timezone: string;
  status: 'ACTIVE' | 'ARCHIVED';
  is_simulated: boolean;
}

export interface AcademicCourse {
  id: string;
  institution_id: string;
  education_type: EducationType;
  programme_id: string;
  code: string;
  name: string;
  level: 'UG' | 'PG' | 'DIPLOMA' | 'CERTIFICATION' | 'BOOTCAMP';
  mode: DeliveryMode;
  fee: number;
  credit_total: number;
  status: 'ACTIVE' | 'ARCHIVED';
  is_simulated: boolean;
}

export interface AcademicSemester {
  id: string;
  institution_id: string;
  education_type: EducationType;
  programme_id: string;
  course_id: string;
  name: string;
  code: string;
  academic_year: string;
  start_date: string;
  end_date: string;
  status: 'ACTIVE' | 'UPCOMING' | 'COMPLETED';
  is_simulated: boolean;
}

export interface AcademicSubject {
  id: string;
  institution_id: string;
  education_type: EducationType;
  course_id: string;
  semester_id: string;
  code: string;
  name: string;
  paper_type: 'THEORY' | 'PRACTICAL' | 'HYBRID' | 'PROJECT' | 'MODULE';
  credits: number;
  weekly_hours: number;
  assigned_teacher_id: string;
  module_number?: number;
  is_simulated: boolean;
}

export interface AcademicBatch {
  id: string;
  institution_id: string;
  education_type: EducationType;
  course_id: string;
  semester_id: string;
  name: string;
  code: string;
  intake_capacity: number;
  enrolled_count: number;
  lead_teacher_id: string;
  mode: DeliveryMode;
  status: 'ACTIVE' | 'UPCOMING' | 'COMPLETED';
  is_simulated: boolean;
}

export interface FacultyRecord {
  id: string;
  institution_id: string;
  user_id?: string;
  employee_code: string;
  name: string;
  email: string;
  department: string;
  qualification: string;
  specialization: string;
  max_weekly_hours: number;
  status: 'ACTIVE' | 'ON_LEAVE';
  is_simulated: boolean;
}

export interface TrainerRecord {
  id: string;
  institution_id: string;
  user_id?: string;
  trainer_code: string;
  name: string;
  email: string;
  track_specialty: string;
  delivery_mode: DeliveryMode;
  max_weekly_hours: number;
  status: 'ACTIVE' | 'ON_LEAVE';
  is_simulated: boolean;
}

export interface ClassroomRecord {
  id: string;
  institution_id: string;
  code: string;
  name: string;
  room_type: 'LECTURE_HALL' | 'COMPUTER_LAB' | 'STUDIO_LAB' | 'EXAM_HALL' | 'ONLINE_VIRTUAL';
  capacity: number;
  building: string;
  floor: string;
  equipment_summary: string;
  is_virtual: boolean;
  is_simulated: boolean;
}

export interface PeriodSlotConfig {
  period_no: number;
  label: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
}

export interface InstitutionalHoliday {
  date: string;
  title: string;
  category: 'HOLIDAY' | 'EXAM_WEEK' | 'EVENT';
}

export interface TimetableTemplate {
  id: string;
  institution_id: string;
  education_type: EducationType;
  name: string;
  timezone: string;
  active_weekdays: WeekdayCode[];
  periods_config: PeriodSlotConfig[];
  holidays: InstitutionalHoliday[];
  requires_principal_approval: boolean;
  allow_weekend_sessions: boolean;
  is_simulated: boolean;
  updated_at: string;
}

export interface TimetableEntry {
  id: string;
  institution_id: string;
  education_type: EducationType;
  programme_id: string;
  course_id: string;
  batch_id: string;
  subject_id: string;
  assigned_teacher_id: string;
  substitute_teacher_id?: string;
  room_id: string;
  weekday: WeekdayCode;
  start_time: string;
  end_time: string;
  schedule_status: ScheduleStatus;
  semester_id?: string;
  template_id?: string;
  period_type: PeriodType;
  delivery_mode: DeliveryMode;
  meeting_link?: string;
  recurrence_rule: RecurrenceRule;
  effective_date?: string;
  module_title?: string;
  timezone: string;
  submitted_by?: string;
  approved_by?: string;
  approved_at?: string;
  is_simulated: boolean;
  created_at: string;
  updated_at: string;
}

export interface FacultyAvailabilityRecord {
  id: string;
  institution_id: string;
  teacher_id: string;
  teacher_role: 'FACULTY' | 'TRAINER';
  weekday: WeekdayCode;
  available_from: string;
  available_to: string;
  is_unavailable_block: boolean;
  reason: string;
  is_simulated: boolean;
}

export interface RoomAvailabilityRecord {
  id: string;
  institution_id: string;
  room_id: string;
  weekday: WeekdayCode;
  open_from: string;
  open_to: string;
  is_blocked: boolean;
  maintenance_note: string;
  is_simulated: boolean;
}

export interface TimetableChangeRecord {
  id: string;
  institution_id: string;
  education_type: EducationType;
  entry_id: string;
  action:
    | 'CREATED'
    | 'UPDATED'
    | 'MOVED'
    | 'SUBSTITUTE_ASSIGNED'
    | 'SUBMITTED_FOR_APPROVAL'
    | 'APPROVED_PUBLISHED'
    | 'REJECTED_TO_DRAFT'
    | 'DELETED';
  changed_by_id: string;
  changed_by_name: string;
  changed_by_role: string;
  summary: string;
  previous_snapshot?: Partial<TimetableEntry>;
  new_snapshot?: Partial<TimetableEntry>;
  is_simulated: boolean;
  created_at: string;
}

export interface ClassSessionRecord {
  id: string;
  institution_id: string;
  education_type: EducationType;
  timetable_entry_id: string;
  batch_id: string;
  subject_id: string;
  teacher_id: string;
  room_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  topic_covered: string;
  delivery_mode: DeliveryMode;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'SUBSTITUTED';
  is_simulated: boolean;
}

export interface SessionAttendanceRecord {
  id: string;
  institution_id: string;
  class_session_id: string;
  student_id: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  marked_by: string;
  marked_at: string;
  remarks?: string;
  is_simulated: boolean;
}

export interface ScheduleNotificationRecord {
  id: string;
  institution_id: string;
  education_type: EducationType;
  batch_id: string;
  title: string;
  message: string;
  audience: 'STUDENTS' | 'FACULTY' | 'ALL';
  created_at: string;
  is_simulated: boolean;
}

export interface ConflictDiagnostic {
  conflictType:
    | 'TEACHER_OVERLAP'
    | 'ROOM_OVERLAP'
    | 'BATCH_OVERLAP'
    | 'FACULTY_UNAVAILABLE'
    | 'ROOM_UNAVAILABLE'
    | 'BREAK_CONFLICT'
    | 'RULE_VIOLATION'
    | 'INVALID_TIME';
  message: string;
  conflictingEntryId?: string;
}

export interface CourseTimetableWorkspacePayload {
  environment: EnvironmentScope;
  institution_id: string;
  is_simulated: boolean;
  academic_programmes: AcademicProgramme[];
  courses: AcademicCourse[];
  semesters: AcademicSemester[];
  subjects: AcademicSubject[];
  batches: AcademicBatch[];
  faculty: FacultyRecord[];
  trainers: TrainerRecord[];
  classrooms: ClassroomRecord[];
  timetable_templates: TimetableTemplate[];
  timetable_entries: TimetableEntry[];
  faculty_availability: FacultyAvailabilityRecord[];
  room_availability: RoomAvailabilityRecord[];
  timetable_changes: TimetableChangeRecord[];
  class_sessions: ClassSessionRecord[];
  attendance: SessionAttendanceRecord[];
  schedule_notifications: ScheduleNotificationRecord[];
}
