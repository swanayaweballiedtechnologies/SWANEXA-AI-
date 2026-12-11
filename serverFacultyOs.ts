/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ActiveQrToken,
  AttendanceCorrectionRecord,
  AttendanceMarkStatus,
  ClassroomAttendanceSession,
  DayOfWeekCode,
  DepartmentTimelineEvent,
  EmploymentStatus,
  FacultyAttendanceLog,
  FacultyMember,
  FacultyOsClassroom,
  FacultyOsDepartment,
  FacultyOsEnvironment,
  FacultyOsNotification,
  FacultyOsStudentRosterItem,
  FacultyOsSubject,
  FacultyOsWorkspacePayload,
  FacultyWorkloadSummary,
  LeaveBalance,
  LeaveCategory,
  LeaveRequestRecord,
  NonTeachingStaffMember,
  StaffAttendanceLog,
  StudentAttendanceEntry,
  StudentAttendanceSummary,
  TimetablePeriod,
} from './src/types/facultyOs.ts';

const DATA_DIR = path.resolve(process.cwd(), '.swanexa-data');
const STORE_PATH = path.join(DATA_DIR, 'faculty_os_store.json');

const EPHEMERAL_QR_SECRET = crypto.randomBytes(32).toString('hex');
function getQrSecret(): string {
  return process.env.FACULTYOS_QR_SECRET || process.env.AUTH_TOKEN_SECRET || EPHEMERAL_QR_SECRET;
}

interface ScopedFacultyOsData {
  institutionId: string;
  environment: FacultyOsEnvironment;
  academicYear: string;
  departments: FacultyOsDepartment[];
  faculty: FacultyMember[];
  staff: NonTeachingStaffMember[];
  classrooms: FacultyOsClassroom[];
  subjects: FacultyOsSubject[];
  timetablePeriods: TimetablePeriod[];
  students: FacultyOsStudentRosterItem[];
  sessions: ClassroomAttendanceSession[];
  attendanceRecords: StudentAttendanceEntry[];
  corrections: AttendanceCorrectionRecord[];
  facultyAttendance: FacultyAttendanceLog[];
  staffAttendance: StaffAttendanceLog[];
  leaveBalances: LeaveBalance[];
  leaveRequests: LeaveRequestRecord[];
  notifications: FacultyOsNotification[];
  timeline: DepartmentTimelineEvent[];
  usedTokenBindings: Record<string, string>; // nonce -> first studentId (anti-replay)
}

interface FacultyOsStoreFile {
  scopes: Record<string, ScopedFacultyOsData>;
}

function makeScopeKey(institutionId: string, environment: FacultyOsEnvironment): string {
  return `${institutionId}::${environment}`;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIsoDate(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

function daysAheadIsoDate(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function signQrPayload(payload: {
  tid: string;
  sid: string;
  nonce: string;
  exp: number;
  sub: string;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getQrSecret()).update(encoded).digest('base64url');
  return `SWXQR1.${encoded}.${sig}`;
}

function verifyQrTokenString(tokenString: string): {
  tid: string;
  sid: string;
  nonce: string;
  exp: number;
  sub: string;
} {
  const clean = tokenString.trim();
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'SWXQR1') {
    throw new Error('Invalid FacultyOS QR token format.');
  }
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getQrSecret()).update(encoded).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) {
    throw new Error('QR signature verification failed. Please scan the live classroom display.');
  }
  const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  if (!parsed || !parsed.sid || !parsed.tid || !parsed.nonce || !parsed.exp) {
    throw new Error('Malformed QR payload.');
  }
  if (Date.now() > Number(parsed.exp)) {
    throw new Error('QR code has expired. Please scan the refreshed QR code on screen.');
  }
  return parsed;
}

function buildActiveQrToken(session: ClassroomAttendanceSession, windowSeconds = 25): ActiveQrToken {
  const nonce = crypto.randomBytes(6).toString('hex').toUpperCase();
  const safeWindow = Math.max(10, Math.min(180, windowSeconds || 25));
  const issuedMs = Date.now();
  const expMs = issuedMs + safeWindow * 1000;
  const tokenString = signQrPayload({
    tid: session.institutionId,
    sid: session.id,
    nonce,
    exp: expMs,
    sub: session.subjectCode,
  });
  return {
    id: `qrt-${nonce}`,
    sessionId: session.id,
    nonce,
    tokenString,
    issuedAt: new Date(issuedMs).toISOString(),
    expiresAt: new Date(expMs).toISOString(),
    windowSeconds: safeWindow,
  };
}

