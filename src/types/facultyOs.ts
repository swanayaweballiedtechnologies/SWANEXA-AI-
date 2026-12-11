/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FacultyOsEnvironment = 'DEMO' | 'PRODUCTION';

export type EmploymentStatus = 'ACTIVE' | 'ON_LEAVE' | 'TRANSFERRED' | 'DEACTIVATED';

export type DayOfWeekCode = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT';

export type AttendanceMarkStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'ON_DUTY' | 'ON_LEAVE';

export type LeaveCategory = 'CASUAL' | 'EARNED' | 'MEDICAL' | 'ON_DUTY';

export type LeaveWorkflowStatus =
  | 'SUBMITTED'
  | 'HOD_APPROVED'
  | 'PRINCIPAL_APPROVED'
  | 'REJECTED';

export interface FacultyOsDepartment {
  id: string;
  institutionId: string;
  campusName: string;
  code: string;
  name: string;
  hodFacultyId?: string;
  hodName?: string;
  programmes: string[];
  classroomsCount: number;
  announcements: string[];
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface FacultyDocumentRef {
  id: string;
  title: string;
  category: 'QUALIFICATION' | 'ID_PROOF' | 'APPOINTMENT' | 'OTHER';
  fileName: string;
  uploadedAt: string;
}

export interface FacultyMember {
  id: string;
  institutionId: string;
  employeeId: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  qualification: string;
  specialisation: string;
  experienceYears: number;
  primaryDepartmentId: string;
  secondaryDepartmentIds: string[];
  campusName: string;
  subjectsAssigned: string[];
  weeklyTargetHours: number;
  employmentStatus: EmploymentStatus;
  joiningDate: string;
  qrBadgeCode: string;
  documents: FacultyDocumentRef[];
  createdAt: string;
  updatedAt: string;
}

export interface NonTeachingStaffMember {
  id: string;
  institutionId: string;
  employeeId: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  departmentId: string;
  campusName: string;
  shiftName: string;
  shiftStart: string;
  shiftEnd: string;
  employmentStatus: EmploymentStatus;
  joiningDate: string;
  qrBadgeCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface FacultyOsClassroom {
  id: string;
  institutionId: string;
  campusName: string;
  roomCode: string;
  roomName: string;
  departmentId?: string;
  capacity: number;
  roomType: 'LECTURE_HALL' | 'LAB' | 'STUDIO' | 'SEMINAR_ROOM';
}

export interface FacultyOsSubject {
  id: string;
  institutionId: string;
  departmentId: string;
  programme: string;
  semester: string;
  subjectCode: string;
  subjectName: string;
  facultyId: string;
  weeklyHours: number;
}

export interface TimetablePeriod {
  id: string;
  institutionId: string;
  departmentId: string;
  academicYear: string;
  programme: string;
  semester: string;
  sectionName: string;
  dayOfWeek: DayOfWeekCode;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectCode: string;
  subjectName: string;
  facultyId: string;
  substituteFacultyId?: string;
  classroomId: string;
  periodStatus: 'SCHEDULED' | 'SUBSTITUTED' | 'CANCELLED';
  remarks?: string;
  updatedAt: string;
}

export interface FacultyWorkloadSummary {
  facultyId: string;
  employeeId: string;
  facultyName: string;
  designation: string;
  departmentId: string;
  departmentCode: string;
  assignedHours: number;
  targetHours: number;
  substitutedHours: number;
  utilizationPercent: number;
  subjectsCount: number;
  loadBand: 'BALANCED' | 'UNDER_UTILIZED' | 'OVERLOADED';
}

export interface ActiveQrToken {
  id: string;
  sessionId: string;
  nonce: string;
  tokenString: string;
  issuedAt: string;
  expiresAt: string;
  windowSeconds: number;
}

export interface ClassroomAttendanceSession {
  id: string;
  institutionId: string;
  departmentId: string;
  facultyId: string;
  facultyName: string;
  timetablePeriodId?: string;
  programme: string;
  semester: string;
  sectionName: string;
  subjectCode: string;
  subjectName: string;
  sessionDate: string;
  periodLabel: string;
  locationNote?: string;
  qrWindowSeconds: number;
  status: 'OPEN' | 'CLOSED';
  activeQrToken?: ActiveQrToken;
  openedAt: string;
  closedAt?: string;
}

export interface StudentAttendanceEntry {
  id: string;
  institutionId: string;
  sessionId: string;
  studentId: string;
  registerNumber: string;
  studentName: string;
  departmentId: string;
  subjectCode: string;
  subjectName: string;
  semester: string;
  sessionDate: string;
  status: AttendanceMarkStatus;
  verificationMethod: 'QR_SCAN' | 'MANUAL' | 'LEAVE_SYNC';
  scannedNonce?: string;
  markedBy: string;
  markedAt: string;
  correctionCount: number;
  latestOriginalStatus?: AttendanceMarkStatus;
}

export interface AttendanceCorrectionRecord {
  id: string;
  institutionId: string;
  attendanceRecordId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  registerNumber: string;
  subjectName: string;
  originalStatus: AttendanceMarkStatus;
  correctedStatus: AttendanceMarkStatus;
  reason: string;
  requestedBy: string;
  requestedByRole: string;
  correctionStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface FacultyAttendanceLog {
  id: string;
  institutionId: string;
  facultyId: string;
  employeeId: string;
  facultyName: string;
  departmentId: string;
  attendanceDate: string;
  checkInAt?: string;
  checkOutAt?: string;
  lateArrival: boolean;
  earlyDeparture: boolean;
  workingMinutes: number;
  status: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT';
  method: 'QR_ID_SCAN' | 'ADMIN_MANUAL' | 'LEAVE_SYNC';
  correctionNote?: string;
}

export interface StaffAttendanceLog {
  id: string;
  institutionId: string;
  staffId: string;
  employeeId: string;
  staffName: string;
  departmentId: string;
  shiftName: string;
  attendanceDate: string;
  checkInAt?: string;
  checkOutAt?: string;
  lateArrival: boolean;
  earlyDeparture: boolean;
  workingMinutes: number;
  status: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT';
  method: 'QR_ID_SCAN' | 'ADMIN_MANUAL' | 'LEAVE_SYNC';
}

export interface LeaveBalance {
  applicantId: string;
  applicantType: 'FACULTY' | 'STAFF';
  academicYear: string;
  casualRemaining: number;
  earnedRemaining: number;
  medicalRemaining: number;
  onDutyRemaining: number;
}

export interface LeaveRequestRecord {
  id: string;
  institutionId: string;
  applicantId: string;
  applicantType: 'FACULTY' | 'STAFF';
  applicantName: string;
  employeeId: string;
  departmentId: string;
  leaveType: LeaveCategory;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  attachmentName?: string;
  workflowStatus: LeaveWorkflowStatus;
  hodReviewedBy?: string;
  hodReviewedAt?: string;
  principalReviewedBy?: string;
  principalReviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FacultyOsStudentRosterItem {
  id: string;
  registerNumber: string;
  name: string;
  departmentId: string;
  programme: string;
  semester: string;
  sectionName: string;
  qrIdCode: string;
  email: string;
}

export interface FacultyOsNotification {
  id: string;
  institutionId: string;
  recipientRole: string;
  recipientId?: string;
  category:
    | 'ATTENDANCE_SESSION'
    | 'SHORTAGE_ALERT'
    | 'ABSENCE_NOTICE'
    | 'LEAVE_UPDATE'
    | 'TIMETABLE_CHANGE'
    | 'DEPT_ANNOUNCEMENT';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface DepartmentTimelineEvent {
  id: string;
  institutionId: string;
  departmentId: string;
  actorName: string;
  actorRole: string;
  eventType: string;
  summary: string;
  timestamp: string;
}

export interface StudentAttendanceSummary {
  studentId: string;
  registerNumber: string;
  studentName: string;
  departmentId: string;
  semester: string;
  totalSessions: number;
  presentSessions: number;
  lateSessions: number;
  absentSessions: number;
  attendancePercent: number;
  shortageRisk: boolean;
  subjectBreakdown: {
    subjectCode: string;
    subjectName: string;
    total: number;
    attended: number;
    percent: number;
  }[];
}

export interface FacultyOsWorkspacePayload {
  institutionId: string;
  environment: FacultyOsEnvironment;
  academicYear: string;
  departments: FacultyOsDepartment[];
  faculty: FacultyMember[];
  staff: NonTeachingStaffMember[];
  classrooms: FacultyOsClassroom[];
  subjects: FacultyOsSubject[];
  timetablePeriods: TimetablePeriod[];
  workloads: FacultyWorkloadSummary[];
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
  studentSummaries: StudentAttendanceSummary[];
}
