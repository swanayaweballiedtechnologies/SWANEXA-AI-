/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import type {
  AcademicBatch,
  AcademicCourse,
  AcademicProgramme,
  AcademicSemester,
  AcademicSubject,
  ClassSessionRecord,
  ClassroomRecord,
  ConflictDiagnostic,
  CourseTimetableWorkspacePayload,
  DeliveryMode,
  EducationType,
  EnvironmentScope,
  FacultyAvailabilityRecord,
  FacultyRecord,
  PeriodType,
  RecurrenceRule,
  RoomAvailabilityRecord,
  ScheduleNotificationRecord,
  ScheduleStatus,
  SessionAttendanceRecord,
  TimetableChangeRecord,
  TimetableEntry,
  TimetableTemplate,
  TrainerRecord,
  WeekdayCode,
} from './src/types/courseTimetable.ts';

interface RelationalBucket {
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

interface CourseTimetableStoreFile {
  demoSeedVersion?: number;
  production: RelationalBucket;
  demo: RelationalBucket;
}

const DEMO_SEED_VERSION = 2;

const DATA_DIR = path.resolve(process.cwd(), '.swanexa-data');
const STORE_PATH = path.join(DATA_DIR, 'course_timetable_store.json');

const ALL_WEEKDAYS: WeekdayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const COLLEGE_WEEKDAYS: WeekdayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function parseTimeToMinutes(hhmm: string): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return -1;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

const SANDBOX_TENANT_IDS = new Set(['ten-early-college', 'ten-early-academy', 'ten-demo-sandbox']);

function resolveScope(institutionId?: string, requestedEnv?: string): {
  environment: EnvironmentScope;
  institutionId: string;
} {
  const cleanId = (institutionId || '').trim();
  if (SANDBOX_TENANT_IDS.has(cleanId) || requestedEnv === 'DEMO') {
    return {
      environment: 'DEMO',
      institutionId: SANDBOX_TENANT_IDS.has(cleanId) ? cleanId : 'ten-demo-sandbox',
    };
  }
  return {
    environment: 'PRODUCTION',
    institutionId: cleanId || 'ten-swanaya-academy',
  };
}

function buildSeedBucket(institutionId: string, isSimulated: boolean): RelationalBucket {
  const now = new Date().toISOString();
  const pfx = isSimulated ? 'demo' : 'prod';

  const academic_programmes: AcademicProgramme[] = [
    {
      id: `${pfx}-prog-col-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      code: 'BSC-CSME',
      name: 'B.Sc. Computer Science & Media Engineering',
      department_name: 'Department of Computing & Digital Systems',
      hod_name: isSimulated ? 'Prof. Arvind Krishnan (Demo HOD)' : 'Prof. Devika Ramesh',
      duration_semesters: 6,
      timezone: 'Asia/Kolkata',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-prog-col-2`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      code: 'BCOM-FIN',
      name: 'B.Com. FinTech & Enterprise Analytics',
      department_name: 'Department of Commerce & Quantitative Finance',
      hod_name: isSimulated ? 'Dr. Sreekumar Varma (Demo HOD)' : 'Dr. Harishankar Pillai',
      duration_semesters: 6,
      timezone: 'Asia/Kolkata',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-prog-aca-1`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      code: 'PRO-GENAI',
      name: 'Professional Full-Stack AI & Production Studio Track',
      department_name: 'Swanaya Professional Academy Wing',
      hod_name: isSimulated ? 'Rohan Varma (Lead Trainer)' : 'Aadithyan M Menon',
      duration_semesters: 2,
      timezone: 'Asia/Kolkata',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
  ];

  const courses: AcademicCourse[] = [
    {
      id: `${pfx}-crs-col-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[0].id,
      code: 'CSME-UG',
      name: 'B.Sc. CS & Media Systems (Semester IV)',
      level: 'UG',
      mode: 'HYBRID',
      fee: 78000,
      credit_total: 24,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-crs-col-2`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[1].id,
      code: 'FT-UG',
      name: 'B.Com. FinTech & Data Ledger (Semester II)',
      level: 'UG',
      mode: 'OFFLINE',
      fee: 64000,
      credit_total: 22,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-crs-aca-1`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      programme_id: academic_programmes[2].id,
      code: 'ACAD-AI-PRO',
      name: 'Applied GenAI & TypeScript Cloud Engineering Diploma',
      level: 'DIPLOMA',
      mode: 'HYBRID',
      fee: 145000,
      credit_total: 18,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
  ];

  const semesters: AcademicSemester[] = [
    {
      id: `${pfx}-sem-col-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[0].id,
      course_id: courses[0].id,
      name: 'Semester IV — Spring 2026',
      code: 'SEM-4-2026',
      academic_year: '2026-2027',
      start_date: '2026-07-01',
      end_date: '2026-12-20',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-sem-aca-1`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      programme_id: academic_programmes[2].id,
      course_id: courses[2].id,
      name: 'Cohort Module Term 01 — Q4 2026',
      code: 'MOD-Q4-2026',
      academic_year: '2026',
      start_date: '2026-10-01',
      end_date: '2027-02-28',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
  ];

  const faculty: FacultyRecord[] = [
    {
      id: `${pfx}-fac-1`,
      institution_id: institutionId,
      user_id: isSimulated ? 'demo-faculty' : 'usr-inst-1',
      employee_code: 'FAC-201',
      name: isSimulated ? 'Prof. Ananya Deshmukh (Demo Faculty)' : 'Prof. Ananya Deshmukh',
      email: isSimulated ? 'faculty@demo.swanexa.edu' : 'ananya.d@swanayamedia.com',
      department: 'Department of Computing & Digital Systems',
      qualification: 'M.Tech AI Systems',
      specialization: 'Distributed Architecture & TypeScript',
      max_weekly_hours: 20,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-fac-2`,
      institution_id: institutionId,
      user_id: isSimulated ? 'demo-hod' : 'usr-hod-1',
      employee_code: 'FAC-102',
      name: isSimulated ? 'Prof. Arvind Krishnan (Demo HOD)' : 'Dr. Karthik Subramanian',
      email: isSimulated ? 'hod.cs@demo.swanexa.edu' : 'karthik.s@swanayamedia.com',
      department: 'Department of Computing & Digital Systems',
      qualification: 'Ph.D. Computer Science',
      specialization: 'Database Internals & Operating Systems',
      max_weekly_hours: 16,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-fac-3`,
      institution_id: institutionId,
      employee_code: 'FAC-304',
      name: isSimulated ? 'Dr. Meera Nair (Substitute Pool)' : 'Dr. Meera Nair',
      email: isSimulated ? 'meera.sub@demo.swanexa.edu' : 'meera.nair@swanayamedia.com',
      department: 'Department of Commerce & Quantitative Finance',
      qualification: 'Ph.D. Quantitative Analytics',
      specialization: 'Financial Modeling & Applied Statistics',
      max_weekly_hours: 18,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
  ];

  const trainers: TrainerRecord[] = [
    {
      id: `${pfx}-trn-1`,
      institution_id: institutionId,
      user_id: isSimulated ? 'demo-trainer' : 'usr-trn-1',
      trainer_code: 'TRN-01',
      name: isSimulated ? 'Rohan Varma (Demo Academy Trainer)' : 'Rohan Varma',
      email: isSimulated ? 'trainer@demo.swanexa.edu' : 'rohan.varma@swanayamedia.com',
      track_specialty: 'Full-Stack React, Node & Cloud Labs',
      delivery_mode: 'HYBRID',
      max_weekly_hours: 24,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-trn-2`,
      institution_id: institutionId,
      trainer_code: 'TRN-02',
      name: isSimulated ? 'Sneha Menon (Studio Trainer)' : 'Sneha Menon',
      email: isSimulated ? 'sneha.studio@demo.swanexa.edu' : 'sneha.menon@swanayamedia.com',
      track_specialty: 'AI Prompt Engineering & Media Pipelines',
      delivery_mode: 'ONLINE',
      max_weekly_hours: 20,
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
  ];

  const subjects: AcademicSubject[] = [
    {
      id: `${pfx}-sub-col-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      course_id: courses[0].id,
      semester_id: semesters[0].id,
      code: 'CS401',
      name: 'PostgreSQL Internals & Relational Systems',
      paper_type: 'THEORY',
      credits: 4,
      weekly_hours: 4,
      assigned_teacher_id: faculty[1].id,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-sub-col-2`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      course_id: courses[0].id,
      semester_id: semesters[0].id,
      code: 'CS402L',
      name: 'Cloud Full-Stack Practical Lab',
      paper_type: 'PRACTICAL',
      credits: 2,
      weekly_hours: 4,
      assigned_teacher_id: faculty[0].id,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-sub-col-3`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      course_id: courses[0].id,
      semester_id: semesters[0].id,
      code: 'CS403',
      name: 'Quantitative Algorithms & Applied AI',
      paper_type: 'THEORY',
      credits: 4,
      weekly_hours: 3,
      assigned_teacher_id: faculty[2].id,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-sub-aca-1`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      course_id: courses[2].id,
      semester_id: semesters[1].id,
      code: 'MOD-01',
      name: 'Module 1: TypeScript Backend & API Security',
      paper_type: 'MODULE',
      credits: 6,
      weekly_hours: 6,
      assigned_teacher_id: trainers[0].id,
      module_number: 1,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-sub-aca-2`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      course_id: courses[2].id,
      semester_id: semesters[1].id,
      code: 'MOD-02',
      name: 'Module 2: Multimodal AI Agents & Deployment Sprint',
      paper_type: 'MODULE',
      credits: 6,
      weekly_hours: 5,
      assigned_teacher_id: trainers[1].id,
      module_number: 2,
      is_simulated: isSimulated,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-sub-col-4`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            course_id: courses[1].id,
            semester_id: semesters[0].id,
            code: 'FT201',
            name: 'FinTech Systems & Enterprise Ledger Analytics',
            paper_type: 'THEORY' as AcademicSubject['paper_type'],
            credits: 4,
            weekly_hours: 4,
            assigned_teacher_id: faculty[2].id,
            is_simulated: isSimulated,
          },
          {
            id: `${pfx}-sub-aca-3`,
            institution_id: institutionId,
            education_type: 'ACADEMY' as EducationType,
            course_id: courses[2].id,
            semester_id: semesters[1].id,
            code: 'MOD-03',
            name: 'Module 3: Capstone Deployment & Live Client Critique',
            paper_type: 'PROJECT' as AcademicSubject['paper_type'],
            credits: 6,
            weekly_hours: 5,
            assigned_teacher_id: trainers[0].id,
            module_number: 3,
            is_simulated: isSimulated,
          },
        ]
      : []),
  ];

  const batches: AcademicBatch[] = [
    {
      id: `${pfx}-bat-col-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      course_id: courses[0].id,
      semester_id: semesters[0].id,
      name: 'CSME 2026 Batch A',
      code: 'CSME-4A',
      intake_capacity: 60,
      enrolled_count: 48,
      lead_teacher_id: faculty[0].id,
      mode: 'OFFLINE',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-bat-col-2`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            course_id: courses[1].id,
            semester_id: semesters[0].id,
            name: 'B.Com FinTech Batch A',
            code: 'FT-2A',
            intake_capacity: 60,
            enrolled_count: 42,
            lead_teacher_id: faculty[2].id,
            mode: 'HYBRID' as DeliveryMode,
            status: 'ACTIVE' as AcademicBatch['status'],
            is_simulated: isSimulated,
          },
        ]
      : []),
    {
      id: `${pfx}-bat-aca-1`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      course_id: courses[2].id,
      semester_id: semesters[1].id,
      name: 'Academy Pro Cohort — Evening Hybrid',
      code: 'PRO-COH-09',
      intake_capacity: 35,
      enrolled_count: 26,
      lead_teacher_id: trainers[0].id,
      mode: 'HYBRID',
      status: 'ACTIVE',
      is_simulated: isSimulated,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-bat-aca-2`,
            institution_id: institutionId,
            education_type: 'ACADEMY' as EducationType,
            course_id: courses[2].id,
            semester_id: semesters[1].id,
            name: 'Weekend Executive AI Sprint',
            code: 'PRO-WKND-10',
            intake_capacity: 30,
            enrolled_count: 18,
            lead_teacher_id: trainers[1].id,
            mode: 'ONLINE' as DeliveryMode,
            status: 'ACTIVE' as AcademicBatch['status'],
            is_simulated: isSimulated,
          },
        ]
      : []),
  ];

  const classrooms: ClassroomRecord[] = [
    {
      id: `${pfx}-rm-101`,
      institution_id: institutionId,
      code: 'LH-101',
      name: 'Alan Turing Lecture Hall 101',
      room_type: 'LECTURE_HALL',
      capacity: 80,
      building: 'Academic Block A',
      floor: '1st Floor',
      equipment_summary: '4K Smartboard, Dual Mic Array, Lecture Capture',
      is_virtual: false,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-rm-lab1`,
      institution_id: institutionId,
      code: 'LAB-A2',
      name: 'Cloud Systems Computing Lab A2',
      room_type: 'COMPUTER_LAB',
      capacity: 64,
      building: 'Engineering Wing',
      floor: '2nd Floor',
      equipment_summary: '64 Linux Workstations, Fiber Uplinks, Projector',
      is_virtual: false,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-rm-stu1`,
      institution_id: institutionId,
      code: 'STU-B1',
      name: 'Swanaya Production Studio Lab B1',
      room_type: 'STUDIO_LAB',
      capacity: 40,
      building: 'Media Tower',
      floor: '3rd Floor',
      equipment_summary: 'DaVinci Resolve Suites, Acoustic Booth, Lighting Grid',
      is_virtual: false,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-rm-exam1`,
      institution_id: institutionId,
      code: 'EXH-01',
      name: 'Central Examination Hall 01',
      room_type: 'EXAM_HALL',
      capacity: 120,
      building: 'Senate Block',
      floor: 'Ground Floor',
      equipment_summary: 'Proctored Desk Bays, Invigilator Console',
      is_virtual: false,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-rm-online`,
      institution_id: institutionId,
      code: 'VCR-LIVE',
      name: 'Virtual Live Classroom (HD Stream)',
      room_type: 'ONLINE_VIRTUAL',
      capacity: 300,
      building: 'Cloud Campus',
      floor: 'Virtual',
      equipment_summary: 'WebRTC Virtual Room + Recording Archive',
      is_virtual: true,
      is_simulated: isSimulated,
    },
  ];

  const timetable_templates: TimetableTemplate[] = [
    {
      id: `${pfx}-tpl-college`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      name: isSimulated ? 'Demo College Mon–Sat Bell Schedule' : 'College ERP Mon–Sat Bell Schedule',
      timezone: 'Asia/Kolkata',
      active_weekdays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
      periods_config: [
        { period_no: 1, label: 'Period 1', start_time: '09:00', end_time: '09:55', is_break: false },
        { period_no: 2, label: 'Period 2', start_time: '10:00', end_time: '10:55', is_break: false },
        { period_no: 0, label: 'Morning Tea Break', start_time: '10:55', end_time: '11:15', is_break: true },
        { period_no: 3, label: 'Period 3', start_time: '11:15', end_time: '12:10', is_break: false },
        { period_no: 4, label: 'Period 4', start_time: '12:15', end_time: '13:10', is_break: false },
        { period_no: 0, label: 'Lunch Recess', start_time: '13:10', end_time: '14:00', is_break: true },
        { period_no: 5, label: 'Period 5 (Lab / Practical)', start_time: '14:00', end_time: '15:45', is_break: false },
        { period_no: 6, label: 'Period 6 (Tutorial / Exam)', start_time: '15:50', end_time: '16:45', is_break: false },
      ],
      holidays: [
        { date: '2026-12-25', title: 'Winter Institutional Holiday', category: 'HOLIDAY' },
        { date: '2026-12-14', title: 'Semester Practical Examinations Begin', category: 'EXAM_WEEK' },
      ],
      requires_principal_approval: true,
      allow_weekend_sessions: false,
      is_simulated: isSimulated,
      updated_at: now,
    },
    {
      id: `${pfx}-tpl-academy`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      name: isSimulated ? 'Demo Academy Hybrid Cohort Grid' : 'Academy LMS Module & Workshop Grid',
      timezone: 'Asia/Kolkata',
      active_weekdays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      periods_config: [
        { period_no: 1, label: 'Morning Cohort Block', start_time: '10:00', end_time: '12:00', is_break: false },
        { period_no: 2, label: 'Afternoon Studio Lab', start_time: '14:00', end_time: '16:00', is_break: false },
        { period_no: 0, label: 'Cohort Break', start_time: '16:00', end_time: '16:30', is_break: true },
        { period_no: 3, label: 'Evening Live Online', start_time: '18:30', end_time: '20:30', is_break: false },
        { period_no: 4, label: 'Weekend Capstone Clinic', start_time: '10:30', end_time: '13:00', is_break: false },
      ],
      holidays: [
        { date: '2026-12-25', title: 'Studio Maintenance Holiday', category: 'HOLIDAY' },
      ],
      requires_principal_approval: false,
      allow_weekend_sessions: true,
      is_simulated: isSimulated,
      updated_at: now,
    },
  ];

  const timetable_entries: TimetableEntry[] = [
    // College ERP sample Mon-Sat entries (Published + Draft for Principal workflow demo!)
    {
      id: `${pfx}-tt-col-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[0].id,
      course_id: courses[0].id,
      batch_id: batches[0].id,
      subject_id: subjects[0].id,
      assigned_teacher_id: faculty[1].id,
      room_id: classrooms[0].id,
      weekday: 'MON',
      start_time: '09:00',
      end_time: '09:55',
      schedule_status: 'PUBLISHED',
      semester_id: semesters[0].id,
      template_id: timetable_templates[0].id,
      period_type: 'THEORY',
      delivery_mode: 'OFFLINE',
      recurrence_rule: 'WEEKLY',
      effective_date: '2026-12-07',
      timezone: 'Asia/Kolkata',
      submitted_by: faculty[1].name,
      approved_by: 'Principal Executive Desk',
      approved_at: now,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    {
      id: `${pfx}-tt-col-2`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[0].id,
      course_id: courses[0].id,
      batch_id: batches[0].id,
      subject_id: subjects[2].id,
      assigned_teacher_id: faculty[2].id,
      room_id: classrooms[0].id,
      weekday: 'TUE',
      start_time: '10:00',
      end_time: '10:55',
      schedule_status: 'PUBLISHED',
      semester_id: semesters[0].id,
      template_id: timetable_templates[0].id,
      period_type: 'THEORY',
      delivery_mode: 'OFFLINE',
      recurrence_rule: 'WEEKLY',
      effective_date: '2026-12-08',
      timezone: 'Asia/Kolkata',
      submitted_by: faculty[1].name,
      approved_by: 'Principal Executive Desk',
      approved_at: now,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    {
      id: `${pfx}-tt-col-3`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[0].id,
      course_id: courses[0].id,
      batch_id: batches[0].id,
      subject_id: subjects[1].id,
      assigned_teacher_id: faculty[0].id,
      room_id: classrooms[1].id,
      weekday: 'WED',
      start_time: '14:00',
      end_time: '15:45',
      schedule_status: 'PUBLISHED',
      semester_id: semesters[0].id,
      template_id: timetable_templates[0].id,
      period_type: 'PRACTICAL',
      delivery_mode: 'OFFLINE',
      recurrence_rule: 'WEEKLY',
      effective_date: '2026-12-09',
      timezone: 'Asia/Kolkata',
      submitted_by: faculty[1].name,
      approved_by: 'Principal Executive Desk',
      approved_at: now,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    {
      id: `${pfx}-tt-col-4`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      programme_id: academic_programmes[0].id,
      course_id: courses[0].id,
      batch_id: batches[0].id,
      subject_id: subjects[0].id,
      assigned_teacher_id: faculty[1].id,
      room_id: classrooms[3].id,
      weekday: 'SAT',
      start_time: '11:15',
      end_time: '12:10',
      schedule_status: 'PENDING_APPROVAL',
      semester_id: semesters[0].id,
      template_id: timetable_templates[0].id,
      period_type: 'EXAM',
      delivery_mode: 'OFFLINE',
      recurrence_rule: 'ONE_TIME',
      effective_date: '2026-12-12',
      timezone: 'Asia/Kolkata',
      submitted_by: faculty[1].name,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    // Academy LMS entries
    {
      id: `${pfx}-tt-aca-1`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      programme_id: academic_programmes[2].id,
      course_id: courses[2].id,
      batch_id: batches[1].id,
      subject_id: subjects[3].id,
      assigned_teacher_id: trainers[0].id,
      room_id: classrooms[4].id,
      weekday: 'MON',
      start_time: '18:30',
      end_time: '20:30',
      schedule_status: 'PUBLISHED',
      semester_id: semesters[1].id,
      template_id: timetable_templates[1].id,
      period_type: 'ONLINE_LIVE',
      delivery_mode: 'ONLINE',
      meeting_link: 'https://meet.swanexa.ai/pro-coh-09-mod1',
      recurrence_rule: 'WEEKLY',
      effective_date: '2026-12-07',
      module_title: 'Module 1: Express & Role Validation',
      timezone: 'Asia/Kolkata',
      submitted_by: trainers[0].name,
      approved_by: 'Academy Director',
      approved_at: now,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    {
      id: `${pfx}-tt-aca-2`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      programme_id: academic_programmes[2].id,
      course_id: courses[2].id,
      batch_id: batches[1].id,
      subject_id: subjects[4].id,
      assigned_teacher_id: trainers[1].id,
      room_id: classrooms[2].id,
      weekday: 'SAT',
      start_time: '10:30',
      end_time: '13:00',
      schedule_status: 'PUBLISHED',
      semester_id: semesters[1].id,
      template_id: timetable_templates[1].id,
      period_type: 'WORKSHOP',
      delivery_mode: 'HYBRID',
      meeting_link: 'https://meet.swanexa.ai/pro-coh-09-studio',
      recurrence_rule: 'WEEKLY',
      effective_date: '2026-12-12',
      module_title: 'Module 2: Studio Agent Workshop',
      timezone: 'Asia/Kolkata',
      submitted_by: trainers[1].name,
      approved_by: 'Academy Director',
      approved_at: now,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    {
      id: `${pfx}-tt-aca-3`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      programme_id: academic_programmes[2].id,
      course_id: courses[2].id,
      batch_id: batches[1].id,
      subject_id: subjects[3].id,
      assigned_teacher_id: trainers[0].id,
      room_id: classrooms[4].id,
      weekday: 'FRI',
      start_time: '18:30',
      end_time: '20:30',
      schedule_status: 'PUBLISHED',
      semester_id: semesters[1].id,
      template_id: timetable_templates[1].id,
      period_type: 'ASSIGNMENT_DEADLINE',
      delivery_mode: 'ONLINE',
      recurrence_rule: 'ONE_TIME',
      effective_date: '2026-12-18',
      module_title: 'Milestone 1 Architecture Submission Due',
      timezone: 'Asia/Kolkata',
      submitted_by: trainers[0].name,
      approved_by: 'Academy Director',
      approved_at: now,
      is_simulated: isSimulated,
      created_at: now,
      updated_at: now,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-tt-col-5`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            programme_id: academic_programmes[0].id,
            course_id: courses[0].id,
            batch_id: batches[0].id,
            subject_id: subjects[0].id,
            assigned_teacher_id: faculty[1].id,
            substitute_teacher_id: faculty[2].id,
            room_id: classrooms[0].id,
            weekday: 'THU' as WeekdayCode,
            start_time: '11:15',
            end_time: '12:10',
            schedule_status: 'PUBLISHED' as ScheduleStatus,
            semester_id: semesters[0].id,
            template_id: timetable_templates[0].id,
            period_type: 'TUTORIAL' as PeriodType,
            delivery_mode: 'HYBRID' as DeliveryMode,
            meeting_link: 'https://meet.swanexa.ai/csme-4a-tutorial',
            recurrence_rule: 'WEEKLY' as RecurrenceRule,
            effective_date: '2026-12-10',
            module_title: 'CS401 Query Optimization Clinic (Substitute Covering)',
            timezone: 'Asia/Kolkata',
            submitted_by: faculty[1].name,
            approved_by: 'Principal Executive Desk',
            approved_at: now,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
          {
            id: `${pfx}-tt-col-6`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            programme_id: academic_programmes[1].id,
            course_id: courses[1].id,
            batch_id: batches[1].id,
            subject_id: subjects[5].id,
            assigned_teacher_id: faculty[2].id,
            room_id: classrooms[4].id,
            weekday: 'MON' as WeekdayCode,
            start_time: '10:00',
            end_time: '10:55',
            schedule_status: 'PUBLISHED' as ScheduleStatus,
            semester_id: semesters[0].id,
            template_id: timetable_templates[0].id,
            period_type: 'TUTORIAL' as PeriodType,
            delivery_mode: 'ONLINE' as DeliveryMode,
            meeting_link: 'https://meet.swanexa.ai/ft-2a-biweekly',
            recurrence_rule: 'BIWEEKLY' as RecurrenceRule,
            effective_date: '2026-12-07',
            timezone: 'Asia/Kolkata',
            submitted_by: faculty[2].name,
            approved_by: 'Principal Executive Desk',
            approved_at: now,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
          {
            id: `${pfx}-tt-col-7`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            programme_id: academic_programmes[1].id,
            course_id: courses[1].id,
            batch_id: batches[1].id,
            subject_id: subjects[5].id,
            assigned_teacher_id: faculty[2].id,
            room_id: classrooms[0].id,
            weekday: 'FRI' as WeekdayCode,
            start_time: '12:15',
            end_time: '13:10',
            schedule_status: 'DRAFT' as ScheduleStatus,
            semester_id: semesters[0].id,
            template_id: timetable_templates[0].id,
            period_type: 'THEORY' as PeriodType,
            delivery_mode: 'OFFLINE' as DeliveryMode,
            recurrence_rule: 'WEEKLY' as RecurrenceRule,
            effective_date: '2026-12-11',
            timezone: 'Asia/Kolkata',
            submitted_by: faculty[2].name,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
          {
            id: `${pfx}-tt-col-8`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            programme_id: academic_programmes[0].id,
            course_id: courses[0].id,
            batch_id: batches[0].id,
            subject_id: subjects[2].id,
            assigned_teacher_id: faculty[0].id,
            room_id: classrooms[3].id,
            weekday: 'FRI' as WeekdayCode,
            start_time: '15:50',
            end_time: '16:45',
            schedule_status: 'DRAFT' as ScheduleStatus,
            semester_id: semesters[0].id,
            template_id: timetable_templates[0].id,
            period_type: 'EXAM' as PeriodType,
            delivery_mode: 'OFFLINE' as DeliveryMode,
            recurrence_rule: 'ONE_TIME' as RecurrenceRule,
            effective_date: '2026-12-11',
            module_title: 'CS403 Internal Assessment Viva',
            timezone: 'Asia/Kolkata',
            submitted_by: faculty[0].name,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
          {
            id: `${pfx}-tt-aca-4`,
            institution_id: institutionId,
            education_type: 'ACADEMY' as EducationType,
            programme_id: academic_programmes[2].id,
            course_id: courses[2].id,
            batch_id: batches[2].id,
            subject_id: subjects[4].id,
            assigned_teacher_id: trainers[1].id,
            room_id: classrooms[2].id,
            weekday: 'WED' as WeekdayCode,
            start_time: '18:30',
            end_time: '20:30',
            schedule_status: 'DRAFT' as ScheduleStatus,
            semester_id: semesters[1].id,
            template_id: timetable_templates[1].id,
            period_type: 'WORKSHOP' as PeriodType,
            delivery_mode: 'HYBRID' as DeliveryMode,
            meeting_link: 'https://meet.swanexa.ai/pro-coh-09-wed',
            recurrence_rule: 'BIWEEKLY' as RecurrenceRule,
            effective_date: '2026-12-09',
            module_title: 'Module 2: Multi-Agent Evaluation Lab (Draft)',
            timezone: 'Asia/Kolkata',
            submitted_by: trainers[1].name,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
          {
            id: `${pfx}-tt-aca-5`,
            institution_id: institutionId,
            education_type: 'ACADEMY' as EducationType,
            programme_id: academic_programmes[2].id,
            course_id: courses[2].id,
            batch_id: batches[3].id,
            subject_id: subjects[6].id,
            assigned_teacher_id: trainers[0].id,
            room_id: classrooms[2].id,
            weekday: 'THU' as WeekdayCode,
            start_time: '14:00',
            end_time: '16:00',
            schedule_status: 'PENDING_APPROVAL' as ScheduleStatus,
            semester_id: semesters[1].id,
            template_id: timetable_templates[1].id,
            period_type: 'PRACTICAL' as PeriodType,
            delivery_mode: 'OFFLINE' as DeliveryMode,
            recurrence_rule: 'WEEKLY' as RecurrenceRule,
            effective_date: '2026-12-10',
            module_title: 'Module 3: Capstone Hardware Studio Review',
            timezone: 'Asia/Kolkata',
            submitted_by: trainers[0].name,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
          {
            id: `${pfx}-tt-aca-6`,
            institution_id: institutionId,
            education_type: 'ACADEMY' as EducationType,
            programme_id: academic_programmes[2].id,
            course_id: courses[2].id,
            batch_id: batches[3].id,
            subject_id: subjects[6].id,
            assigned_teacher_id: trainers[0].id,
            room_id: classrooms[4].id,
            weekday: 'SUN' as WeekdayCode,
            start_time: '10:30',
            end_time: '13:00',
            schedule_status: 'PUBLISHED' as ScheduleStatus,
            semester_id: semesters[1].id,
            template_id: timetable_templates[1].id,
            period_type: 'ONLINE_LIVE' as PeriodType,
            delivery_mode: 'ONLINE' as DeliveryMode,
            meeting_link: 'https://meet.swanexa.ai/pro-wknd-10-sun',
            recurrence_rule: 'WEEKLY' as RecurrenceRule,
            effective_date: '2026-12-13',
            module_title: 'Weekend Capstone Live Architecture Clinic',
            timezone: 'Asia/Kolkata',
            submitted_by: trainers[0].name,
            approved_by: 'Academy Director',
            approved_at: now,
            is_simulated: isSimulated,
            created_at: now,
            updated_at: now,
          },
        ]
      : []),
  ];

  const faculty_availability: FacultyAvailabilityRecord[] = [
    {
      id: `${pfx}-fav-1`,
      institution_id: institutionId,
      teacher_id: faculty[0].id,
      teacher_role: 'FACULTY',
      weekday: 'FRI',
      available_from: '09:00',
      available_to: '11:00',
      is_unavailable_block: true,
      reason: 'Research Colloquium & Senate Review',
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-fav-2`,
      institution_id: institutionId,
      teacher_id: trainers[0].id,
      teacher_role: 'TRAINER',
      weekday: 'SUN',
      available_from: '09:00',
      available_to: '13:00',
      is_unavailable_block: false,
      reason: 'Weekend Bootcamp Window',
      is_simulated: isSimulated,
    },
  ];

  const room_availability: RoomAvailabilityRecord[] = [
    {
      id: `${pfx}-rav-1`,
      institution_id: institutionId,
      room_id: classrooms[1].id,
      weekday: 'THU',
      open_from: '15:45',
      open_to: '17:00',
      is_blocked: true,
      maintenance_note: 'Lab Workstation Image Update',
      is_simulated: isSimulated,
    },
  ];

  const timetable_changes: TimetableChangeRecord[] = [
    {
      id: `${pfx}-chg-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      entry_id: timetable_entries[0].id,
      action: 'APPROVED_PUBLISHED',
      changed_by_id: 'SYSTEM_SEED',
      changed_by_name: isSimulated ? 'Dr. Kavitha Nair (Demo Principal)' : 'Principal Executive Desk',
      changed_by_role: 'PRINCIPAL',
      summary: `${isSimulated ? '[SIMULATED DEMO] ' : ''}Published Monday CS401 Lecture in Hall 101`,
      is_simulated: isSimulated,
      created_at: now,
    },
    {
      id: `${pfx}-chg-2`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      entry_id: timetable_entries[3].id,
      action: 'SUBMITTED_FOR_APPROVAL',
      changed_by_id: faculty[1].id,
      changed_by_name: faculty[1].name,
      changed_by_role: 'HOD',
      summary: 'Submitted Saturday Mid-Term Exam Timetable slot for Principal sign-off',
      is_simulated: isSimulated,
      created_at: now,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-chg-3`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            entry_id: `${pfx}-tt-col-5`,
            action: 'SUBSTITUTE_ASSIGNED' as TimetableChangeRecord['action'],
            changed_by_id: faculty[1].id,
            changed_by_name: faculty[1].name,
            changed_by_role: 'HOD',
            summary: `Assigned substitute ${faculty[2].name} for Thursday CS401 Hybrid Tutorial`,
            is_simulated: isSimulated,
            created_at: now,
          },
        ]
      : []),
  ];

  const class_sessions: ClassSessionRecord[] = [
    {
      id: `${pfx}-ses-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      timetable_entry_id: timetable_entries[0].id,
      batch_id: batches[0].id,
      subject_id: subjects[0].id,
      teacher_id: faculty[1].id,
      room_id: classrooms[0].id,
      session_date: '2026-12-07',
      start_time: '09:00',
      end_time: '09:55',
      topic_covered: 'B-Tree Indexing & Exclusion Constraints in PostgreSQL',
      delivery_mode: 'OFFLINE',
      status: 'COMPLETED',
      is_simulated: isSimulated,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-ses-2`,
            institution_id: institutionId,
            education_type: 'COLLEGE' as EducationType,
            timetable_entry_id: `${pfx}-tt-col-5`,
            batch_id: batches[0].id,
            subject_id: subjects[0].id,
            teacher_id: faculty[2].id,
            room_id: classrooms[0].id,
            session_date: '2026-12-10',
            start_time: '11:15',
            end_time: '12:10',
            topic_covered: 'Substitute Session: Query Execution Plan Tuning',
            delivery_mode: 'HYBRID' as DeliveryMode,
            status: 'SUBSTITUTED' as ClassSessionRecord['status'],
            is_simulated: isSimulated,
          },
          {
            id: `${pfx}-ses-3`,
            institution_id: institutionId,
            education_type: 'ACADEMY' as EducationType,
            timetable_entry_id: `${pfx}-tt-aca-1`,
            batch_id: batches[2].id,
            subject_id: subjects[3].id,
            teacher_id: trainers[0].id,
            room_id: classrooms[4].id,
            session_date: '2026-12-07',
            start_time: '18:30',
            end_time: '20:30',
            topic_covered: 'Express API Security, JWT Sessions & Tenant Isolation',
            delivery_mode: 'ONLINE' as DeliveryMode,
            status: 'SCHEDULED' as ClassSessionRecord['status'],
            is_simulated: isSimulated,
          },
        ]
      : []),
  ];

  const attendance: SessionAttendanceRecord[] = [
    {
      id: `${pfx}-att-1`,
      institution_id: institutionId,
      class_session_id: class_sessions[0].id,
      student_id: isSimulated ? 'demo-st-1' : 'st-1',
      status: 'PRESENT',
      marked_by: faculty[1].name,
      marked_at: now,
      remarks: 'Attended morning lecture',
      is_simulated: isSimulated,
    },
    ...(isSimulated
      ? [
          {
            id: `${pfx}-att-2`,
            institution_id: institutionId,
            class_session_id: class_sessions[0].id,
            student_id: 'demo-st-2',
            status: 'LATE' as SessionAttendanceRecord['status'],
            marked_by: faculty[1].name,
            marked_at: now,
            remarks: 'Joined 10 mins after bell',
            is_simulated: isSimulated,
          },
          {
            id: `${pfx}-att-3`,
            institution_id: institutionId,
            class_session_id: `${pfx}-ses-3`,
            student_id: 'demo-st-3',
            status: 'PRESENT' as SessionAttendanceRecord['status'],
            marked_by: trainers[0].name,
            marked_at: now,
            remarks: 'Verified via Live Online check-in',
            is_simulated: isSimulated,
          },
        ]
      : []),
  ];

  const schedule_notifications: ScheduleNotificationRecord[] = [
    {
      id: `${pfx}-snot-1`,
      institution_id: institutionId,
      education_type: 'COLLEGE',
      batch_id: batches[0].id,
      title: isSimulated
        ? 'Simulated Demo Schedule Active (CSME-4A & FT-2A)'
        : 'Semester IV College Timetable Published',
      message: 'Mon–Sat lecture, Practical Lab, Tutorial, and Exam review slots are active in the timetable engine.',
      audience: 'ALL',
      created_at: now,
      is_simulated: isSimulated,
    },
    {
      id: `${pfx}-snot-2`,
      institution_id: institutionId,
      education_type: 'ACADEMY',
      batch_id: isSimulated ? batches[2].id : batches[1].id,
      title: 'Academy Module 1 Assignment Deadline Scheduled',
      message: 'Milestone 1 Architecture Submission is scheduled for Friday 18:30 (Asia/Kolkata).',
      audience: 'STUDENTS',
      created_at: now,
      is_simulated: isSimulated,
    },
  ];

  return {
    academic_programmes,
    courses,
    semesters,
    subjects,
    batches,
    faculty,
    trainers,
    classrooms,
    timetable_templates,
    timetable_entries,
    faculty_availability,
    room_availability,
    timetable_changes,
    class_sessions,
    attendance,
    schedule_notifications,
  };
}

function readFullStore(): CourseTimetableStoreFile {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial: CourseTimetableStoreFile = {
        demoSeedVersion: DEMO_SEED_VERSION,
        production: buildSeedBucket('ten-swanaya-academy', false),
        demo: buildSeedBucket('ten-demo-sandbox', true),
      };
      ensureBucketTenantSeededInternal(initial.demo, 'ten-early-college', true);
      ensureBucketTenantSeededInternal(initial.demo, 'ten-early-academy', true);
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const store: CourseTimetableStoreFile = {
      demoSeedVersion: parsed.demoSeedVersion || 1,
      production: parsed.production || buildSeedBucket('ten-swanaya-academy', false),
      demo: parsed.demo || buildSeedBucket('ten-demo-sandbox', true),
    };
    if ((store.demoSeedVersion || 0) < DEMO_SEED_VERSION) {
      store.demoSeedVersion = DEMO_SEED_VERSION;
      store.demo = buildSeedBucket('ten-demo-sandbox', true);
      ensureBucketTenantSeededInternal(store.demo, 'ten-early-college', true);
      ensureBucketTenantSeededInternal(store.demo, 'ten-early-academy', true);
      writeFullStore(store);
    }
    return store;
  } catch (err) {
    console.warn('[Timetable Store] Falling back to memory seed:', err);
    return {
      demoSeedVersion: DEMO_SEED_VERSION,
      production: buildSeedBucket('ten-swanaya-academy', false),
      demo: buildSeedBucket('ten-demo-sandbox', true),
    };
  }
}

function writeFullStore(store: CourseTimetableStoreFile) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Timetable Store] Disk write error:', err);
  }
}

function ensureBucketTenantSeededInternal(
  bucket: RelationalBucket,
  institutionId: string,
  isSimulated: boolean
): boolean {
  const exists = bucket.academic_programmes.some((p) => p.institution_id === institutionId);
  if (exists) return false;

  const seeded = buildSeedBucket(institutionId, isSimulated);
  const idPrefix = institutionId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);
  const remap = (oldId?: string) => (oldId ? `${idPrefix}-${oldId}` : oldId);
  const cloneWithPrefix = <T extends { id: string }>(arr: T[]): T[] =>
    arr.map((item) => ({ ...item, id: `${idPrefix}-${item.id}` }));

  bucket.academic_programmes.push(...cloneWithPrefix(seeded.academic_programmes));
  bucket.courses.push(
    ...seeded.courses.map((c) => ({
      ...c,
      id: `${idPrefix}-${c.id}`,
      programme_id: remap(c.programme_id) || c.programme_id,
    }))
  );
  bucket.semesters.push(
    ...seeded.semesters.map((s) => ({
      ...s,
      id: `${idPrefix}-${s.id}`,
      programme_id: remap(s.programme_id) || s.programme_id,
      course_id: remap(s.course_id) || s.course_id,
    }))
  );
  bucket.faculty.push(...cloneWithPrefix(seeded.faculty));
  bucket.trainers.push(...cloneWithPrefix(seeded.trainers));
  bucket.classrooms.push(...cloneWithPrefix(seeded.classrooms));
  bucket.timetable_templates.push(...cloneWithPrefix(seeded.timetable_templates));
  bucket.subjects.push(
    ...seeded.subjects.map((s) => ({
      ...s,
      id: `${idPrefix}-${s.id}`,
      course_id: remap(s.course_id) || s.course_id,
      semester_id: remap(s.semester_id) || s.semester_id,
      assigned_teacher_id: remap(s.assigned_teacher_id) || s.assigned_teacher_id,
    }))
  );
  bucket.batches.push(
    ...seeded.batches.map((b) => ({
      ...b,
      id: `${idPrefix}-${b.id}`,
      course_id: remap(b.course_id) || b.course_id,
      semester_id: remap(b.semester_id) || b.semester_id,
      lead_teacher_id: remap(b.lead_teacher_id) || b.lead_teacher_id,
    }))
  );
  bucket.timetable_entries.push(
    ...seeded.timetable_entries.map((e) => ({
      ...e,
      id: `${idPrefix}-${e.id}`,
      programme_id: remap(e.programme_id) || e.programme_id,
      course_id: remap(e.course_id) || e.course_id,
      batch_id: remap(e.batch_id) || e.batch_id,
      subject_id: remap(e.subject_id) || e.subject_id,
      assigned_teacher_id: remap(e.assigned_teacher_id) || e.assigned_teacher_id,
      substitute_teacher_id: remap(e.substitute_teacher_id),
      room_id: remap(e.room_id) || e.room_id,
      semester_id: remap(e.semester_id),
      template_id: remap(e.template_id),
    }))
  );
  bucket.faculty_availability.push(
    ...seeded.faculty_availability.map((fa) => ({
      ...fa,
      id: `${idPrefix}-${fa.id}`,
      teacher_id: remap(fa.teacher_id) || fa.teacher_id,
    }))
  );
  bucket.room_availability.push(
    ...seeded.room_availability.map((ra) => ({
      ...ra,
      id: `${idPrefix}-${ra.id}`,
      room_id: remap(ra.room_id) || ra.room_id,
    }))
  );
  bucket.timetable_changes.push(
    ...seeded.timetable_changes.map((chg) => ({
      ...chg,
      id: `${idPrefix}-${chg.id}`,
      entry_id: remap(chg.entry_id) || chg.entry_id,
    }))
  );
  bucket.class_sessions.push(
    ...seeded.class_sessions.map((ses) => ({
      ...ses,
      id: `${idPrefix}-${ses.id}`,
      timetable_entry_id: remap(ses.timetable_entry_id) || ses.timetable_entry_id,
      batch_id: remap(ses.batch_id) || ses.batch_id,
      subject_id: remap(ses.subject_id) || ses.subject_id,
      teacher_id: remap(ses.teacher_id) || ses.teacher_id,
      room_id: remap(ses.room_id) || ses.room_id,
    }))
  );
  bucket.attendance.push(
    ...seeded.attendance.map((att) => ({
      ...att,
      id: `${idPrefix}-${att.id}`,
      class_session_id: remap(att.class_session_id) || att.class_session_id,
    }))
  );
  bucket.schedule_notifications.push(
    ...seeded.schedule_notifications.map((n) => ({
      ...n,
      id: `${idPrefix}-${n.id}`,
      batch_id: remap(n.batch_id) || n.batch_id,
    }))
  );
  return true;
}

function ensureBucketTenantSeeded(
  store: CourseTimetableStoreFile,
  bucket: RelationalBucket,
  institutionId: string,
  isSimulated: boolean
) {
  if (ensureBucketTenantSeededInternal(bucket, institutionId, isSimulated)) {
    writeFullStore(store);
  }
}

function ensureProductionTenantSeeded(store: CourseTimetableStoreFile, institutionId: string) {
  ensureBucketTenantSeeded(store, store.production, institutionId, false);
}

export function resetDemoTimetableWorkspace(institutionId?: string) {
  const store = readFullStore();
  if (institutionId && !SANDBOX_TENANT_IDS.has(institutionId)) {
    throw new Error('Forbidden: Reset is restricted exclusively to isolated Demo / Early Access sandboxes.');
  }
  store.demoSeedVersion = DEMO_SEED_VERSION;
  if (institutionId) {
    const filterKeepOther = <T extends { institution_id: string }>(arr: T[]) =>
      arr.filter((item) => item.institution_id !== institutionId);
    store.demo = {
      academic_programmes: filterKeepOther(store.demo.academic_programmes),
      courses: filterKeepOther(store.demo.courses),
      semesters: filterKeepOther(store.demo.semesters),
      subjects: filterKeepOther(store.demo.subjects),
      batches: filterKeepOther(store.demo.batches),
      faculty: filterKeepOther(store.demo.faculty),
      trainers: filterKeepOther(store.demo.trainers),
      classrooms: filterKeepOther(store.demo.classrooms),
      timetable_templates: filterKeepOther(store.demo.timetable_templates),
      timetable_entries: filterKeepOther(store.demo.timetable_entries),
      faculty_availability: filterKeepOther(store.demo.faculty_availability),
      room_availability: filterKeepOther(store.demo.room_availability),
      timetable_changes: filterKeepOther(store.demo.timetable_changes),
      class_sessions: filterKeepOther(store.demo.class_sessions),
      attendance: filterKeepOther(store.demo.attendance),
      schedule_notifications: filterKeepOther(store.demo.schedule_notifications),
    };
    ensureBucketTenantSeeded(store, store.demo, institutionId, true);
  } else {
    store.demo = buildSeedBucket('ten-demo-sandbox', true);
    ensureBucketTenantSeeded(store, store.demo, 'ten-early-college', true);
    ensureBucketTenantSeeded(store, store.demo, 'ten-early-academy', true);
  }
  writeFullStore(store);
}

export function getWorkspaceData(params: {
  institutionId?: string;
  environment?: string;
  educationType?: string;
}): CourseTimetableWorkspacePayload {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();

  if (environment === 'PRODUCTION') {
    ensureProductionTenantSeeded(store, institutionId);
  } else {
    ensureBucketTenantSeeded(store, store.demo, institutionId, true);
  }

  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const filterInst = <T extends { institution_id: string }>(arr: T[]) =>
    arr.filter((item) => item.institution_id === institutionId);

  const filterEdu = <T extends { institution_id: string; education_type?: EducationType }>(arr: T[]) =>
    arr.filter(
      (item) =>
        item.institution_id === institutionId &&
        (!params.educationType ||
          params.educationType === 'ALL' ||
          item.education_type === params.educationType)
    );

  return {
    environment,
    institution_id: institutionId,
    is_simulated: environment === 'DEMO',
    academic_programmes: filterEdu(bucket.academic_programmes),
    courses: filterEdu(bucket.courses),
    semesters: filterEdu(bucket.semesters),
    subjects: filterEdu(bucket.subjects),
    batches: filterEdu(bucket.batches),
    faculty: filterInst(bucket.faculty),
    trainers: filterInst(bucket.trainers),
    classrooms: filterInst(bucket.classrooms),
    timetable_templates: filterEdu(bucket.timetable_templates),
    timetable_entries: filterEdu(bucket.timetable_entries),
    faculty_availability: filterInst(bucket.faculty_availability),
    room_availability: filterInst(bucket.room_availability),
    timetable_changes: filterEdu(bucket.timetable_changes),
    class_sessions: filterEdu(bucket.class_sessions),
    attendance: filterInst(bucket.attendance),
    schedule_notifications: filterEdu(bucket.schedule_notifications),
  };
}

export function validateTimetableCandidate(
  bucket: RelationalBucket,
  candidate: {
    id?: string;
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
    period_type: PeriodType;
    delivery_mode: DeliveryMode;
    effective_date?: string;
  }
): { valid: boolean; conflicts: ConflictDiagnostic[] } {
  const conflicts: ConflictDiagnostic[] = [];
  const inst = candidate.institution_id;

  if (!ALL_WEEKDAYS.includes(candidate.weekday)) {
    conflicts.push({
      conflictType: 'RULE_VIOLATION',
      message: `Invalid weekday "${candidate.weekday}".`,
    });
  }

  const startMins = parseTimeToMinutes(candidate.start_time);
  const endMins = parseTimeToMinutes(candidate.end_time);
  if (startMins < 0 || endMins < 0 || endMins <= startMins) {
    conflicts.push({
      conflictType: 'INVALID_TIME',
      message: 'End time must be strictly after start time in HH:MM (24-hour) format.',
    });
    return { valid: false, conflicts };
  }

  // Template Rules (College vs Academy)
  const template = bucket.timetable_templates.find(
    (t) => t.institution_id === inst && t.education_type === candidate.education_type
  );

  if (template) {
    if (
      candidate.education_type === 'COLLEGE' &&
      !template.allow_weekend_sessions &&
      !template.active_weekdays.includes(candidate.weekday)
    ) {
      conflicts.push({
        conflictType: 'RULE_VIOLATION',
        message: `College ERP rule restricts schedules to ${template.active_weekdays.join('–')} (${candidate.weekday} disabled).`,
      });
    }

    // Break conflict check
    for (const slot of template.periods_config) {
      if (!slot.is_break) continue;
      const bStart = parseTimeToMinutes(slot.start_time);
      const bEnd = parseTimeToMinutes(slot.end_time);
      if (bStart >= 0 && bEnd >= 0 && intervalsOverlap(startMins, endMins, bStart, bEnd)) {
        conflicts.push({
          conflictType: 'BREAK_CONFLICT',
          message: `Period overlaps configured ${slot.label} (${slot.start_time}–${slot.end_time}).`,
        });
      }
    }

    // Holiday conflict check
    if (candidate.effective_date) {
      const holiday = template.holidays.find(
        (h) => h.date === candidate.effective_date && h.category === 'HOLIDAY'
      );
      if (holiday) {
        conflicts.push({
          conflictType: 'RULE_VIOLATION',
          message: `Institutional calendar holiday on ${holiday.date}: "${holiday.title}".`,
        });
      }
    }
  } else if (candidate.education_type === 'COLLEGE' && !COLLEGE_WEEKDAYS.includes(candidate.weekday)) {
    conflicts.push({
      conflictType: 'RULE_VIOLATION',
      message: 'College ERP classes run Monday–Saturday only.',
    });
  }

  // Room checks
  const room = bucket.classrooms.find((r) => r.institution_id === inst && r.id === candidate.room_id);
  const batch = bucket.batches.find((b) => b.institution_id === inst && b.id === candidate.batch_id);
  if (!room) {
    conflicts.push({
      conflictType: 'ROOM_UNAVAILABLE',
      message: 'Selected classroom or lab does not exist in this institution.',
    });
  } else {
    if (candidate.period_type === 'PRACTICAL' && candidate.delivery_mode === 'OFFLINE' && room.is_virtual) {
      conflicts.push({
        conflictType: 'RULE_VIOLATION',
        message: 'College Practical periods require a physical lab or studio room.',
      });
    }
    if (!room.is_virtual && batch && batch.enrolled_count > room.capacity) {
      conflicts.push({
        conflictType: 'RULE_VIOLATION',
        message: `Room capacity (${room.capacity}) is smaller than batch enrollment (${batch.enrolled_count}).`,
      });
    }
  }

  // Room availability blocks
  const roomBlocks = bucket.room_availability.filter(
    (ra) =>
      ra.institution_id === inst &&
      ra.room_id === candidate.room_id &&
      ra.weekday === candidate.weekday &&
      ra.is_blocked
  );
  for (const rb of roomBlocks) {
    const rStart = parseTimeToMinutes(rb.open_from);
    const rEnd = parseTimeToMinutes(rb.open_to);
    if (rStart >= 0 && rEnd >= 0 && intervalsOverlap(startMins, endMins, rStart, rEnd)) {
      conflicts.push({
        conflictType: 'ROOM_UNAVAILABLE',
        message: `Room blocked (${rb.open_from}–${rb.open_to}): ${rb.maintenance_note || 'Maintenance / Reserved'}.`,
      });
    }
  }

  // Faculty / Trainer availability unavailable blocks
  const effectiveTeacherId = candidate.substitute_teacher_id || candidate.assigned_teacher_id;
  const teacherBlocks = bucket.faculty_availability.filter(
    (fa) =>
      fa.institution_id === inst &&
      (fa.teacher_id === effectiveTeacherId || fa.teacher_id === candidate.assigned_teacher_id) &&
      fa.weekday === candidate.weekday &&
      fa.is_unavailable_block
  );
  for (const tb of teacherBlocks) {
    const tStart = parseTimeToMinutes(tb.available_from);
    const tEnd = parseTimeToMinutes(tb.available_to);
    if (tStart >= 0 && tEnd >= 0 && intervalsOverlap(startMins, endMins, tStart, tEnd)) {
      conflicts.push({
        conflictType: 'FACULTY_UNAVAILABLE',
        message: `Teacher unavailable (${tb.available_from}–${tb.available_to}): ${tb.reason || 'Unavailable block'}.`,
      });
    }
  }

  // Double-booking / Overlap Checks across ALL active entries in same institution & weekday
  const peerEntries = bucket.timetable_entries.filter(
    (e) =>
      e.institution_id === inst &&
      e.id !== candidate.id &&
      e.schedule_status !== 'ARCHIVED' &&
      e.weekday === candidate.weekday
  );

  for (const peer of peerEntries) {
    const pStart = parseTimeToMinutes(peer.start_time);
    const pEnd = parseTimeToMinutes(peer.end_time);
    if (!intervalsOverlap(startMins, endMins, pStart, pEnd)) continue;

    // 1. Faculty / Trainer Overlap
    const peerTeacher = peer.substitute_teacher_id || peer.assigned_teacher_id;
    if (peerTeacher === effectiveTeacherId) {
      conflicts.push({
        conflictType: 'TEACHER_OVERLAP',
        message: `Teacher double-booking on ${peer.weekday} ${peer.start_time}–${peer.end_time} (${peer.education_type} slot).`,
        conflictingEntryId: peer.id,
      });
    }

    // 2. Physical Classroom Overlap (Virtual classrooms can run parallel online cohorts)
    if (peer.room_id === candidate.room_id && (!room || !room.is_virtual)) {
      conflicts.push({
        conflictType: 'ROOM_OVERLAP',
        message: `Classroom ${room?.code || peer.room_id} is already booked on ${peer.weekday} ${peer.start_time}–${peer.end_time}.`,
        conflictingEntryId: peer.id,
      });
    }

    // 3. Student Batch Overlap (Deadlines don't block classroom attendance, but regular sessions cannot double-book same batch)
    if (
      peer.batch_id === candidate.batch_id &&
      candidate.period_type !== 'ASSIGNMENT_DEADLINE' &&
      peer.period_type !== 'ASSIGNMENT_DEADLINE'
    ) {
      conflicts.push({
        conflictType: 'BATCH_OVERLAP',
        message: `Student batch already has a scheduled session on ${peer.weekday} ${peer.start_time}–${peer.end_time}.`,
        conflictingEntryId: peer.id,
      });
    }
  }

  return { valid: conflicts.length === 0, conflicts };
}

export function validateCandidateAction(params: {
  institutionId?: string;
  environment?: string;
  candidate: any;
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  if (environment === 'PRODUCTION') {
    ensureProductionTenantSeeded(store, institutionId);
  }
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  return validateTimetableCandidate(bucket, {
    ...params.candidate,
    institution_id: institutionId,
  });
}

export function createTimetableEntryServer(params: {
  institutionId?: string;
  environment?: string;
  actor: { id: string; name: string; role: string };
  payload: {
    education_type: EducationType;
    programme_id: string;
    course_id: string;
    batch_id: string;
    subject_id: string;
    assigned_teacher_id: string;
    room_id: string;
    weekday: WeekdayCode;
    start_time: string;
    end_time: string;
    period_type: PeriodType;
    delivery_mode: DeliveryMode;
    meeting_link?: string;
    recurrence_rule?: RecurrenceRule;
    effective_date?: string;
    module_title?: string;
    semester_id?: string;
    schedule_status?: ScheduleStatus;
  };
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  if (environment === 'PRODUCTION') {
    ensureProductionTenantSeeded(store, institutionId);
  }
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const isSimulated = environment === 'DEMO';

  const check = validateTimetableCandidate(bucket, {
    ...params.payload,
    institution_id: institutionId,
  });

  if (!check.valid) {
    return {
      ok: false as const,
      status: 409,
      error: check.conflicts.map((c) => c.message).join(' '),
      conflicts: check.conflicts,
    };
  }

  const template = bucket.timetable_templates.find(
    (t) => t.institution_id === institutionId && t.education_type === params.payload.education_type
  );

  // Enforce governance rule in PRODUCTION: College ERP drafts stay DRAFT/PENDING_APPROVAL unless Principal/MD/Admin/SuperAdmin directly publishes
  const actorRole = params.actor.role.toUpperCase();
  const canPublishDirect =
    environment === 'DEMO' || ['PRINCIPAL', 'MD', 'ADMIN', 'SUPER_ADMIN'].includes(actorRole);
  let targetStatus: ScheduleStatus = params.payload.schedule_status || 'DRAFT';
  if (params.payload.education_type === 'COLLEGE' && targetStatus === 'PUBLISHED' && !canPublishDirect) {
    targetStatus = 'PENDING_APPROVAL';
  }

  const now = new Date().toISOString();
  const entry: TimetableEntry = {
    id: `${isSimulated ? 'demo' : 'prod'}-tt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    institution_id: institutionId,
    education_type: params.payload.education_type,
    programme_id: params.payload.programme_id,
    course_id: params.payload.course_id,
    batch_id: params.payload.batch_id,
    subject_id: params.payload.subject_id,
    assigned_teacher_id: params.payload.assigned_teacher_id,
    room_id: params.payload.room_id,
    weekday: params.payload.weekday,
    start_time: params.payload.start_time,
    end_time: params.payload.end_time,
    schedule_status: targetStatus,
    semester_id: params.payload.semester_id,
    template_id: template?.id,
    period_type: params.payload.period_type || 'THEORY',
    delivery_mode: params.payload.delivery_mode || 'OFFLINE',
    meeting_link:
      params.payload.delivery_mode !== 'OFFLINE'
        ? params.payload.meeting_link || `https://meet.swanexa.ai/${params.payload.batch_id}`
        : undefined,
    recurrence_rule: params.payload.recurrence_rule || 'WEEKLY',
    effective_date: params.payload.effective_date,
    module_title: params.payload.module_title,
    timezone: template?.timezone || 'Asia/Kolkata',
    submitted_by: params.actor.name,
    approved_by: targetStatus === 'PUBLISHED' ? params.actor.name : undefined,
    approved_at: targetStatus === 'PUBLISHED' ? now : undefined,
    is_simulated: isSimulated,
    created_at: now,
    updated_at: now,
  };

  bucket.timetable_entries.unshift(entry);
  bucket.timetable_changes.unshift({
    id: `${isSimulated ? 'demo' : 'prod'}-chg-${Date.now()}`,
    institution_id: institutionId,
    education_type: entry.education_type,
    entry_id: entry.id,
    action: 'CREATED',
    changed_by_id: params.actor.id,
    changed_by_name: params.actor.name,
    changed_by_role: params.actor.role,
    summary: `Scheduled ${entry.weekday} ${entry.start_time}–${entry.end_time} (${entry.period_type}) as ${entry.schedule_status}`,
    new_snapshot: entry,
    is_simulated: isSimulated,
    created_at: now,
  });

  if (entry.schedule_status === 'PUBLISHED') {
    bucket.schedule_notifications.unshift({
      id: `${isSimulated ? 'demo' : 'prod'}-snot-${Date.now()}`,
      institution_id: institutionId,
      education_type: entry.education_type,
      batch_id: entry.batch_id,
      title: 'New Timetable Period Published',
      message: `${entry.weekday} ${entry.start_time}–${entry.end_time} (${entry.period_type}) added by ${params.actor.name}.`,
      audience: 'ALL',
      created_at: now,
      is_simulated: isSimulated,
    });
  }

  writeFullStore(store);
  return { ok: true as const, entry };
}

export function updateTimetableEntryServer(params: {
  entryId: string;
  institutionId?: string;
  environment?: string;
  actor: { id: string; name: string; role: string };
  updates: Partial<TimetableEntry> & { moveReason?: string };
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const idx = bucket.timetable_entries.findIndex(
    (e) => e.id === params.entryId && e.institution_id === institutionId
  );

  if (idx === -1) {
    return { ok: false as const, status: 404, error: 'Timetable entry not found in this tenant workspace.' };
  }

  const prev = bucket.timetable_entries[idx];
  const merged: TimetableEntry = {
    ...prev,
    ...params.updates,
    id: prev.id,
    institution_id: prev.institution_id,
    updated_at: new Date().toISOString(),
  };

  // Enforce College governance in PRODUCTION if attempting to jump straight to PUBLISHED without Principal/Admin
  const canPublish =
    environment === 'DEMO' || ['PRINCIPAL', 'MD', 'ADMIN', 'SUPER_ADMIN'].includes(params.actor.role.toUpperCase());
  if (merged.education_type === 'COLLEGE' && merged.schedule_status === 'PUBLISHED' && prev.schedule_status !== 'PUBLISHED' && !canPublish) {
    merged.schedule_status = 'PENDING_APPROVAL';
  }

  const check = validateTimetableCandidate(bucket, merged);
  if (!check.valid) {
    return {
      ok: false as const,
      status: 409,
      error: check.conflicts.map((c) => c.message).join(' '),
      conflicts: check.conflicts,
    };
  }

  bucket.timetable_entries[idx] = merged;
  const wasMoved = prev.weekday !== merged.weekday || prev.start_time !== merged.start_time || prev.room_id !== merged.room_id;

  bucket.timetable_changes.unshift({
    id: `${bucket === store.demo ? 'demo' : 'prod'}-chg-${Date.now()}`,
    institution_id: institutionId,
    education_type: merged.education_type,
    entry_id: merged.id,
    action: wasMoved ? 'MOVED' : 'UPDATED',
    changed_by_id: params.actor.id,
    changed_by_name: params.actor.name,
    changed_by_role: params.actor.role,
    summary:
      params.updates.moveReason ||
      `${wasMoved ? 'Moved' : 'Updated'} slot ${prev.weekday} ${prev.start_time} -> ${merged.weekday} ${merged.start_time}`,
    previous_snapshot: prev,
    new_snapshot: merged,
    is_simulated: bucket === store.demo,
    created_at: merged.updated_at,
  });

  if (merged.schedule_status === 'PUBLISHED' && wasMoved) {
    bucket.schedule_notifications.unshift({
      id: `${bucket === store.demo ? 'demo' : 'prod'}-snot-${Date.now()}`,
      institution_id: institutionId,
      education_type: merged.education_type,
      batch_id: merged.batch_id,
      title: 'Timetable Slot Rescheduled',
      message: `Session moved from ${prev.weekday} ${prev.start_time} to ${merged.weekday} ${merged.start_time}–${merged.end_time}.`,
      audience: 'ALL',
      created_at: merged.updated_at,
      is_simulated: bucket === store.demo,
    });
  }

  writeFullStore(store);
  return { ok: true as const, entry: merged };
}

export function assignSubstituteServer(params: {
  entryId: string;
  institutionId?: string;
  environment?: string;
  substituteTeacherId: string;
  reason?: string;
  actor: { id: string; name: string; role: string };
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const idx = bucket.timetable_entries.findIndex(
    (e) => e.id === params.entryId && e.institution_id === institutionId
  );
  if (idx === -1) {
    return { ok: false as const, status: 404, error: 'Timetable entry not found.' };
  }

  const prev = bucket.timetable_entries[idx];
  const candidate: TimetableEntry = {
    ...prev,
    substitute_teacher_id: params.substituteTeacherId || undefined,
    updated_at: new Date().toISOString(),
  };

  if (params.substituteTeacherId) {
    const check = validateTimetableCandidate(bucket, candidate);
    if (!check.valid) {
      return {
        ok: false as const,
        status: 409,
        error: check.conflicts.map((c) => c.message).join(' '),
        conflicts: check.conflicts,
      };
    }
  }

  bucket.timetable_entries[idx] = candidate;
  const teacherName =
    bucket.faculty.find((f) => f.id === params.substituteTeacherId)?.name ||
    bucket.trainers.find((t) => t.id === params.substituteTeacherId)?.name ||
    'Cleared Substitution';

  bucket.timetable_changes.unshift({
    id: `${environment === 'DEMO' ? 'demo' : 'prod'}-chg-${Date.now()}`,
    institution_id: institutionId,
    education_type: prev.education_type,
    entry_id: prev.id,
    action: 'SUBSTITUTE_ASSIGNED',
    changed_by_id: params.actor.id,
    changed_by_name: params.actor.name,
    changed_by_role: params.actor.role,
    summary: params.substituteTeacherId
      ? `Assigned substitute: ${teacherName}${params.reason ? ` (${params.reason})` : ''}`
      : 'Removed substitute faculty assignment',
    previous_snapshot: { substitute_teacher_id: prev.substitute_teacher_id },
    new_snapshot: { substitute_teacher_id: candidate.substitute_teacher_id },
    is_simulated: environment === 'DEMO',
    created_at: candidate.updated_at,
  });

  if (params.substituteTeacherId) {
    bucket.schedule_notifications.unshift({
      id: `${environment === 'DEMO' ? 'demo' : 'prod'}-snot-${Date.now()}`,
      institution_id: institutionId,
      education_type: prev.education_type,
      batch_id: prev.batch_id,
      title: `Substitute Assigned for ${prev.weekday} ${prev.start_time}`,
      message: `${teacherName} will cover this session${params.reason ? ` (${params.reason})` : ''}.`,
      audience: 'ALL',
      created_at: candidate.updated_at,
      is_simulated: environment === 'DEMO',
    });
  }

  writeFullStore(store);
  return { ok: true as const, entry: candidate };
}

export function transitionWorkflowServer(params: {
  institutionId?: string;
  environment?: string;
  educationType: EducationType;
  action: 'SUBMIT' | 'APPROVE_PUBLISH' | 'RETURN_DRAFT';
  entryIds?: string[];
  remarks?: string;
  actor: { id: string; name: string; role: string };
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const role = params.actor.role.toUpperCase();

  if (params.action === 'APPROVE_PUBLISH' || params.action === 'RETURN_DRAFT') {
    const canPublish =
      environment === 'DEMO' || ['PRINCIPAL', 'MD', 'ADMIN', 'SUPER_ADMIN'].includes(role);
    if (!canPublish) {
      return {
        ok: false as const,
        status: 403,
        error: 'Only Principal, MD, Admin, or Super Admin can approve and publish official timetables.',
      };
    }
  }

  const now = new Date().toISOString();
  let affected = 0;

  bucket.timetable_entries = bucket.timetable_entries.map((entry) => {
    if (entry.institution_id !== institutionId || entry.education_type !== params.educationType) {
      return entry;
    }
    if (params.entryIds && params.entryIds.length > 0 && !params.entryIds.includes(entry.id)) {
      return entry;
    }

    if (params.action === 'SUBMIT' && entry.schedule_status === 'DRAFT') {
      affected++;
      return { ...entry, schedule_status: 'PENDING_APPROVAL', submitted_by: params.actor.name, updated_at: now };
    }
    if (params.action === 'APPROVE_PUBLISH' && (entry.schedule_status === 'PENDING_APPROVAL' || entry.schedule_status === 'DRAFT')) {
      affected++;
      return {
        ...entry,
        schedule_status: 'PUBLISHED',
        approved_by: params.actor.name,
        approved_at: now,
        updated_at: now,
      };
    }
    if (params.action === 'RETURN_DRAFT' && entry.schedule_status === 'PENDING_APPROVAL') {
      affected++;
      return { ...entry, schedule_status: 'DRAFT', updated_at: now };
    }
    return entry;
  });

  if (affected > 0) {
    bucket.timetable_changes.unshift({
      id: `${environment === 'DEMO' ? 'demo' : 'prod'}-chg-${Date.now()}`,
      institution_id: institutionId,
      education_type: params.educationType,
      entry_id: params.entryIds?.[0] || 'BATCH_WORKFLOW',
      action:
        params.action === 'APPROVE_PUBLISH'
          ? 'APPROVED_PUBLISHED'
          : params.action === 'SUBMIT'
          ? 'SUBMITTED_FOR_APPROVAL'
          : 'REJECTED_TO_DRAFT',
      changed_by_id: params.actor.id,
      changed_by_name: params.actor.name,
      changed_by_role: params.actor.role,
      summary: `${params.action.replace('_', ' ')} applied across ${affected} ${params.educationType} period(s)${params.remarks ? ` — ${params.remarks}` : ''}`,
      is_simulated: environment === 'DEMO',
      created_at: now,
    });

    if (params.action === 'APPROVE_PUBLISH') {
      bucket.schedule_notifications.unshift({
        id: `${environment === 'DEMO' ? 'demo' : 'prod'}-snot-${Date.now()}`,
        institution_id: institutionId,
        education_type: params.educationType,
        batch_id: 'ALL',
        title: `${params.educationType === 'COLLEGE' ? 'College ERP' : 'Academy LMS'} Timetable Officially Published`,
        message: `${affected} scheduled session(s) verified and published by ${params.actor.name}.`,
        audience: 'ALL',
        created_at: now,
        is_simulated: environment === 'DEMO',
      });
    }
    writeFullStore(store);
  }

  return { ok: true as const, affected };
}

export function deleteTimetableEntryServer(params: {
  entryId: string;
  institutionId?: string;
  environment?: string;
  actor: { id: string; name: string; role: string };
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const idx = bucket.timetable_entries.findIndex(
    (e) => e.id === params.entryId && e.institution_id === institutionId
  );
  if (idx === -1) {
    return { ok: false as const, status: 404, error: 'Entry not found.' };
  }
  const removed = bucket.timetable_entries[idx];
  bucket.timetable_entries.splice(idx, 1);

  bucket.timetable_changes.unshift({
    id: `${environment === 'DEMO' ? 'demo' : 'prod'}-chg-${Date.now()}`,
    institution_id: institutionId,
    education_type: removed.education_type,
    entry_id: removed.id,
    action: 'DELETED',
    changed_by_id: params.actor.id,
    changed_by_name: params.actor.name,
    changed_by_role: params.actor.role,
    summary: `Removed ${removed.weekday} ${removed.start_time}–${removed.end_time} (${removed.period_type})`,
    previous_snapshot: removed,
    is_simulated: environment === 'DEMO',
    created_at: new Date().toISOString(),
  });
  writeFullStore(store);
  return { ok: true as const };
}

export function updateTemplateConfigServer(params: {
  templateId: string;
  institutionId?: string;
  environment?: string;
  updates: Partial<TimetableTemplate>;
}) {
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const idx = bucket.timetable_templates.findIndex(
    (t) => t.id === params.templateId && t.institution_id === institutionId
  );
  if (idx === -1) {
    return { ok: false as const, status: 404, error: 'Timetable template not found.' };
  }

  const next: TimetableTemplate = {
    ...bucket.timetable_templates[idx],
    ...params.updates,
    id: bucket.timetable_templates[idx].id,
    institution_id: institutionId,
    updated_at: new Date().toISOString(),
  };
  bucket.timetable_templates[idx] = next;
  writeFullStore(store);
  return { ok: true as const, template: next };
}

const ALLOWED_CREATE_TABLES = new Set([
  'academic_programmes',
  'courses',
  'semesters',
  'subjects',
  'batches',
  'faculty',
  'trainers',
  'classrooms',
  'faculty_availability',
  'room_availability',
  'class_sessions',
  'attendance',
]);

export function createRelationalEntityServer(params: {
  table: string;
  institutionId?: string;
  environment?: string;
  record: Record<string, any>;
}) {
  if (!ALLOWED_CREATE_TABLES.has(params.table)) {
    return { ok: false as const, status: 400, error: `Unsupported table "${params.table}".` };
  }
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  if (environment === 'PRODUCTION') {
    ensureProductionTenantSeeded(store, institutionId);
  }
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const isSimulated = environment === 'DEMO';

  const newRecord = {
    ...params.record,
    id: `${isSimulated ? 'demo' : 'prod'}-${params.table.slice(0, 4)}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    institution_id: institutionId,
    is_simulated: isSimulated,
  };

  (bucket as any)[params.table].unshift(newRecord);
  writeFullStore(store);
  return { ok: true as const, record: newRecord };
}

export function deleteRelationalEntityServer(params: {
  table: string;
  id: string;
  institutionId?: string;
  environment?: string;
}) {
  if (!ALLOWED_CREATE_TABLES.has(params.table)) {
    return { ok: false as const, status: 400, error: `Unsupported table "${params.table}".` };
  }
  const { environment, institutionId } = resolveScope(params.institutionId, params.environment);
  const store = readFullStore();
  const bucket = environment === 'DEMO' ? store.demo : store.production;
  const list = (bucket as any)[params.table] as Array<{ id: string; institution_id: string }>;
  const idx = list.findIndex((item) => item.id === params.id && item.institution_id === institutionId);
  if (idx === -1) {
    return { ok: false as const, status: 404, error: 'Record not found in this tenant workspace.' };
  }
  list.splice(idx, 1);
  writeFullStore(store);
  return { ok: true as const };
}