function seedScopedWorkspace(institutionId: string, environment: FacultyOsEnvironment): ScopedFacultyOsData {
  const now = new Date().toISOString();
  const isAcademy = institutionId === 'ten-early-academy' || institutionId === 'ten-swanaya-academy';
  const today = todayIsoDate();
  const yest = daysAgoIsoDate(1);
  const twoDaysAgo = daysAgoIsoDate(2);

  if (environment === 'PRODUCTION' && institutionId !== 'ten-swanaya-academy') {
    // Clean production workspace with institutional root structure ready for onboarding
    const prodDeptId = `dept-${institutionId}-gen`;
    return {
      institutionId,
      environment,
      academicYear: '2026-2027',
      departments: [
        {
          id: prodDeptId,
          institutionId,
          campusName: 'Main Campus',
          code: 'ACAD',
          name: 'General Academic Department',
          programmes: ['Core Degree Programme'],
          classroomsCount: 4,
          announcements: ['Academic year 2026-2027 FacultyOS workspace initialized.'],
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
      ],
      faculty: [],
      staff: [],
      classrooms: [
        {
          id: `cls-${institutionId}-101`,
          institutionId,
          campusName: 'Main Campus',
          roomCode: 'LH-101',
          roomName: 'Lecture Hall 101',
          departmentId: prodDeptId,
          capacity: 60,
          roomType: 'LECTURE_HALL',
        },
      ],
      subjects: [],
      timetablePeriods: [],
      students: [],
      sessions: [],
      attendanceRecords: [],
      corrections: [],
      facultyAttendance: [],
      staffAttendance: [],
      leaveBalances: [],
      leaveRequests: [],
      notifications: [],
      timeline: [
        {
          id: `tl-${Date.now()}`,
          institutionId,
          departmentId: prodDeptId,
          actorName: 'SWANEXA System',
          actorRole: 'SYSTEM',
          eventType: 'WORKSPACE_INITIALIZED',
          summary: 'Production FacultyOS institutional workspace initialized with strict tenant isolation.',
          timestamp: now,
        },
      ],
      usedTokenBindings: {},
    };
  }

  const deptCsId = `dept-${institutionId}-cs`;
  const deptMediaId = `dept-${institutionId}-media`;
  const deptMgmtId = `dept-${institutionId}-mgmt`;

  const departments: FacultyOsDepartment[] = isAcademy
    ? [
        {
          id: deptMediaId,
          institutionId,
          campusName: 'Creative Studio Campus',
          code: 'VFX-ANIM',
          name: 'Visual Effects & Broadcast Media',
          hodFacultyId: `fac-${institutionId}-1`,
          hodName: 'Prof. Arjun Menon',
          programmes: ['PG Diploma in Broadcast Media', 'B.Voc Visual Effects'],
          classroomsCount: 6,
          announcements: ['Studio Lab B calibration complete for Sem 2 practicals.', 'Industry Jury schedules published for next Friday.'],
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: deptCsId,
          institutionId,
          campusName: 'Creative Studio Campus',
          code: 'AI-TECH',
          name: 'AI Film Tech & Interactive Systems',
          hodFacultyId: `fac-${institutionId}-2`,
          hodName: 'Dr. Meera Krishnan',
          programmes: ['Diploma in AI Production', 'Certificate in Generative Media'],
          classroomsCount: 4,
          announcements: ['GPU Workstation batch timetables updated cleanly.'],
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
      ]
    : [
        {
          id: deptCsId,
          institutionId,
          campusName: 'Main Academic Block',
          code: 'CSE',
          name: 'Computer Science & AI Engineering',
          hodFacultyId: `fac-${institutionId}-1`,
          hodName: 'Prof. Arjun Menon',
          programmes: ['B.Tech CSE', 'M.Tech AI & Data Science'],
          classroomsCount: 8,
          announcements: ['Mid-semester QR attendance compliance audit scheduled.', 'AI Research Colloquium registrations open for Sem 4 & 6.'],
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: deptMediaId,
          institutionId,
          campusName: 'Media & Design Wing',
          code: 'DMS',
          name: 'Digital Media & Communication',
          hodFacultyId: `fac-${institutionId}-2`,
          hodName: 'Dr. Meera Krishnan',
          programmes: ['B.Sc Visual Communication', 'MA Digital Journalism'],
          classroomsCount: 5,
          announcements: ['Broadcast Studio acoustic upgrades completed.'],
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: deptMgmtId,
          institutionId,
          campusName: 'Executive Annex',
          code: 'MBA',
          name: 'Institutional Management & Commerce',
          hodFacultyId: `fac-${institutionId}-3`,
          hodName: 'Dr. Vikram Sethi',
          programmes: ['MBA EdTech & Ops', 'BBA Analytics'],
          classroomsCount: 6,
          announcements: ['Case-study symposium timetable synced with FacultyOS.'],
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
      ];

  const primaryDept = departments[0].id;
  const secondDept = departments[1]?.id || primaryDept;
  const thirdDept = departments[2]?.id || primaryDept;

  const faculty: FacultyMember[] = [
    {
      id: `fac-${institutionId}-1`,
      institutionId,
      employeeId: 'FAC-2026-001',
      userId: 'usr-hod',
      name: 'Prof. Arjun Menon',
      email: 'arjun.menon@swanexa.edu',
      phone: '+91 98470 11201',
      designation: 'Professor & HOD',
      qualification: 'Ph.D. Computer Systems',
      specialisation: isAcademy ? 'Virtual Production & Real-Time Rendering' : 'Distributed AI & Cloud Architecture',
      experienceYears: 14,
      primaryDepartmentId: primaryDept,
      secondaryDepartmentIds: [secondDept],
      campusName: departments[0].campusName,
      subjectsAssigned: ['CS401 - Distributed AI Systems', 'CS409 - Institutional Cloud Lab'],
      weeklyTargetHours: 14,
      employmentStatus: 'ACTIVE',
      joiningDate: '2018-07-12',
      qrBadgeCode: `SWNX-FAC-${institutionId.slice(-4).toUpperCase()}-001`,
      documents: [
        { id: 'doc-f1', title: 'Ph.D. Degree Certificate', category: 'QUALIFICATION', fileName: 'arjun_phd_cert.pdf', uploadedAt: '2025-08-10' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `fac-${institutionId}-2`,
      institutionId,
      employeeId: 'FAC-2026-002',
      userId: 'usr-inst',
      name: 'Dr. Meera Krishnan',
      email: 'meera.krishnan@swanexa.edu',
      phone: '+91 98470 22408',
      designation: 'Associate Professor',
      qualification: 'Ph.D. Media Computing',
      specialisation: isAcademy ? 'Broadcast Cinematography & VFX' : 'Data Engineering & Visual Analytics',
      experienceYears: 9.5,
      primaryDepartmentId: secondDept,
      secondaryDepartmentIds: [primaryDept],
      campusName: departments[1]?.campusName || 'Main Academic Block',
      subjectsAssigned: ['DM302 - Broadcast Pipeline', 'CS405 - Applied Machine Learning'],
      weeklyTargetHours: 16,
      employmentStatus: 'ACTIVE',
      joiningDate: '2020-01-15',
      qrBadgeCode: `SWNX-FAC-${institutionId.slice(-4).toUpperCase()}-002`,
      documents: [
        { id: 'doc-f2', title: 'Appointment Order', category: 'APPOINTMENT', fileName: 'meera_appointment.pdf', uploadedAt: '2025-08-14' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `fac-${institutionId}-3`,
      institutionId,
      employeeId: 'FAC-2026-003',
      userId: 'demo-instructor',
      name: 'Dr. Vikram Sethi',
      email: 'vikram.sethi@swanexa.edu',
      phone: '+91 98470 33915',
      designation: 'Assistant Professor',
      qualification: 'M.Tech, Ph.D. Operations',
      specialisation: 'Quantitative Governance & EdTech Analytics',
      experienceYears: 7,
      primaryDepartmentId: thirdDept,
      secondaryDepartmentIds: [],
      campusName: departments[departments.length - 1].campusName,
      subjectsAssigned: ['MG204 - Operations Research', 'CS308 - Database Internals'],
      weeklyTargetHours: 16,
      employmentStatus: 'ACTIVE',
      joiningDate: '2022-06-01',
      qrBadgeCode: `SWNX-FAC-${institutionId.slice(-4).toUpperCase()}-003`,
      documents: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `fac-${institutionId}-4`,
      institutionId,
      employeeId: 'FAC-2026-004',
      userId: 'demo-trainer',
      name: 'Ananya Deshmukh',
      email: 'ananya.deshmukh@swanexa.edu',
      phone: '+91 98470 44812',
      designation: 'Senior Lecturer & Studio Mentor',
      qualification: 'M.Sc. Computer Vision',
      specialisation: 'Interactive Web & UX Engineering',
      experienceYears: 5.5,
      primaryDepartmentId: primaryDept,
      secondaryDepartmentIds: [],
      campusName: departments[0].campusName,
      subjectsAssigned: ['CS403 - Full-Stack Systems Lab'],
      weeklyTargetHours: 16,
      employmentStatus: 'ACTIVE',
      joiningDate: '2023-08-20',
      qrBadgeCode: `SWNX-FAC-${institutionId.slice(-4).toUpperCase()}-004`,
      documents: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const staff: NonTeachingStaffMember[] = [
    {
      id: `stf-${institutionId}-1`,
      institutionId,
      employeeId: 'STF-2026-101',
      userId: 'usr-office',
      name: 'Ramesh Nair',
      email: 'ramesh.nair@swanexa.edu',
      phone: '+91 98950 77102',
      designation: 'Senior Academic Office Superintendent',
      departmentId: primaryDept,
      campusName: departments[0].campusName,
      shiftName: 'Morning Admin Shift',
      shiftStart: '08:30',
      shiftEnd: '17:00',
      employmentStatus: 'ACTIVE',
      joiningDate: '2019-03-04',
      qrBadgeCode: `SWNX-STF-${institutionId.slice(-4).toUpperCase()}-101`,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `stf-${institutionId}-2`,
      institutionId,
      employeeId: 'STF-2026-102',
      name: 'Divya Thomas',
      email: 'divya.thomas@swanexa.edu',
      phone: '+91 98950 77188',
      designation: 'Laboratory & Equipment Technician',
      departmentId: secondDept,
      campusName: departments[1]?.campusName || departments[0].campusName,
      shiftName: 'Lab Ops Shift',
      shiftStart: '09:00',
      shiftEnd: '17:30',
      employmentStatus: 'ACTIVE',
      joiningDate: '2021-11-18',
      qrBadgeCode: `SWNX-STF-${institutionId.slice(-4).toUpperCase()}-102`,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const classrooms: FacultyOsClassroom[] = [
    {
      id: `cls-${institutionId}-1`,
      institutionId,
      campusName: departments[0].campusName,
      roomCode: 'A-201',
      roomName: 'Turing Lecture Theatre A-201',
      departmentId: primaryDept,
      capacity: 65,
      roomType: 'LECTURE_HALL',
    },
    {
      id: `cls-${institutionId}-2`,
      institutionId,
      campusName: departments[0].campusName,
      roomCode: 'LAB-04',
      roomName: 'AI & Systems Lab 04',
      departmentId: primaryDept,
      capacity: 40,
      roomType: 'LAB',
    },
    {
      id: `cls-${institutionId}-3`,
      institutionId,
      campusName: departments[1]?.campusName || departments[0].campusName,
      roomCode: 'ST-102',
      roomName: 'Broadcast & Media Studio 102',
      departmentId: secondDept,
      capacity: 35,
      roomType: 'STUDIO',
    },
  ];

  const subjects: FacultyOsSubject[] = [
    {
      id: `sub-${institutionId}-1`,
      institutionId,
      departmentId: primaryDept,
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      facultyId: faculty[0].id,
      weeklyHours: 4,
    },
    {
      id: `sub-${institutionId}-2`,
      institutionId,
      departmentId: primaryDept,
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      subjectCode: 'CS403',
      subjectName: 'Full-Stack Systems Lab',
      facultyId: faculty[3].id,
      weeklyHours: 4,
    },
    {
      id: `sub-${institutionId}-3`,
      institutionId,
      departmentId: secondDept,
      programme: departments[1]?.programmes[0] || departments[0].programmes[0],
      semester: 'Sem 4',
      subjectCode: 'DM302',
      subjectName: 'Broadcast Pipeline & Editing',
      facultyId: faculty[1].id,
      weeklyHours: 4,
    },
    {
      id: `sub-${institutionId}-4`,
      institutionId,
      departmentId: thirdDept,
      programme: departments[departments.length - 1].programmes[0],
      semester: 'Sem 2',
      subjectCode: 'MG204',
      subjectName: 'Operations & Analytics',
      facultyId: faculty[2].id,
      weeklyHours: 3,
    },
  ];

  const timetablePeriods: TimetablePeriod[] = [
    {
      id: `tt-${institutionId}-1`,
      institutionId,
      departmentId: primaryDept,
      academicYear: '2026-2027',
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      dayOfWeek: 'MON',
      periodNumber: 1,
      startTime: '09:00',
      endTime: '10:00',
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      facultyId: faculty[0].id,
      classroomId: classrooms[0].id,
      periodStatus: 'SCHEDULED',
      updatedAt: now,
    },
    {
      id: `tt-${institutionId}-2`,
      institutionId,
      departmentId: primaryDept,
      academicYear: '2026-2027',
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      dayOfWeek: 'MON',
      periodNumber: 2,
      startTime: '10:05',
      endTime: '11:05',
      subjectCode: 'CS403',
      subjectName: 'Full-Stack Systems Lab',
      facultyId: faculty[3].id,
      classroomId: classrooms[1].id,
      periodStatus: 'SCHEDULED',
      updatedAt: now,
    },
    {
      id: `tt-${institutionId}-3`,
      institutionId,
      departmentId: secondDept,
      academicYear: '2026-2027',
      programme: departments[1]?.programmes[0] || departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      dayOfWeek: 'TUE',
      periodNumber: 1,
      startTime: '09:00',
      endTime: '10:00',
      subjectCode: 'DM302',
      subjectName: 'Broadcast Pipeline & Editing',
      facultyId: faculty[1].id,
      classroomId: classrooms[2].id,
      periodStatus: 'SCHEDULED',
      updatedAt: now,
    },
    {
      id: `tt-${institutionId}-4`,
      institutionId,
      departmentId: primaryDept,
      academicYear: '2026-2027',
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      dayOfWeek: 'WED',
      periodNumber: 3,
      startTime: '11:15',
      endTime: '12:15',
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      facultyId: faculty[0].id,
      classroomId: classrooms[0].id,
      periodStatus: 'SCHEDULED',
      updatedAt: now,
    },
    {
      id: `tt-${institutionId}-5`,
      institutionId,
      departmentId: thirdDept,
      academicYear: '2026-2027',
      programme: departments[departments.length - 1].programmes[0],
      semester: 'Sem 2',
      sectionName: 'A',
      dayOfWeek: 'THU',
      periodNumber: 2,
      startTime: '10:05',
      endTime: '11:05',
      subjectCode: 'MG204',
      subjectName: 'Operations & Analytics',
      facultyId: faculty[2].id,
      classroomId: classrooms[0].id,
      periodStatus: 'SCHEDULED',
      updatedAt: now,
    },
  ];

  const students: FacultyOsStudentRosterItem[] = [
    {
      id: 'stu-101',
      registerNumber: 'REG26CS101',
      name: 'Aarav Sharma',
      departmentId: primaryDept,
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      qrIdCode: `SWNX-STU-${institutionId.slice(-4).toUpperCase()}-101`,
      email: 'aarav.sharma@student.swanexa.edu',
    },
    {
      id: 'stu-102',
      registerNumber: 'REG26CS102',
      name: 'Neha Varghese',
      departmentId: primaryDept,
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      qrIdCode: `SWNX-STU-${institutionId.slice(-4).toUpperCase()}-102`,
      email: 'neha.varghese@student.swanexa.edu',
    },
    {
      id: 'stu-103',
      registerNumber: 'REG26CS103',
      name: 'Karthik Rao',
      departmentId: primaryDept,
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      qrIdCode: `SWNX-STU-${institutionId.slice(-4).toUpperCase()}-103`,
      email: 'karthik.rao@student.swanexa.edu',
    },
    {
      id: 'stu-104',
      registerNumber: 'REG26CS104',
      name: 'Zoya Khan',
      departmentId: primaryDept,
      programme: departments[0].programmes[0],
      semester: 'Sem 4',
      sectionName: 'A',
      qrIdCode: `SWNX-STU-${institutionId.slice(-4).toUpperCase()}-104`,
      email: 'zoya.khan@student.swanexa.edu',
    },
  ];

  const closedSessionId = `ses-${institutionId}-prev`;
  const openSessionId = `ses-${institutionId}-live`;

  const closedSession: ClassroomAttendanceSession = {
    id: closedSessionId,
    institutionId,
    departmentId: primaryDept,
    facultyId: faculty[0].id,
    facultyName: faculty[0].name,
    timetablePeriodId: timetablePeriods[0].id,
    programme: departments[0].programmes[0],
    semester: 'Sem 4',
    sectionName: 'A',
    subjectCode: 'CS401',
    subjectName: 'Distributed AI Systems',
    sessionDate: yest,
    periodLabel: 'Period 1 (09:00 - 10:00)',
    locationNote: 'Turing Lecture Theatre A-201',
    qrWindowSeconds: 25,
    status: 'CLOSED',
    openedAt: `${yest}T09:00:00.000Z`,
    closedAt: `${yest}T09:58:00.000Z`,
  };

  const liveSession: ClassroomAttendanceSession = {
    id: openSessionId,
    institutionId,
    departmentId: primaryDept,
    facultyId: faculty[0].id,
    facultyName: faculty[0].name,
    timetablePeriodId: timetablePeriods[3].id,
    programme: departments[0].programmes[0],
    semester: 'Sem 4',
    sectionName: 'A',
    subjectCode: 'CS401',
    subjectName: 'Distributed AI Systems',
    sessionDate: today,
    periodLabel: 'Period 2 (10:05 - 11:05)',
    locationNote: 'Turing Lecture Theatre A-201 · Wing B',
    qrWindowSeconds: 30,
    status: 'OPEN',
    openedAt: now,
  };
  liveSession.activeQrToken = buildActiveQrToken(liveSession, 30);

  const attendanceRecords: StudentAttendanceEntry[] = [
    {
      id: `att-${institutionId}-1`,
      institutionId,
      sessionId: closedSessionId,
      studentId: 'stu-101',
      registerNumber: 'REG26CS101',
      studentName: 'Aarav Sharma',
      departmentId: primaryDept,
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      semester: 'Sem 4',
      sessionDate: yest,
      status: 'PRESENT',
      verificationMethod: 'QR_SCAN',
      markedBy: 'QR Self Scan',
      markedAt: `${yest}T09:03:12.000Z`,
      correctionCount: 0,
    },
    {
      id: `att-${institutionId}-2`,
      institutionId,
      sessionId: closedSessionId,
      studentId: 'stu-102',
      registerNumber: 'REG26CS102',
      studentName: 'Neha Varghese',
      departmentId: primaryDept,
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      semester: 'Sem 4',
      sessionDate: yest,
      status: 'PRESENT',
      verificationMethod: 'QR_SCAN',
      markedBy: 'QR Self Scan',
      markedAt: `${yest}T09:04:01.000Z`,
      correctionCount: 0,
    },
    {
      id: `att-${institutionId}-3`,
      institutionId,
      sessionId: closedSessionId,
      studentId: 'stu-103',
      registerNumber: 'REG26CS103',
      studentName: 'Karthik Rao',
      departmentId: primaryDept,
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      semester: 'Sem 4',
      sessionDate: yest,
      status: 'ABSENT',
      verificationMethod: 'MANUAL',
      markedBy: faculty[0].name,
      markedAt: `${yest}T09:57:00.000Z`,
      correctionCount: 0,
    },
    {
      id: `att-${institutionId}-4`,
      institutionId,
      sessionId: closedSessionId,
      studentId: 'stu-104',
      registerNumber: 'REG26CS104',
      studentName: 'Zoya Khan',
      departmentId: primaryDept,
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      semester: 'Sem 4',
      sessionDate: yest,
      status: 'LATE',
      verificationMethod: 'MANUAL',
      markedBy: faculty[0].name,
      markedAt: `${yest}T09:18:44.000Z`,
      correctionCount: 1,
      latestOriginalStatus: 'ABSENT',
    },
    // Seed live session scan for student 102 so student 101 can demonstrate fresh live QR scan!
    {
      id: `att-${institutionId}-5`,
      institutionId,
      sessionId: openSessionId,
      studentId: 'stu-102',
      registerNumber: 'REG26CS102',
      studentName: 'Neha Varghese',
      departmentId: primaryDept,
      subjectCode: 'CS401',
      subjectName: 'Distributed AI Systems',
      semester: 'Sem 4',
      sessionDate: today,
      status: 'PRESENT',
      verificationMethod: 'QR_SCAN',
      markedBy: 'QR Self Scan',
      markedAt: now,
      correctionCount: 0,
    },
  ];

  const corrections: AttendanceCorrectionRecord[] = [
    {
      id: `cor-${institutionId}-1`,
      institutionId,
      attendanceRecordId: `att-${institutionId}-4`,
      sessionId: closedSessionId,
      studentId: 'stu-104',
      studentName: 'Zoya Khan',
      registerNumber: 'REG26CS104',
      subjectName: 'Distributed AI Systems',
      originalStatus: 'ABSENT',
      correctedStatus: 'LATE',
      reason: 'Student bus delayed due to traffic diversion; arrived 15 min after roll close.',
      requestedBy: faculty[0].name,
      requestedByRole: 'HOD',
      correctionStatus: 'APPROVED',
      reviewedBy: 'Dr. Kavitha Nair (Principal)',
      reviewedAt: `${yest}T11:20:00.000Z`,
      createdAt: `${yest}T10:30:00.000Z`,
    },
    {
      id: `cor-${institutionId}-2`,
      institutionId,
      attendanceRecordId: `att-${institutionId}-3`,
      sessionId: closedSessionId,
      studentId: 'stu-103',
      studentName: 'Karthik Rao',
      registerNumber: 'REG26CS103',
      subjectName: 'Distributed AI Systems',
      originalStatus: 'ABSENT',
      correctedStatus: 'ON_DUTY',
      reason: 'Represented college at Inter-University AI Hackathon (Dept OD Slip #412).',
      requestedBy: 'Karthik Rao',
      requestedByRole: 'STUDENT',
      correctionStatus: 'PENDING',
      createdAt: `${yest}T15:10:00.000Z`,
    },
  ];

  const facultyAttendance: FacultyAttendanceLog[] = [
    {
      id: `fatt-${institutionId}-1`,
      institutionId,
      facultyId: faculty[0].id,
      employeeId: faculty[0].employeeId,
      facultyName: faculty[0].name,
      departmentId: faculty[0].primaryDepartmentId,
      attendanceDate: yest,
      checkInAt: `${yest}T08:52:00.000Z`,
      checkOutAt: `${yest}T17:18:00.000Z`,
      lateArrival: false,
      earlyDeparture: false,
      workingMinutes: 506,
      status: 'PRESENT',
      method: 'QR_ID_SCAN',
    },
    {
      id: `fatt-${institutionId}-2`,
      institutionId,
      facultyId: faculty[1].id,
      employeeId: faculty[1].employeeId,
      facultyName: faculty[1].name,
      departmentId: faculty[1].primaryDepartmentId,
      attendanceDate: yest,
      checkInAt: `${yest}T09:24:00.000Z`,
      checkOutAt: `${yest}T17:12:00.000Z`,
      lateArrival: true,
      earlyDeparture: false,
      workingMinutes: 468,
      status: 'LATE',
      method: 'QR_ID_SCAN',
    },
    {
      id: `fatt-${institutionId}-3`,
      institutionId,
      facultyId: faculty[0].id,
      employeeId: faculty[0].employeeId,
      facultyName: faculty[0].name,
      departmentId: faculty[0].primaryDepartmentId,
      attendanceDate: today,
      checkInAt: `${today}T08:55:00.000Z`,
      lateArrival: false,
      earlyDeparture: false,
      workingMinutes: 0,
      status: 'PRESENT',
      method: 'QR_ID_SCAN',
    },
  ];

  const staffAttendance: StaffAttendanceLog[] = [
    {
      id: `satt-${institutionId}-1`,
      institutionId,
      staffId: staff[0].id,
      employeeId: staff[0].employeeId,
      staffName: staff[0].name,
      departmentId: staff[0].departmentId,
      shiftName: staff[0].shiftName,
      attendanceDate: yest,
      checkInAt: `${yest}T08:27:00.000Z`,
      checkOutAt: `${yest}T17:04:00.000Z`,
      lateArrival: false,
      earlyDeparture: false,
      workingMinutes: 517,
      status: 'PRESENT',
      method: 'QR_ID_SCAN',
    },
    {
      id: `satt-${institutionId}-2`,
      institutionId,
      staffId: staff[1].id,
      employeeId: staff[1].employeeId,
      staffName: staff[1].name,
      departmentId: staff[1].departmentId,
      shiftName: staff[1].shiftName,
      attendanceDate: twoDaysAgo,
      checkInAt: `${twoDaysAgo}T09:20:00.000Z`,
      checkOutAt: `${twoDaysAgo}T17:35:00.000Z`,
      lateArrival: true,
      earlyDeparture: false,
      workingMinutes: 495,
      status: 'LATE',
      method: 'QR_ID_SCAN',
    },
  ];

  const leaveBalances: LeaveBalance[] = [
    ...faculty.map((f) => ({
      applicantId: f.id,
      applicantType: 'FACULTY' as const,
      academicYear: '2026-2027',
      casualRemaining: 10,
      earnedRemaining: 14,
      medicalRemaining: 8,
      onDutyRemaining: 10,
    })),
    ...staff.map((s) => ({
      applicantId: s.id,
      applicantType: 'STAFF' as const,
      academicYear: '2026-2027',
      casualRemaining: 12,
      earnedRemaining: 15,
      medicalRemaining: 10,
      onDutyRemaining: 6,
    })),
  ];

  const leaveRequests: LeaveRequestRecord[] = [
    {
      id: `lv-${institutionId}-1`,
      institutionId,
      applicantId: faculty[3].id,
      applicantType: 'FACULTY',
      applicantName: faculty[3].name,
      employeeId: faculty[3].employeeId,
      departmentId: faculty[3].primaryDepartmentId,
      leaveType: 'ON_DUTY',
      startDate: daysAheadIsoDate(3),
      endDate: daysAheadIsoDate(4),
      totalDays: 2,
      reason: 'Invited speaker at National EdTech & AI Engineering Summit (Syllabus coverage arranged).',
      attachmentName: 'summit_invitation_2026.pdf',
      workflowStatus: 'HOD_APPROVED',
      hodReviewedBy: faculty[0].name,
      hodReviewedAt: now,
      createdAt: yest,
      updatedAt: now,
    },
    {
      id: `lv-${institutionId}-2`,
      institutionId,
      applicantId: staff[1].id,
      applicantType: 'STAFF',
      applicantName: staff[1].name,
      employeeId: staff[1].employeeId,
      departmentId: staff[1].departmentId,
      leaveType: 'CASUAL',
      startDate: daysAheadIsoDate(6),
      endDate: daysAheadIsoDate(6),
      totalDays: 1,
      reason: 'Family personal obligation; handoff completed with Lab Coordinator.',
      workflowStatus: 'SUBMITTED',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const notifications: FacultyOsNotification[] = [
    {
      id: `fnot-${institutionId}-1`,
      institutionId,
      recipientRole: 'ALL',
      category: 'ATTENDANCE_SESSION',
      title: 'Live QR Attendance Session Open',
      message: `${faculty[0].name} opened QR attendance for CS401 · Distributed AI Systems (${liveSession.periodLabel}).`,
      read: false,
      createdAt: now,
    },
    {
      id: `fnot-${institutionId}-2`,
      institutionId,
      recipientRole: 'HOD',
      category: 'SHORTAGE_ALERT',
      title: 'Attendance Shortage Warning (<75%)',
      message: 'Karthik Rao (REG26CS103) dropped to 0% in CS401 due to 1 unverified absence.',
      read: false,
      createdAt: now,
    },
    {
      id: `fnot-${institutionId}-3`,
      institutionId,
      recipientRole: 'PRINCIPAL',
      category: 'LEAVE_UPDATE',
      title: 'Leave Request Awaiting Final Approval',
      message: `${faculty[3].name} (ON_DUTY · 2 days) approved by HOD and pending Principal sign-off.`,
      read: false,
      createdAt: now,
    },
  ];

  const timeline: DepartmentTimelineEvent[] = [
    {
      id: `tl-${institutionId}-1`,
      institutionId,
      departmentId: primaryDept,
      actorName: faculty[0].name,
      actorRole: 'HOD',
      eventType: 'QR_SESSION_OPENED',
      summary: 'Opened rotating QR attendance window (30s) for CS401 · Sem 4 Section A.',
      timestamp: now,
    },
    {
      id: `tl-${institutionId}-2`,
      institutionId,
      departmentId: primaryDept,
      actorName: faculty[0].name,
      actorRole: 'HOD',
      eventType: 'LEAVE_HOD_APPROVED',
      summary: `Endorsed 2-day On-Duty leave request for ${faculty[3].name}.`,
      timestamp: `${yest}T16:40:00.000Z`,
    },
    {
      id: `tl-${institutionId}-3`,
      institutionId,
      departmentId: secondDept,
      actorName: faculty[1].name,
      actorRole: 'INSTRUCTOR',
      eventType: 'TIMETABLE_SYNCED',
      summary: 'Confirmed weekly studio lab timetable for DM302 in Broadcast Studio 102.',
      timestamp: `${twoDaysAgo}T11:15:00.000Z`,
    },
  ];

  return {
    institutionId,
    environment,
    academicYear: '2026-2027',
    departments,
    faculty,
    staff,
    classrooms,
    subjects,
    timetablePeriods,
    students,
    sessions: [liveSession, closedSession],
    attendanceRecords,
    corrections,
    facultyAttendance,
    staffAttendance,
    leaveBalances,
    leaveRequests,
    notifications,
    timeline,
    usedTokenBindings: {},
  };
}

function readStore(): FacultyOsStoreFile {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: FacultyOsStoreFile = { scopes: {} };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as FacultyOsStoreFile;
    if (!parsed || typeof parsed !== 'object' || !parsed.scopes) {
      return { scopes: {} };
    }
    return parsed;
  } catch {
    return { scopes: {} };
  }
}

function writeStore(store: FacultyOsStoreFile) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function getOrCreateScope(institutionId: string, environment: FacultyOsEnvironment): {
  store: FacultyOsStoreFile;
  scope: ScopedFacultyOsData;
  scopeKey: string;
} {
  const store = readStore();
  const scopeKey = makeScopeKey(institutionId, environment);
  if (!store.scopes[scopeKey]) {
    store.scopes[scopeKey] = seedScopedWorkspace(institutionId, environment);
    writeStore(store);
  }
  const scope = store.scopes[scopeKey];
  // Rotate expired active QR tokens silently if an open session's token aged out so display is always ready
  for (const session of scope.sessions) {
    if (session.status === 'OPEN') {
      const expMs = session.activeQrToken ? Date.parse(session.activeQrToken.expiresAt) : 0;
      if (!session.activeQrToken || Number.isNaN(expMs) || expMs < Date.now() - 1000) {
        session.activeQrToken = buildActiveQrToken(session, session.qrWindowSeconds);
      }
    }
  }
  return { store, scope, scopeKey };
}

function computeWorkloads(scope: ScopedFacultyOsData): FacultyWorkloadSummary[] {
  const deptMap = new Map(scope.departments.map((d) => [d.id, d]));
  return scope.faculty.map((f) => {
    const regularPeriods = scope.timetablePeriods.filter(
      (p) => p.facultyId === f.id && p.periodStatus !== 'CANCELLED'
    );
    const subPeriods = scope.timetablePeriods.filter(
      (p) => p.substituteFacultyId === f.id && p.periodStatus === 'SUBSTITUTED'
    );
    const subjectHours = scope.subjects
      .filter((s) => s.facultyId === f.id)
      .reduce((acc, s) => acc + s.weeklyHours, 0);
    const assignedHours = Math.max(regularPeriods.length, subjectHours);
    const targetHours = Math.max(1, f.weeklyTargetHours || 16);
    const totalHours = assignedHours + subPeriods.length;
    const utilizationPercent = Math.round((totalHours / targetHours) * 100);
    const loadBand: FacultyWorkloadSummary['loadBand'] =
      utilizationPercent > 110
        ? 'OVERLOADED'
        : utilizationPercent < 60
        ? 'UNDER_UTILIZED'
        : 'BALANCED';

    return {
      facultyId: f.id,
      employeeId: f.employeeId,
      facultyName: f.name,
      designation: f.designation,
      departmentId: f.primaryDepartmentId,
      departmentCode: deptMap.get(f.primaryDepartmentId)?.code || 'GEN',
      assignedHours,
      targetHours,
      substitutedHours: subPeriods.length,
      utilizationPercent,
      subjectsCount: f.subjectsAssigned.length,
      loadBand,
    };
  });
}

function computeStudentSummaries(scope: ScopedFacultyOsData): StudentAttendanceSummary[] {
  return scope.students.map((stu) => {
    const records = scope.attendanceRecords.filter((r) => r.studentId === stu.id);
    const totalSessions = records.length;
    const presentSessions = records.filter(
      (r) => r.status === 'PRESENT' || r.status === 'ON_DUTY'
    ).length;
    const lateSessions = records.filter((r) => r.status === 'LATE').length;
    const absentSessions = records.filter((r) => r.status === 'ABSENT').length;
    const attended = presentSessions + lateSessions;
    const attendancePercent = totalSessions > 0 ? Math.round((attended / totalSessions) * 100) : 100;

    const subjectGroups = new Map<string, { subjectCode: string; subjectName: string; total: number; attended: number }>();
    for (const r of records) {
      const existing = subjectGroups.get(r.subjectCode) || {
        subjectCode: r.subjectCode,
        subjectName: r.subjectName,
        total: 0,
        attended: 0,
      };
      existing.total += 1;
      if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ON_DUTY') {
        existing.attended += 1;
      }
      subjectGroups.set(r.subjectCode, existing);
    }

    const subjectBreakdown = Array.from(subjectGroups.values()).map((g) => ({
      ...g,
      percent: g.total > 0 ? Math.round((g.attended / g.total) * 100) : 100,
    }));

    return {
      studentId: stu.id,
      registerNumber: stu.registerNumber,
      studentName: stu.name,
      departmentId: stu.departmentId,
      semester: stu.semester,
      totalSessions,
      presentSessions,
      lateSessions,
      absentSessions,
      attendancePercent,
      shortageRisk: totalSessions > 0 && attendancePercent < 75,
      subjectBreakdown,
    };
  });
}

function pushTimeline(
  scope: ScopedFacultyOsData,
  departmentId: string,
  actorName: string,
  actorRole: string,
  eventType: string,
  summary: string
) {
  scope.timeline.unshift({
    id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    institutionId: scope.institutionId,
    departmentId,
    actorName,
    actorRole,
    eventType,
    summary,
    timestamp: new Date().toISOString(),
  });
  scope.timeline = scope.timeline.slice(0, 100);
}

function pushNotification(
  scope: ScopedFacultyOsData,
  recipientRole: string,
  category: FacultyOsNotification['category'],
  title: string,
  message: string,
  recipientId?: string
) {
  scope.notifications.unshift({
    id: `fnot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    institutionId: scope.institutionId,
    recipientRole,
    recipientId,
    category,
    title,
    message,
    read: false,
    createdAt: new Date().toISOString(),
  });
  scope.notifications = scope.notifications.slice(0, 120);
}

export function getFacultyOsWorkspaceServer(
  institutionId: string,
  environment: FacultyOsEnvironment
): FacultyOsWorkspacePayload {
  const { scope } = getOrCreateScope(institutionId, environment);
  return {
    institutionId: scope.institutionId,
    environment: scope.environment,
    academicYear: scope.academicYear,
    departments: scope.departments,
    faculty: scope.faculty,
    staff: scope.staff,
    classrooms: scope.classrooms,
    subjects: scope.subjects,
    timetablePeriods: scope.timetablePeriods,
    workloads: computeWorkloads(scope),
    students: scope.students,
    sessions: scope.sessions,
    attendanceRecords: scope.attendanceRecords,
    corrections: scope.corrections,
    facultyAttendance: scope.facultyAttendance,
    staffAttendance: scope.staffAttendance,
    leaveBalances: scope.leaveBalances,
    leaveRequests: scope.leaveRequests,
    notifications: scope.notifications,
    timeline: scope.timeline,
    studentSummaries: computeStudentSummaries(scope),
  };
}

export function resetDemoFacultyOsWorkspace(tenantId?: string) {
  const store = readStore();
  const targets = tenantId
    ? [`${tenantId}::DEMO`]
    : Object.keys(store.scopes).filter((k) => k.endsWith('::DEMO'));

  for (const key of targets) {
    const [instId] = key.split('::');
    if (instId) {
      store.scopes[key] = seedScopedWorkspace(instId, 'DEMO');
    }
  }
  writeStore(store);
}

// =========================================================================
// DEPARTMENTS
// =========================================================================

export function createDepartmentServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { name: string; role: string },
  body: Record<string, any>
): FacultyOsDepartment {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const code = String(body.code || '').trim().toUpperCase();
  const name = String(body.name || '').trim();
  if (!code || !name) {
    throw new Error('Department code and name are required.');
  }
  if (scope.departments.some((d) => d.code.toUpperCase() === code)) {
    throw new Error(`Department code ${code} already exists in this institution.`);
  }
  const hodFac = body.hodFacultyId
    ? scope.faculty.find((f) => f.id === body.hodFacultyId)
    : undefined;
  const now = new Date().toISOString();
  const dept: FacultyOsDepartment = {
    id: `dept-${institutionId}-${Date.now()}`,
    institutionId,
    campusName: String(body.campusName || 'Main Campus').trim(),
    code,
    name,
    hodFacultyId: hodFac?.id,
    hodName: hodFac?.name || (body.hodName ? String(body.hodName).trim() : undefined),
    programmes: Array.isArray(body.programmes)
      ? body.programmes.map((p: any) => String(p).trim()).filter(Boolean)
      : String(body.programmesText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    classroomsCount: Math.max(1, Number(body.classroomsCount || 2)),
    announcements: body.announcement ? [String(body.announcement).trim()] : [],
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
  scope.departments.push(dept);
  pushTimeline(scope, dept.id, actor.name, actor.role, 'DEPARTMENT_CREATED', `Created department ${dept.code} · ${dept.name}.`);
  writeStore(store);
  return dept;
}

export function updateDepartmentServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  deptId: string,
  actor: { name: string; role: string },
  body: Record<string, any>
): FacultyOsDepartment {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const dept = scope.departments.find((d) => d.id === deptId);
  if (!dept) throw new Error('Department not found.');

  if (body.name) dept.name = String(body.name).trim();
  if (body.campusName) dept.campusName = String(body.campusName).trim();
  if (body.status === 'ACTIVE' || body.status === 'INACTIVE') dept.status = body.status;
  if (body.hodFacultyId !== undefined) {
    const hodFac = scope.faculty.find((f) => f.id === body.hodFacultyId);
    dept.hodFacultyId = hodFac?.id;
    dept.hodName = hodFac?.name || undefined;
  }
  if (Array.isArray(body.programmes)) {
    dept.programmes = body.programmes.map((p: any) => String(p).trim()).filter(Boolean);
  }
  if (typeof body.newAnnouncement === 'string' && body.newAnnouncement.trim()) {
    const msg = body.newAnnouncement.trim();
    dept.announcements.unshift(msg);
    pushNotification(scope, 'ALL', 'DEPT_ANNOUNCEMENT', `${dept.code} Announcement`, msg);
    pushTimeline(scope, dept.id, actor.name, actor.role, 'DEPT_ANNOUNCEMENT', `Published announcement: "${msg}"`);
  }
  dept.updatedAt = new Date().toISOString();
  writeStore(store);
  return dept;
}

// =========================================================================
// FACULTY & NON-TEACHING STAFF MANAGEMENT
// =========================================================================

export function listFacultyServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  filters?: { departmentId?: string; status?: string; search?: string }
): FacultyMember[] {
  const { scope } = getOrCreateScope(institutionId, environment);
  const q = (filters?.search || '').trim().toLowerCase();
  return scope.faculty.filter((f) => {
    if (filters?.departmentId && f.primaryDepartmentId !== filters.departmentId && !f.secondaryDepartmentIds.includes(filters.departmentId)) {
      return false;
    }
    if (filters?.status && f.employmentStatus !== filters.status) return false;
    if (q) {
      const hay = `${f.employeeId} ${f.name} ${f.email} ${f.designation} ${f.specialisation}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function createFacultyServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { name: string; role: string },
  body: Record<string, any>
): FacultyMember {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const primaryDepartmentId = String(body.primaryDepartmentId || scope.departments[0]?.id || '').trim();
  if (!name || !email || !primaryDepartmentId) {
    throw new Error('Faculty name, email, and primary department are required.');
  }
  const dept = scope.departments.find((d) => d.id === primaryDepartmentId);
  if (!dept) throw new Error('Invalid department selected.');

  const seq = scope.faculty.length + 1;
  const employeeId =
    String(body.employeeId || '').trim().toUpperCase() ||
    `FAC-2026-${String(seq).padStart(3, '0')}`;
  if (scope.faculty.some((f) => f.employeeId === employeeId)) {
    throw new Error(`Employee ID ${employeeId} already exists.`);
  }

  const now = new Date().toISOString();
  const id = `fac-${institutionId}-${Date.now()}`;
  const fac: FacultyMember = {
    id,
    institutionId,
    employeeId,
    name,
    email,
    phone: String(body.phone || '+91 98000 00000').trim(),
    designation: String(body.designation || 'Assistant Professor').trim(),
    qualification: String(body.qualification || 'M.Tech / Master Degree').trim(),
    specialisation: String(body.specialisation || 'Core Academic Studies').trim(),
    experienceYears: Math.max(0, Number(body.experienceYears || 2)),
    primaryDepartmentId,
    secondaryDepartmentIds: Array.isArray(body.secondaryDepartmentIds) ? body.secondaryDepartmentIds : [],
    campusName: String(body.campusName || dept.campusName).trim(),
    subjectsAssigned: Array.isArray(body.subjectsAssigned)
      ? body.subjectsAssigned
      : String(body.subjectsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    weeklyTargetHours: Math.max(4, Number(body.weeklyTargetHours || 16)),
    employmentStatus: 'ACTIVE',
    joiningDate: String(body.joiningDate || todayIsoDate()),
    qrBadgeCode: `SWNX-FAC-${institutionId.slice(-4).toUpperCase()}-${employeeId.slice(-4)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    documents: [],
    createdAt: now,
    updatedAt: now,
  };

  scope.faculty.unshift(fac);
  scope.leaveBalances.push({
    applicantId: fac.id,
    applicantType: 'FACULTY',
    academicYear: scope.academicYear,
    casualRemaining: 12,
    earnedRemaining: 15,
    medicalRemaining: 10,
    onDutyRemaining: 10,
  });
  pushTimeline(scope, primaryDepartmentId, actor.name, actor.role, 'FACULTY_REGISTERED', `Registered faculty ${fac.name} (${fac.employeeId}).`);
  writeStore(store);
  return fac;
}

export function updateFacultyServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  facultyId: string,
  actor: { name: string; role: string },
  body: Record<string, any>
): FacultyMember {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const fac = scope.faculty.find((f) => f.id === facultyId);
  if (!fac) throw new Error('Faculty member not found.');

  const prevDept = fac.primaryDepartmentId;
  const prevStatus = fac.employmentStatus;

  if (body.name) fac.name = String(body.name).trim();
  if (body.email) fac.email = String(body.email).trim().toLowerCase();
  if (body.phone !== undefined) fac.phone = String(body.phone).trim();
  if (body.designation) fac.designation = String(body.designation).trim();
  if (body.qualification) fac.qualification = String(body.qualification).trim();
  if (body.specialisation) fac.specialisation = String(body.specialisation).trim();
  if (body.experienceYears !== undefined) fac.experienceYears = Math.max(0, Number(body.experienceYears));
  if (body.weeklyTargetHours !== undefined) fac.weeklyTargetHours = Math.max(4, Number(body.weeklyTargetHours));
  if (body.campusName) fac.campusName = String(body.campusName).trim();

  if (body.primaryDepartmentId && body.primaryDepartmentId !== prevDept) {
    const newDept = scope.departments.find((d) => d.id === body.primaryDepartmentId);
    if (!newDept) throw new Error('Target department does not exist.');
    fac.primaryDepartmentId = newDept.id;
    fac.campusName = newDept.campusName;
    pushTimeline(
      scope,
      newDept.id,
      actor.name,
      actor.role,
      'FACULTY_TRANSFERRED',
      `Transferred ${fac.name} (${fac.employeeId}) to ${newDept.code} while preserving all historical attendance & academic records.`
    );
  }

  if (
    body.employmentStatus === 'ACTIVE' ||
    body.employmentStatus === 'ON_LEAVE' ||
    body.employmentStatus === 'TRANSFERRED' ||
    body.employmentStatus === 'DEACTIVATED'
  ) {
    fac.employmentStatus = body.employmentStatus as EmploymentStatus;
    if (body.employmentStatus !== prevStatus) {
      pushTimeline(
        scope,
        fac.primaryDepartmentId,
        actor.name,
        actor.role,
        'FACULTY_STATUS_UPDATED',
        `Updated status of ${fac.name} from ${prevStatus} to ${fac.employmentStatus} (historical attendance preserved).`
      );
    }
  }

  if (Array.isArray(body.subjectsAssigned)) {
    fac.subjectsAssigned = body.subjectsAssigned.map((s: any) => String(s).trim()).filter(Boolean);
  }

  fac.updatedAt = new Date().toISOString();
  writeStore(store);
  return fac;
}

export function getFacultyWorkloadServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  facultyId: string
): FacultyWorkloadSummary {
  const { scope } = getOrCreateScope(institutionId, environment);
  const list = computeWorkloads(scope);
  const found = list.find((w) => w.facultyId === facultyId);
  if (!found) throw new Error('Faculty workload record not found.');
  return found;
}

export function createStaffServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { name: string; role: string },
  body: Record<string, any>
): NonTeachingStaffMember {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const departmentId = String(body.departmentId || scope.departments[0]?.id || '').trim();
  if (!name || !email || !departmentId) {
    throw new Error('Staff name, email, and department are required.');
  }
  const dept = scope.departments.find((d) => d.id === departmentId);
  if (!dept) throw new Error('Department not found.');

  const seq = scope.staff.length + 101;
  const employeeId =
    String(body.employeeId || '').trim().toUpperCase() || `STF-2026-${seq}`;
  if (scope.staff.some((s) => s.employeeId === employeeId)) {
    throw new Error(`Staff Employee ID ${employeeId} already exists.`);
  }

  const now = new Date().toISOString();
  const staffMember: NonTeachingStaffMember = {
    id: `stf-${institutionId}-${Date.now()}`,
    institutionId,
    employeeId,
    name,
    email,
    phone: String(body.phone || '+91 98950 00000').trim(),
    designation: String(body.designation || 'Administrative Coordinator').trim(),
    departmentId,
    campusName: String(body.campusName || dept.campusName).trim(),
    shiftName: String(body.shiftName || 'Morning Admin Shift').trim(),
    shiftStart: String(body.shiftStart || '09:00'),
    shiftEnd: String(body.shiftEnd || '17:30'),
    employmentStatus: 'ACTIVE',
    joiningDate: String(body.joiningDate || todayIsoDate()),
    qrBadgeCode: `SWNX-STF-${institutionId.slice(-4).toUpperCase()}-${employeeId.slice(-4)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    createdAt: now,
    updatedAt: now,
  };

  scope.staff.unshift(staffMember);
  scope.leaveBalances.push({
    applicantId: staffMember.id,
    applicantType: 'STAFF',
    academicYear: scope.academicYear,
    casualRemaining: 12,
    earnedRemaining: 15,
    medicalRemaining: 10,
    onDutyRemaining: 6,
  });
  pushTimeline(scope, departmentId, actor.name, actor.role, 'STAFF_REGISTERED', `Added non-teaching staff ${staffMember.name} (${staffMember.employeeId}).`);
  writeStore(store);
  return staffMember;
}

export function updateStaffServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  staffId: string,
  actor: { name: string; role: string },
  body: Record<string, any>
): NonTeachingStaffMember {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const member = scope.staff.find((s) => s.id === staffId);
  if (!member) throw new Error('Staff member not found.');

  if (body.designation) member.designation = String(body.designation).trim();
  if (body.shiftName) member.shiftName = String(body.shiftName).trim();
  if (body.shiftStart) member.shiftStart = String(body.shiftStart);
  if (body.shiftEnd) member.shiftEnd = String(body.shiftEnd);
  if (body.departmentId) member.departmentId = String(body.departmentId);
  if (
    body.employmentStatus === 'ACTIVE' ||
    body.employmentStatus === 'ON_LEAVE' ||
    body.employmentStatus === 'TRANSFERRED' ||
    body.employmentStatus === 'DEACTIVATED'
  ) {
    member.employmentStatus = body.employmentStatus;
  }
  member.updatedAt = new Date().toISOString();
  pushTimeline(scope, member.departmentId, actor.name, actor.role, 'STAFF_UPDATED', `Updated profile/status for ${member.name} (${member.employmentStatus}).`);
  writeStore(store);
  return member;
}

// =========================================================================
// TIMETABLE SCHEDULING, CONFLICT DETECTION & SUBSTITUTION
// =========================================================================

function checkTimetableConflict(
  scope: ScopedFacultyOsData,
  candidate: {
    excludePeriodId?: string;
    dayOfWeek: DayOfWeekCode;
    periodNumber: number;
    facultyId: string;
    substituteFacultyId?: string;
    classroomId: string;
    departmentId: string;
    semester: string;
    sectionName: string;
    periodStatus?: string;
  }
) {
  if (candidate.periodStatus === 'CANCELLED') return;
  const effectiveFacultyId =
    candidate.periodStatus === 'SUBSTITUTED' && candidate.substituteFacultyId
      ? candidate.substituteFacultyId
      : candidate.facultyId;

  for (const existing of scope.timetablePeriods) {
    if (existing.id === candidate.excludePeriodId) continue;
    if (existing.periodStatus === 'CANCELLED') continue;
    if (existing.dayOfWeek !== candidate.dayOfWeek || existing.periodNumber !== candidate.periodNumber) {
      continue;
    }

    const existingEffectiveFaculty =
      existing.periodStatus === 'SUBSTITUTED' && existing.substituteFacultyId
        ? existing.substituteFacultyId
        : existing.facultyId;

    if (existingEffectiveFaculty === effectiveFacultyId) {
      throw new Error(
        `Double-booking conflict: Faculty is already scheduled on ${candidate.dayOfWeek} Period ${candidate.periodNumber} (${existing.subjectCode}).`
      );
    }
    if (existing.classroomId === candidate.classroomId) {
      throw new Error(
        `Classroom conflict: Selected room is already booked on ${candidate.dayOfWeek} Period ${candidate.periodNumber} (${existing.subjectCode}).`
      );
    }
    if (
      existing.departmentId === candidate.departmentId &&
      existing.semester === candidate.semester &&
      existing.sectionName === candidate.sectionName
    ) {
      throw new Error(
        `Class cohort conflict: ${candidate.semester} Section ${candidate.sectionName} already has ${existing.subjectCode} in Period ${candidate.periodNumber}.`
      );
    }
  }
}

export function getTimetableServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  filters?: { departmentId?: string; facultyId?: string; semester?: string }
): TimetablePeriod[] {
  const { scope } = getOrCreateScope(institutionId, environment);
  return scope.timetablePeriods.filter((p) => {
    if (filters?.departmentId && p.departmentId !== filters.departmentId) return false;
    if (filters?.facultyId && p.facultyId !== filters.facultyId && p.substituteFacultyId !== filters.facultyId) return false;
    if (filters?.semester && p.semester !== filters.semester) return false;
    return true;
  });
}

export function createTimetablePeriodServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { name: string; role: string },
  body: Record<string, any>
): TimetablePeriod {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const departmentId = String(body.departmentId || '').trim();
  const facultyId = String(body.facultyId || '').trim();
  const classroomId = String(body.classroomId || '').trim();
  const dayOfWeek = String(body.dayOfWeek || 'MON').toUpperCase() as DayOfWeekCode;
  const periodNumber = Math.max(1, Math.min(8, Number(body.periodNumber || 1)));
  const subjectCode = String(body.subjectCode || '').trim().toUpperCase();
  const subjectName = String(body.subjectName || '').trim();
  const semester = String(body.semester || 'Sem 4').trim();
  const sectionName = String(body.sectionName || 'A').trim();

  if (!departmentId || !facultyId || !classroomId || !subjectCode || !subjectName) {
    throw new Error('Department, faculty, classroom, subject code, and subject name are required.');
  }

  const fac = scope.faculty.find((f) => f.id === facultyId);
  if (!fac || fac.employmentStatus === 'DEACTIVATED') {
    throw new Error('Active faculty member required for scheduling.');
  }

  checkTimetableConflict(scope, {
    dayOfWeek,
    periodNumber,
    facultyId,
    classroomId,
    departmentId,
    semester,
    sectionName,
    periodStatus: 'SCHEDULED',
  });

  const dept = scope.departments.find((d) => d.id === departmentId);
  const period: TimetablePeriod = {
    id: `tt-${institutionId}-${Date.now()}`,
    institutionId,
    departmentId,
    academicYear: scope.academicYear,
    programme: String(body.programme || dept?.programmes[0] || 'Core Programme'),
    semester,
    sectionName,
    dayOfWeek,
    periodNumber,
    startTime: String(body.startTime || `${String(8 + periodNumber).padStart(2, '0')}:00`),
    endTime: String(body.endTime || `${String(9 + periodNumber).padStart(2, '0')}:00`),
    subjectCode,
    subjectName,
    facultyId,
    classroomId,
    periodStatus: 'SCHEDULED',
    remarks: body.remarks ? String(body.remarks).trim() : undefined,
    updatedAt: new Date().toISOString(),
  };

  scope.timetablePeriods.push(period);
  pushTimeline(scope, departmentId, actor.name, actor.role, 'TIMETABLE_PERIOD_ADDED', `Scheduled ${subjectCode} (${dayOfWeek} P${periodNumber}) for ${fac.name}.`);
  pushNotification(scope, 'ALL', 'TIMETABLE_CHANGE', 'New Timetable Slot Published', `${subjectCode} · ${subjectName} assigned to ${fac.name} (${dayOfWeek} Period ${periodNumber}).`);
  writeStore(store);
  return period;
}

export function updateTimetablePeriodServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  periodId: string,
  actor: { name: string; role: string },
  body: Record<string, any>
): TimetablePeriod {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const period = scope.timetablePeriods.find((p) => p.id === periodId);
  if (!period) throw new Error('Timetable slot not found.');

  const nextStatus = (body.periodStatus || period.periodStatus) as TimetablePeriod['periodStatus'];
  const nextSubFaculty = body.substituteFacultyId !== undefined ? body.substituteFacultyId : period.substituteFacultyId;
  const nextClassroom = body.classroomId || period.classroomId;
  const nextDay = (body.dayOfWeek || period.dayOfWeek) as DayOfWeekCode;
  const nextPeriodNum = body.periodNumber !== undefined ? Number(body.periodNumber) : period.periodNumber;

  if (nextStatus === 'SUBSTITUTED' && !nextSubFaculty) {
    throw new Error('Please choose a substitute faculty member.');
  }

  checkTimetableConflict(scope, {
    excludePeriodId: period.id,
    dayOfWeek: nextDay,
    periodNumber: nextPeriodNum,
    facultyId: period.facultyId,
    substituteFacultyId: nextSubFaculty,
    classroomId: nextClassroom,
    departmentId: period.departmentId,
    semester: period.semester,
    sectionName: period.sectionName,
    periodStatus: nextStatus,
  });

  period.dayOfWeek = nextDay;
  period.periodNumber = nextPeriodNum;
  period.classroomId = nextClassroom;
  period.periodStatus = nextStatus;
  period.substituteFacultyId = nextStatus === 'SUBSTITUTED' ? nextSubFaculty : undefined;
  if (body.remarks !== undefined) period.remarks = String(body.remarks).trim();
  period.updatedAt = new Date().toISOString();

  const subFacName = period.substituteFacultyId
    ? scope.faculty.find((f) => f.id === period.substituteFacultyId)?.name
    : undefined;

  const summaryMsg =
    nextStatus === 'CANCELLED'
      ? `Cancelled ${period.subjectCode} (${period.dayOfWeek} P${period.periodNumber}).`
      : nextStatus === 'SUBSTITUTED'
      ? `Substituted ${period.subjectCode} (${period.dayOfWeek} P${period.periodNumber}) with ${subFacName || 'alternate faculty'}.`
      : `Updated timetable slot ${period.subjectCode} (${period.dayOfWeek} P${period.periodNumber}).`;

  pushTimeline(scope, period.departmentId, actor.name, actor.role, 'TIMETABLE_UPDATED', summaryMsg);
  pushNotification(scope, 'ALL', 'TIMETABLE_CHANGE', 'Timetable Update Alert', summaryMsg);
  writeStore(store);
  return period;
}

// =========================================================================
// WORKFLOW A: STUDENT CLASSROOM QR ATTENDANCE ENGINE
// =========================================================================

export function createAttendanceSessionServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { id: string; name: string; role: string },
  body: Record<string, any>
): ClassroomAttendanceSession {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const departmentId = String(body.departmentId || scope.departments[0]?.id || '').trim();
  const facultyId = String(body.facultyId || scope.faculty[0]?.id || '').trim();
  const subjectCode = String(body.subjectCode || '').trim().toUpperCase();
  const subjectName = String(body.subjectName || '').trim();

  if (!departmentId || !facultyId || !subjectCode || !subjectName) {
    throw new Error('Department, faculty, subject code, and subject name are required.');
  }

  const fac = scope.faculty.find((f) => f.id === facultyId);
  const dept = scope.departments.find((d) => d.id === departmentId);
  if (!fac || !dept) throw new Error('Invalid department or faculty selection.');

  const qrWindowSeconds = Math.max(10, Math.min(180, Number(body.qrWindowSeconds || 30)));
  const session: ClassroomAttendanceSession = {
    id: `ses-${institutionId}-${Date.now()}`,
    institutionId,
    departmentId,
    facultyId: fac.id,
    facultyName: fac.name,
    timetablePeriodId: body.timetablePeriodId ? String(body.timetablePeriodId) : undefined,
    programme: String(body.programme || dept.programmes[0] || 'Core Programme'),
    semester: String(body.semester || 'Sem 4'),
    sectionName: String(body.sectionName || 'A'),
    subjectCode,
    subjectName,
    sessionDate: String(body.sessionDate || todayIsoDate()),
    periodLabel: String(body.periodLabel || 'Period 1 (09:00 - 10:00)'),
    locationNote: body.locationNote ? String(body.locationNote).trim() : undefined,
    qrWindowSeconds,
    status: 'OPEN',
    openedAt: new Date().toISOString(),
  };

  session.activeQrToken = buildActiveQrToken(session, qrWindowSeconds);
  scope.sessions.unshift(session);
  pushTimeline(scope, departmentId, actor.name, actor.role, 'ATTENDANCE_SESSION_OPENED', `Opened live QR attendance for ${subjectCode} · ${session.periodLabel}.`);
  pushNotification(scope, 'STUDENT', 'ATTENDANCE_SESSION', `Live Attendance: ${subjectCode}`, `${fac.name} opened QR attendance for ${subjectName} (${session.periodLabel}).`);
  writeStore(store);
  return session;
}

export function rotateAttendanceSessionQrServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  sessionId: string
): ClassroomAttendanceSession {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const session = scope.sessions.find((s) => s.id === sessionId);
  if (!session) throw new Error('Attendance session not found.');
  if (session.status !== 'OPEN') throw new Error('Cannot refresh QR for a closed session.');
  session.activeQrToken = buildActiveQrToken(session, session.qrWindowSeconds);
  writeStore(store);
  return session;
}

export function scanAttendanceQrServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  body: { tokenString: string; studentId?: string; registerNumber?: string; studentName?: string }
): { record: StudentAttendanceEntry; studentSummary: StudentAttendanceSummary | null } {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  if (!body.tokenString) throw new Error('QR token payload is required.');

  const verified = verifyQrTokenString(body.tokenString);
  if (verified.tid !== institutionId) {
    throw new Error('Tenant mismatch: QR code belongs to a different institution.');
  }

  const session = scope.sessions.find((s) => s.id === verified.sid);
  if (!session) throw new Error('Attendance session not found.');
  if (session.status !== 'OPEN') {
    throw new Error('This attendance session has already been closed.');
  }

  // Locate or resolve student in tenant roster
  let student = scope.students.find(
    (st) =>
      (body.studentId && st.id === body.studentId) ||
      (body.registerNumber && st.registerNumber.toUpperCase() === body.registerNumber.toUpperCase())
  );
  if (!student) {
    if (body.studentId || body.registerNumber) {
      student = {
        id: body.studentId || `stu-${Date.now()}`,
        registerNumber: body.registerNumber || `REG-${String(body.studentId || 'STU').slice(-5).toUpperCase()}`,
        name: body.studentName || 'Enrolled Student',
        departmentId: session.departmentId,
        programme: session.programme,
        semester: session.semester,
        sectionName: session.sectionName,
        qrIdCode: `SWNX-STU-${Date.now()}`,
        email: 'student@swanexa.edu',
      };
      scope.students.push(student);
    } else {
      throw new Error('Authenticated student identifier is required to record attendance.');
    }
  }

  // Replay guard across different students using an identical single-student screenshot?
  // Wait: classroom QR is displayed on screen to multiple students in the SAME window,
  // so multiple distinct students MAY legitimately scan the current classroom nonce within 25s,
  // HOWEVER a student may NEVER scan the same session twice!
  const duplicate = scope.attendanceRecords.find(
    (r) => r.sessionId === session.id && r.studentId === student!.id
  );
  if (duplicate) {
    throw new Error(`Duplicate scan blocked: ${student.name} (${student.registerNumber}) is already marked ${duplicate.status} for this session.`);
  }

  // Verify token nonce belongs to this session's current (or immediately preceding) issued QR token
  const activeNonce = session.activeQrToken?.nonce;
  if (activeNonce && verified.nonce !== activeNonce) {
    // Reject stale nonces from older rotations after 5s overlap
    const issuedAgeMs = session.activeQrToken ? Date.now() - Date.parse(session.activeQrToken.issuedAt) : 999999;
    if (issuedAgeMs > 8000) {
      throw new Error('Stale QR nonce rejected. Please scan the latest QR frame shown on screen.');
    }
  }

  const record: StudentAttendanceEntry = {
    id: `att-${session.id}-${student.id}`,
    institutionId,
    sessionId: session.id,
    studentId: student.id,
    registerNumber: student.registerNumber,
    studentName: student.name,
    departmentId: session.departmentId,
    subjectCode: session.subjectCode,
    subjectName: session.subjectName,
    semester: session.semester,
    sessionDate: session.sessionDate,
    status: 'PRESENT',
    verificationMethod: 'QR_SCAN',
    scannedNonce: verified.nonce,
    markedBy: 'QR Self Scan',
    markedAt: new Date().toISOString(),
    correctionCount: 0,
  };

  scope.attendanceRecords.unshift(record);
  scope.usedTokenBindings[`${session.id}::${student.id}`] = verified.nonce;

  const summaries = computeStudentSummaries(scope);
  const studentSummary = summaries.find((s) => s.studentId === student!.id) || null;
  if (studentSummary?.shortageRisk) {
    pushNotification(
      scope,
      'STUDENT',
      'SHORTAGE_ALERT',
      'Attendance Below 75% Threshold',
      `${student.name} (${student.registerNumber}) currently stands at ${studentSummary.attendancePercent}% attendance.`,
      student.id
    );
  }

  writeStore(store);
  return { record, studentSummary };
}

export function markManualAttendanceServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { name: string; role: string },
  body: {
    sessionId: string;
    studentId: string;
    status: AttendanceMarkStatus;
    reason?: string;
  }
): StudentAttendanceEntry {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const session = scope.sessions.find((s) => s.id === body.sessionId);
  if (!session) throw new Error('Attendance session not found.');
  const student = scope.students.find((s) => s.id === body.studentId);
  if (!student) throw new Error('Student record not found.');

  const existing = scope.attendanceRecords.find(
    (r) => r.sessionId === session.id && r.studentId === student.id
  );
  const now = new Date().toISOString();

  if (existing) {
    if (existing.status === body.status) return existing;
    // Preserve immutable audit trail when modifying an already-recorded attendance entry!
    const correction: AttendanceCorrectionRecord = {
      id: `cor-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      institutionId,
      attendanceRecordId: existing.id,
      sessionId: session.id,
      studentId: student.id,
      studentName: student.name,
      registerNumber: student.registerNumber,
      subjectName: session.subjectName,
      originalStatus: existing.status,
      correctedStatus: body.status,
      reason: String(body.reason || 'Controlled faculty roll update').trim(),
      requestedBy: actor.name,
      requestedByRole: actor.role,
      correctionStatus: 'APPROVED',
      reviewedBy: actor.name,
      reviewedAt: now,
      createdAt: now,
    };
    scope.corrections.unshift(correction);
    if (!existing.latestOriginalStatus) existing.latestOriginalStatus = existing.status;
    existing.status = body.status;
    existing.correctionCount += 1;
    existing.markedBy = `${actor.name} (Updated)`;
    existing.markedAt = now;
    writeStore(store);
    return existing;
  }

  const created: StudentAttendanceEntry = {
    id: `att-${session.id}-${student.id}`,
    institutionId,
    sessionId: session.id,
    studentId: student.id,
    registerNumber: student.registerNumber,
    studentName: student.name,
    departmentId: session.departmentId,
    subjectCode: session.subjectCode,
    subjectName: session.subjectName,
    semester: session.semester,
    sessionDate: session.sessionDate,
    status: body.status,
    verificationMethod: 'MANUAL',
    markedBy: actor.name,
    markedAt: now,
    correctionCount: 0,
  };
  scope.attendanceRecords.unshift(created);

  if (body.status === 'ABSENT') {
    pushNotification(
      scope,
      'STUDENT',
      'ABSENCE_NOTICE',
      `Marked Absent · ${session.subjectCode}`,
      `${student.name} was marked ABSENT in ${session.subjectName} (${session.sessionDate}).`,
      student.id
    );
  }
  writeStore(store);
  return created;
}

export function closeAttendanceSessionServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  sessionId: string,
  actor: { name: string; role: string },
  autoMarkAbsent = true
): { session: ClassroomAttendanceSession; autoMarkedAbsentCount: number } {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const session = scope.sessions.find((s) => s.id === sessionId);
  if (!session) throw new Error('Attendance session not found.');
  if (session.status === 'CLOSED') {
    return { session, autoMarkedAbsentCount: 0 };
  }

  let autoMarkedAbsentCount = 0;
  const now = new Date().toISOString();

  if (autoMarkAbsent) {
    const cohortStudents = scope.students.filter(
      (st) => st.departmentId === session.departmentId && st.semester === session.semester
    );
    for (const st of cohortStudents) {
      const already = scope.attendanceRecords.some(
        (r) => r.sessionId === session.id && r.studentId === st.id
      );
      if (!already) {
        scope.attendanceRecords.unshift({
          id: `att-${session.id}-${st.id}`,
          institutionId,
          sessionId: session.id,
          studentId: st.id,
          registerNumber: st.registerNumber,
          studentName: st.name,
          departmentId: session.departmentId,
          subjectCode: session.subjectCode,
          subjectName: session.subjectName,
          semester: session.semester,
          sessionDate: session.sessionDate,
          status: 'ABSENT',
          verificationMethod: 'MANUAL',
          markedBy: `${actor.name} (Session Close)`,
          markedAt: now,
          correctionCount: 0,
        });
        autoMarkedAbsentCount += 1;
        pushNotification(
          scope,
          'STUDENT',
          'ABSENCE_NOTICE',
          `Absence Recorded · ${session.subjectCode}`,
          `${st.name} did not scan QR before session close for ${session.subjectName} (${session.sessionDate}).`,
          st.id
        );
      }
    }
  }

  session.status = 'CLOSED';
  session.closedAt = now;
  session.activeQrToken = undefined;
  pushTimeline(
    scope,
    session.departmentId,
    actor.name,
    actor.role,
    'ATTENDANCE_SESSION_CLOSED',
    `Closed QR session ${session.subjectCode} (${autoMarkedAbsentCount} unmarked scholar(s) finalized as ABSENT).`
  );
  writeStore(store);
  return { session, autoMarkedAbsentCount };
}

export function createAttendanceCorrectionServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  actor: { name: string; role: string },
  body: { attendanceRecordId: string; correctedStatus: AttendanceMarkStatus; reason: string }
): AttendanceCorrectionRecord {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const record = scope.attendanceRecords.find((r) => r.id === body.attendanceRecordId);
  if (!record) throw new Error('Attendance record not found.');
  const reason = String(body.reason || '').trim();
  if (!reason) throw new Error('Correction reason is required for audit compliance.');

  const cor: AttendanceCorrectionRecord = {
    id: `cor-${institutionId}-${Date.now()}`,
    institutionId,
    attendanceRecordId: record.id,
    sessionId: record.sessionId,
    studentId: record.studentId,
    studentName: record.studentName,
    registerNumber: record.registerNumber,
    subjectName: record.subjectName,
    originalStatus: record.status,
    correctedStatus: body.correctedStatus,
    reason,
    requestedBy: actor.name,
    requestedByRole: actor.role,
    correctionStatus: 'PENDING',
    createdAt: new Date().toISOString(),
  };

  scope.corrections.unshift(cor);
  pushTimeline(
    scope,
    record.departmentId,
    actor.name,
    actor.role,
    'CORRECTION_REQUESTED',
    `Requested immutable attendance correction for ${record.studentName}: ${cor.originalStatus} -> ${cor.correctedStatus}.`
  );
  writeStore(store);
  return cor;
}

export function reviewAttendanceCorrectionServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  correctionId: string,
  actor: { name: string; role: string },
  decision: 'APPROVED' | 'REJECTED'
): AttendanceCorrectionRecord {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const cor = scope.corrections.find((c) => c.id === correctionId);
  if (!cor) throw new Error('Correction request not found.');
  if (cor.correctionStatus !== 'PENDING') {
    throw new Error(`Correction has already been ${cor.correctionStatus}.`);
  }

  const now = new Date().toISOString();
  cor.correctionStatus = decision;
  cor.reviewedBy = actor.name;
  cor.reviewedAt = now;

  const record = scope.attendanceRecords.find((r) => r.id === cor.attendanceRecordId);
  if (decision === 'APPROVED' && record) {
    if (!record.latestOriginalStatus) {
      record.latestOriginalStatus = cor.originalStatus;
    }
    record.status = cor.correctedStatus;
    record.correctionCount += 1;
    record.markedBy = `${record.markedBy} · Approved by ${actor.name}`;
  }

  pushTimeline(
    scope,
    record?.departmentId || scope.departments[0]?.id || 'dept-gen',
    actor.name,
    actor.role,
    `CORRECTION_${decision}`,
    `${decision} attendance correction for ${cor.studentName} (${cor.originalStatus} -> ${cor.correctedStatus}).`
  );
  writeStore(store);
  return cor;
}

// =========================================================================
// WORKFLOW B & C: FACULTY & NON-TEACHING STAFF QR ATTENDANCE
// =========================================================================

function parseMinutesOfDay(isoOrTime: string): number {
  const d = new Date(isoOrTime);
  if (!Number.isNaN(d.getTime())) {
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }
  const [hh, mm] = isoOrTime.split(':').map(Number);
  return (hh || 9) * 60 + (mm || 0);
}

export function facultyCheckInServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  body: { facultyId: string; qrBadgeCode?: string; lateOverride?: boolean }
): FacultyAttendanceLog {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const fac = scope.faculty.find((f) => f.id === body.facultyId || f.qrBadgeCode === body.qrBadgeCode);
  if (!fac) throw new Error('Faculty QR ID / profile not found.');

  const date = todayIsoDate();
  const existing = scope.facultyAttendance.find(
    (a) => a.facultyId === fac.id && a.attendanceDate === date
  );
  if (existing && existing.checkInAt) {
    return existing;
  }

  const now = new Date().toISOString();
  // Threshold: 09:15 local/UTC reference or configurable lateOverride for testability
  const mins = parseMinutesOfDay(now);
  const lateArrival = typeof body.lateOverride === 'boolean' ? body.lateOverride : mins > 9 * 60 + 15;

  const log: FacultyAttendanceLog = {
    id: `fatt-${fac.id}-${date}`,
    institutionId,
    facultyId: fac.id,
    employeeId: fac.employeeId,
    facultyName: fac.name,
    departmentId: fac.primaryDepartmentId,
    attendanceDate: date,
    checkInAt: now,
    lateArrival,
    earlyDeparture: false,
    workingMinutes: 0,
    status: lateArrival ? 'LATE' : 'PRESENT',
    method: 'QR_ID_SCAN',
  };
  scope.facultyAttendance.unshift(log);
  pushTimeline(scope, fac.primaryDepartmentId, fac.name, 'FACULTY', 'FACULTY_QR_CHECKIN', `${fac.name} checked in via Faculty QR ID (${log.status}).`);
  writeStore(store);
  return log;
}

export function facultyCheckOutServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  body: { facultyId: string }
): FacultyAttendanceLog {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const fac = scope.faculty.find((f) => f.id === body.facultyId);
  if (!fac) throw new Error('Faculty profile not found.');

  const date = todayIsoDate();
  const log = scope.facultyAttendance.find(
    (a) => a.facultyId === fac.id && a.attendanceDate === date
  );
  if (!log || !log.checkInAt) {
    throw new Error('Cannot check out before daily QR check-in.');
  }
  const now = new Date().toISOString();
  const diffMins = Math.max(1, Math.round((Date.parse(now) - Date.parse(log.checkInAt)) / 60000));
  log.checkOutAt = now;
  log.workingMinutes = diffMins;
  log.earlyDeparture = diffMins < 240;
  if (diffMins < 180) log.status = 'HALF_DAY';
  writeStore(store);
  return log;
}

export function staffCheckInServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  body: { staffId: string; qrBadgeCode?: string }
): StaffAttendanceLog {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const member = scope.staff.find((s) => s.id === body.staffId || s.qrBadgeCode === body.qrBadgeCode);
  if (!member) throw new Error('Staff QR ID / profile not found.');

  const date = todayIsoDate();
  const existing = scope.staffAttendance.find(
    (a) => a.staffId === member.id && a.attendanceDate === date
  );
  if (existing && existing.checkInAt) return existing;

  const now = new Date().toISOString();
  const [sh, sm] = member.shiftStart.split(':').map(Number);
  const shiftStartMins = (sh || 9) * 60 + (sm || 0);
  const lateArrival = parseMinutesOfDay(now) > shiftStartMins + 15;

  const log: StaffAttendanceLog = {
    id: `satt-${member.id}-${date}`,
    institutionId,
    staffId: member.id,
    employeeId: member.employeeId,
    staffName: member.name,
    departmentId: member.departmentId,
    shiftName: member.shiftName,
    attendanceDate: date,
    checkInAt: now,
    lateArrival,
    earlyDeparture: false,
    workingMinutes: 0,
    status: lateArrival ? 'LATE' : 'PRESENT',
    method: 'QR_ID_SCAN',
  };
  scope.staffAttendance.unshift(log);
  writeStore(store);
  return log;
}

export function staffCheckOutServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  body: { staffId: string }
): StaffAttendanceLog {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const member = scope.staff.find((s) => s.id === body.staffId);
  if (!member) throw new Error('Staff profile not found.');

  const date = todayIsoDate();
  const log = scope.staffAttendance.find(
    (a) => a.staffId === member.id && a.attendanceDate === date
  );
  if (!log || !log.checkInAt) {
    throw new Error('Cannot check out before staff QR check-in.');
  }
  const now = new Date().toISOString();
  const diffMins = Math.max(1, Math.round((Date.parse(now) - Date.parse(log.checkInAt)) / 60000));
  log.checkOutAt = now;
  log.workingMinutes = diffMins;
  log.earlyDeparture = diffMins < 240;
  if (diffMins < 180) log.status = 'HALF_DAY';
  writeStore(store);
  return log;
}

// =========================================================================
// LEAVE MANAGEMENT & MULTI-STEP APPROVAL CHAIN
// =========================================================================

function calcDaysInclusive(start: string, end: string): number {
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) {
    throw new Error('Leave end date must be on or after the start date.');
  }
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export function createLeaveRequestServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  body: Record<string, any>
): LeaveRequestRecord {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const applicantType = (body.applicantType === 'STAFF' ? 'STAFF' : 'FACULTY') as 'FACULTY' | 'STAFF';
  const applicantId = String(body.applicantId || '').trim();
  const leaveType = String(body.leaveType || 'CASUAL').toUpperCase() as LeaveCategory;
  const startDate = String(body.startDate || '').trim();
  const endDate = String(body.endDate || startDate).trim();
  const reason = String(body.reason || '').trim();

  if (!applicantId || !startDate || !reason) {
    throw new Error('Applicant, dates, and leave reason are required.');
  }

  const totalDays = calcDaysInclusive(startDate, endDate);
  const fac = applicantType === 'FACULTY' ? scope.faculty.find((f) => f.id === applicantId) : undefined;
  const stf = applicantType === 'STAFF' ? scope.staff.find((s) => s.id === applicantId) : undefined;
  const applicant = fac || stf;
  if (!applicant) throw new Error('Applicant not found in Faculty/Staff directory.');

  const balance = scope.leaveBalances.find((b) => b.applicantId === applicantId);
  if (balance) {
    const avail =
      leaveType === 'CASUAL'
        ? balance.casualRemaining
        : leaveType === 'EARNED'
        ? balance.earnedRemaining
        : leaveType === 'MEDICAL'
        ? balance.medicalRemaining
        : balance.onDutyRemaining;
    if (totalDays > avail) {
      throw new Error(`Insufficient ${leaveType} balance (${avail} day(s) remaining, requested ${totalDays}).`);
    }
  }

  const now = new Date().toISOString();
  const deptId = fac ? fac.primaryDepartmentId : stf!.departmentId;
  const reqItem: LeaveRequestRecord = {
    id: `lv-${institutionId}-${Date.now()}`,
    institutionId,
    applicantId,
    applicantType,
    applicantName: applicant.name,
    employeeId: applicant.employeeId,
    departmentId: deptId,
    leaveType,
    startDate,
    endDate,
    totalDays,
    reason,
    attachmentName: body.attachmentName ? String(body.attachmentName).trim() : undefined,
    workflowStatus: 'SUBMITTED',
    createdAt: now,
    updatedAt: now,
  };

  scope.leaveRequests.unshift(reqItem);
  pushTimeline(scope, deptId, applicant.name, applicantType, 'LEAVE_SUBMITTED', `${applicant.name} applied for ${totalDays}d ${leaveType} leave (${startDate}).`);
  pushNotification(scope, 'HOD', 'LEAVE_UPDATE', 'New Leave Application', `${applicant.name} requested ${totalDays} day(s) of ${leaveType} leave.`);
  writeStore(store);
  return reqItem;
}

export function approveLeaveRequestServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  leaveId: string,
  actor: { name: string; role: string }
): LeaveRequestRecord {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const reqItem = scope.leaveRequests.find((l) => l.id === leaveId);
  if (!reqItem) throw new Error('Leave request not found.');
  if (reqItem.workflowStatus === 'REJECTED' || reqItem.workflowStatus === 'PRINCIPAL_APPROVED') {
    throw new Error(`Leave request is already finalized (${reqItem.workflowStatus}).`);
  }

  const now = new Date().toISOString();
  const role = actor.role.toUpperCase();
  const isFinalAuthority = ['SUPER_ADMIN', 'PRINCIPAL', 'MD', 'ADMIN'].includes(role);

  if (reqItem.workflowStatus === 'SUBMITTED') {
    if (isFinalAuthority) {
      // Leadership can endorse HOD step + grant final seal or step to HOD_APPROVED if explicit stage requested
      reqItem.hodReviewedBy = reqItem.hodReviewedBy || `${actor.name} (Expedited)`;
      reqItem.hodReviewedAt = reqItem.hodReviewedAt || now;
      reqItem.workflowStatus = 'PRINCIPAL_APPROVED';
      reqItem.principalReviewedBy = actor.name;
      reqItem.principalReviewedAt = now;
    } else {
      reqItem.workflowStatus = 'HOD_APPROVED';
      reqItem.hodReviewedBy = actor.name;
      reqItem.hodReviewedAt = now;
      pushNotification(scope, 'PRINCIPAL', 'LEAVE_UPDATE', 'Leave Awaiting Principal Approval', `${reqItem.applicantName}'s ${reqItem.leaveType} leave endorsed by HOD (${actor.name}).`);
    }
  } else if (reqItem.workflowStatus === 'HOD_APPROVED') {
    if (!isFinalAuthority) {
      throw new Error('Final leave approval requires Principal, MD, or Institution Admin authorization.');
    }
    reqItem.workflowStatus = 'PRINCIPAL_APPROVED';
    reqItem.principalReviewedBy = actor.name;
    reqItem.principalReviewedAt = now;
  }

  // On final approval: deduct balance + synchronize ON_LEAVE attendance records
  if (reqItem.workflowStatus === 'PRINCIPAL_APPROVED') {
    const balance = scope.leaveBalances.find((b) => b.applicantId === reqItem.applicantId);
    if (balance) {
      if (reqItem.leaveType === 'CASUAL') balance.casualRemaining = Math.max(0, balance.casualRemaining - reqItem.totalDays);
      if (reqItem.leaveType === 'EARNED') balance.earnedRemaining = Math.max(0, balance.earnedRemaining - reqItem.totalDays);
      if (reqItem.leaveType === 'MEDICAL') balance.medicalRemaining = Math.max(0, balance.medicalRemaining - reqItem.totalDays);
      if (reqItem.leaveType === 'ON_DUTY') balance.onDutyRemaining = Math.max(0, balance.onDutyRemaining - reqItem.totalDays);
    }

    // Populate ON_LEAVE daily attendance integration for the startDate
    if (reqItem.applicantType === 'FACULTY') {
      const exists = scope.facultyAttendance.some(
        (a) => a.facultyId === reqItem.applicantId && a.attendanceDate === reqItem.startDate
      );
      if (!exists) {
        scope.facultyAttendance.unshift({
          id: `fatt-lv-${reqItem.applicantId}-${reqItem.startDate}`,
          institutionId,
          facultyId: reqItem.applicantId,
          employeeId: reqItem.employeeId,
          facultyName: reqItem.applicantName,
          departmentId: reqItem.departmentId,
          attendanceDate: reqItem.startDate,
          lateArrival: false,
          earlyDeparture: false,
          workingMinutes: 0,
          status: 'ON_LEAVE',
          method: 'LEAVE_SYNC',
        });
      }
    } else {
      const member = scope.staff.find((s) => s.id === reqItem.applicantId);
      const exists = scope.staffAttendance.some(
        (a) => a.staffId === reqItem.applicantId && a.attendanceDate === reqItem.startDate
      );
      if (!exists) {
        scope.staffAttendance.unshift({
          id: `satt-lv-${reqItem.applicantId}-${reqItem.startDate}`,
          institutionId,
          staffId: reqItem.applicantId,
          employeeId: reqItem.employeeId,
          staffName: reqItem.applicantName,
          departmentId: reqItem.departmentId,
          shiftName: member?.shiftName || 'Standard Shift',
          attendanceDate: reqItem.startDate,
          lateArrival: false,
          earlyDeparture: false,
          workingMinutes: 0,
          status: 'ON_LEAVE',
          method: 'LEAVE_SYNC',
        });
      }
    }
    pushNotification(
      scope,
      reqItem.applicantType,
      'LEAVE_UPDATE',
      'Leave Approved & Attendance Synced',
      `${reqItem.applicantName}'s ${reqItem.leaveType} leave (${reqItem.startDate}) received final approval.`,
      reqItem.applicantId
    );
  }

  reqItem.updatedAt = now;
  pushTimeline(scope, reqItem.departmentId, actor.name, actor.role, `LEAVE_${reqItem.workflowStatus}`, `${reqItem.workflowStatus}: ${reqItem.applicantName} (${reqItem.leaveType} · ${reqItem.totalDays}d).`);
  writeStore(store);
  return reqItem;
}

export function rejectLeaveRequestServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  leaveId: string,
  actor: { name: string; role: string },
  rejectionReason: string
): LeaveRequestRecord {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  const reqItem = scope.leaveRequests.find((l) => l.id === leaveId);
  if (!reqItem) throw new Error('Leave request not found.');
  const reason = String(rejectionReason || '').trim();
  if (!reason) throw new Error('A rejection reason must be provided.');

  const now = new Date().toISOString();
  reqItem.workflowStatus = 'REJECTED';
  reqItem.rejectionReason = reason;
  reqItem.updatedAt = now;
  if (['SUPER_ADMIN', 'PRINCIPAL', 'MD', 'ADMIN'].includes(actor.role.toUpperCase())) {
    reqItem.principalReviewedBy = actor.name;
    reqItem.principalReviewedAt = now;
  } else {
    reqItem.hodReviewedBy = actor.name;
    reqItem.hodReviewedAt = now;
  }

  pushNotification(
    scope,
    reqItem.applicantType,
    'LEAVE_UPDATE',
    'Leave Request Declined',
    `${reqItem.leaveType} leave (${reqItem.startDate}) declined by ${actor.name}: ${reason}`,
    reqItem.applicantId
  );
  pushTimeline(scope, reqItem.departmentId, actor.name, actor.role, 'LEAVE_REJECTED', `Rejected ${reqItem.applicantName}'s leave (${reason}).`);
  writeStore(store);
  return reqItem;
}

export function markFacultyOsNotificationsReadServer(
  institutionId: string,
  environment: FacultyOsEnvironment
): FacultyOsNotification[] {
  const { store, scope } = getOrCreateScope(institutionId, environment);
  scope.notifications.forEach((n) => {
    n.read = true;
  });
  writeStore(store);
  return scope.notifications;
}

// =========================================================================
// ROLE-SPECIFIC ANALYTICS & FILTERED REPORTS
// =========================================================================

export function buildFacultyOsReportsServer(
  institutionId: string,
  environment: FacultyOsEnvironment,
  kind: 'institution' | 'department' | 'faculty' | 'student' | 'attendance',
  filters?: {
    startDate?: string;
    endDate?: string;
    departmentId?: string;
    semester?: string;
    facultyId?: string;
    studentId?: string;
  }
) {
  const { scope } = getOrCreateScope(institutionId, environment);
  const inDateRange = (d: string) => {
    if (filters?.startDate && d < filters.startDate) return false;
    if (filters?.endDate && d > filters.endDate) return false;
    return true;
  };

  const filteredRecords = scope.attendanceRecords.filter((r) => {
    if (!inDateRange(r.sessionDate)) return false;
    if (filters?.departmentId && r.departmentId !== filters.departmentId) return false;
    if (filters?.semester && r.semester !== filters.semester) return false;
    if (filters?.studentId && r.studentId !== filters.studentId) return false;
    return true;
  });

  const filteredFacultyLogs = scope.facultyAttendance.filter((f) => {
    if (!inDateRange(f.attendanceDate)) return false;
    if (filters?.departmentId && f.departmentId !== filters.departmentId) return false;
    if (filters?.facultyId && f.facultyId !== filters.facultyId) return false;
    return true;
  });

  const filteredStaffLogs = scope.staffAttendance.filter((s) => {
    if (!inDateRange(s.attendanceDate)) return false;
    if (filters?.departmentId && s.departmentId !== filters.departmentId) return false;
    return true;
  });

  const presentTotal = filteredRecords.filter((r) => r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'ON_DUTY').length;
  const studentAttendanceRate =
    filteredRecords.length > 0 ? Math.round((presentTotal / filteredRecords.length) * 100) : 100;

  const facultyPresentTotal = filteredFacultyLogs.filter((f) => f.status === 'PRESENT' || f.status === 'LATE').length;
  const facultyPresenceRate =
    filteredFacultyLogs.length > 0 ? Math.round((facultyPresentTotal / filteredFacultyLogs.length) * 100) : 100;

  const workloads = computeWorkloads(scope).filter((w) =>
    (!filters?.departmentId || w.departmentId === filters.departmentId) &&
    (!filters?.facultyId || w.facultyId === filters.facultyId)
  );
  const studentSummaries = computeStudentSummaries(scope).filter((s) =>
    (!filters?.departmentId || s.departmentId === filters.departmentId) &&
    (!filters?.semester || s.semester === filters.semester) &&
    (!filters?.studentId || s.studentId === filters.studentId)
  );

  return {
    reportType: kind,
    generatedAt: new Date().toISOString(),
    institutionId,
    environment,
    kpis: {
      totalDepartments: scope.departments.length,
      activeFacultyCount: scope.faculty.filter((f) => f.employmentStatus === 'ACTIVE').length,
      activeStaffCount: scope.staff.filter((s) => s.employmentStatus === 'ACTIVE').length,
      totalSessionsConducted: scope.sessions.length,
      studentAttendanceRate,
      facultyPresenceRate,
      shortageStudentsCount: studentSummaries.filter((s) => s.shortageRisk).length,
      pendingLeavesCount: scope.leaveRequests.filter((l) => l.workflowStatus === 'SUBMITTED' || l.workflowStatus === 'HOD_APPROVED').length,
      pendingCorrectionsCount: scope.corrections.filter((c) => c.correctionStatus === 'PENDING').length,
    },
    workloads,
    studentSummaries,
    attendanceRecords: filteredRecords,
    facultyAttendance: filteredFacultyLogs,
    staffAttendance: filteredStaffLogs,
  };
}
