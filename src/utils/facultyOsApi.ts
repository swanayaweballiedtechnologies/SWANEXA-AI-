/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAuthToken } from './authSession';
import type {
  AttendanceCorrectionRecord,
  AttendanceMarkStatus,
  ClassroomAttendanceSession,
  FacultyAttendanceLog,
  FacultyMember,
  FacultyOsDepartment,
  FacultyOsEnvironment,
  FacultyOsNotification,
  FacultyOsWorkspacePayload,
  LeaveRequestRecord,
  NonTeachingStaffMember,
  StaffAttendanceLog,
  StudentAttendanceEntry,
  TimetablePeriod,
} from '../types/facultyOs';

async function apiJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

function buildScopeParams(institutionId: string, environment: FacultyOsEnvironment): string {
  return `institutionId=${encodeURIComponent(institutionId)}&environment=${encodeURIComponent(environment)}`;
}

export async function fetchFacultyOsWorkspace(
  institutionId: string,
  environment: FacultyOsEnvironment
): Promise<FacultyOsWorkspacePayload> {
  const data = await apiJson<{ ok: true; workspace: FacultyOsWorkspacePayload }>(
    `/api/facultyos/workspace?${buildScopeParams(institutionId, environment)}`
  );
  return data.workspace;
}

export async function createFacultyOsDepartment(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: Record<string, any>
): Promise<FacultyOsDepartment> {
  const data = await apiJson<{ ok: true; department: FacultyOsDepartment }>('/api/departments', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.department;
}

export async function updateFacultyOsDepartment(
  institutionId: string,
  environment: FacultyOsEnvironment,
  deptId: string,
  payload: Record<string, any>
): Promise<FacultyOsDepartment> {
  const data = await apiJson<{ ok: true; department: FacultyOsDepartment }>(`/api/departments/${encodeURIComponent(deptId)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.department;
}

export async function createFacultyOsMember(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: Record<string, any>
): Promise<FacultyMember> {
  const data = await apiJson<{ ok: true; faculty: FacultyMember }>('/api/faculty', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.faculty;
}

export async function updateFacultyOsMember(
  institutionId: string,
  environment: FacultyOsEnvironment,
  facultyId: string,
  payload: Record<string, any>
): Promise<FacultyMember> {
  const data = await apiJson<{ ok: true; faculty: FacultyMember }>(`/api/faculty/${encodeURIComponent(facultyId)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.faculty;
}

export async function createFacultyOsStaff(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: Record<string, any>
): Promise<NonTeachingStaffMember> {
  const data = await apiJson<{ ok: true; staff: NonTeachingStaffMember }>('/api/facultyos/staff', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.staff;
}

export async function updateFacultyOsStaff(
  institutionId: string,
  environment: FacultyOsEnvironment,
  staffId: string,
  payload: Record<string, any>
): Promise<NonTeachingStaffMember> {
  const data = await apiJson<{ ok: true; staff: NonTeachingStaffMember }>(`/api/facultyos/staff/${encodeURIComponent(staffId)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.staff;
}

export async function createFacultyOsTimetablePeriod(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: Record<string, any>
): Promise<TimetablePeriod> {
  const data = await apiJson<{ ok: true; period: TimetablePeriod }>('/api/timetable', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.period;
}

export async function updateFacultyOsTimetablePeriod(
  institutionId: string,
  environment: FacultyOsEnvironment,
  periodId: string,
  payload: Record<string, any>
): Promise<TimetablePeriod> {
  const data = await apiJson<{ ok: true; period: TimetablePeriod }>(`/api/timetable/${encodeURIComponent(periodId)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.period;
}

export async function createQrAttendanceSession(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: Record<string, any>
): Promise<ClassroomAttendanceSession> {
  const data = await apiJson<{ ok: true; session: ClassroomAttendanceSession }>('/api/attendance/sessions', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.session;
}

export async function rotateQrAttendanceSessionToken(
  institutionId: string,
  environment: FacultyOsEnvironment,
  sessionId: string
): Promise<ClassroomAttendanceSession> {
  const data = await apiJson<{ ok: true; session: ClassroomAttendanceSession }>(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/qr`,
    {
      method: 'POST',
      body: JSON.stringify({ institutionId, environment }),
    }
  );
  return data.session;
}

export async function scanQrAttendanceToken(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: { tokenString: string; studentId?: string; registerNumber?: string; studentName?: string }
): Promise<{ record: StudentAttendanceEntry }> {
  return apiJson<{ ok: true; record: StudentAttendanceEntry }>('/api/attendance/scan', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
}

export async function markManualStudentAttendance(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: { sessionId: string; studentId: string; status: AttendanceMarkStatus; reason?: string }
): Promise<StudentAttendanceEntry> {
  const data = await apiJson<{ ok: true; record: StudentAttendanceEntry }>('/api/attendance/manual', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.record;
}

export async function closeQrAttendanceSession(
  institutionId: string,
  environment: FacultyOsEnvironment,
  sessionId: string,
  autoMarkAbsent = true
): Promise<{ session: ClassroomAttendanceSession; autoMarkedAbsentCount: number }> {
  return apiJson<{ ok: true; session: ClassroomAttendanceSession; autoMarkedAbsentCount: number }>(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/close`,
    {
      method: 'POST',
      body: JSON.stringify({ institutionId, environment, autoMarkAbsent }),
    }
  );
}

export async function requestAttendanceCorrection(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: { attendanceRecordId: string; correctedStatus: AttendanceMarkStatus; reason: string }
): Promise<AttendanceCorrectionRecord> {
  const data = await apiJson<{ ok: true; correction: AttendanceCorrectionRecord }>('/api/attendance/corrections', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.correction;
}

export async function reviewAttendanceCorrection(
  institutionId: string,
  environment: FacultyOsEnvironment,
  correctionId: string,
  decision: 'APPROVED' | 'REJECTED'
): Promise<AttendanceCorrectionRecord> {
  const data = await apiJson<{ ok: true; correction: AttendanceCorrectionRecord }>(
    `/api/attendance/corrections/${encodeURIComponent(correctionId)}/review`,
    {
      method: 'PUT',
      body: JSON.stringify({ institutionId, environment, decision }),
    }
  );
  return data.correction;
}

export async function checkInFacultyQr(
  institutionId: string,
  environment: FacultyOsEnvironment,
  facultyId: string
): Promise<FacultyAttendanceLog> {
  const data = await apiJson<{ ok: true; log: FacultyAttendanceLog }>('/api/faculty-attendance/check-in', {
    method: 'POST',
    body: JSON.stringify({ institutionId, environment, facultyId }),
  });
  return data.log;
}

export async function checkOutFacultyQr(
  institutionId: string,
  environment: FacultyOsEnvironment,
  facultyId: string
): Promise<FacultyAttendanceLog> {
  const data = await apiJson<{ ok: true; log: FacultyAttendanceLog }>('/api/faculty-attendance/check-out', {
    method: 'POST',
    body: JSON.stringify({ institutionId, environment, facultyId }),
  });
  return data.log;
}

export async function checkInStaffQr(
  institutionId: string,
  environment: FacultyOsEnvironment,
  staffId: string
): Promise<StaffAttendanceLog> {
  const data = await apiJson<{ ok: true; log: StaffAttendanceLog }>('/api/staff-attendance/check-in', {
    method: 'POST',
    body: JSON.stringify({ institutionId, environment, staffId }),
  });
  return data.log;
}

export async function checkOutStaffQr(
  institutionId: string,
  environment: FacultyOsEnvironment,
  staffId: string
): Promise<StaffAttendanceLog> {
  const data = await apiJson<{ ok: true; log: StaffAttendanceLog }>('/api/staff-attendance/check-out', {
    method: 'POST',
    body: JSON.stringify({ institutionId, environment, staffId }),
  });
  return data.log;
}

export async function submitFacultyOsLeave(
  institutionId: string,
  environment: FacultyOsEnvironment,
  payload: Record<string, any>
): Promise<LeaveRequestRecord> {
  const data = await apiJson<{ ok: true; leaveRequest: LeaveRequestRecord }>('/api/leaves', {
    method: 'POST',
    body: JSON.stringify({ ...payload, institutionId, environment }),
  });
  return data.leaveRequest;
}

export async function approveFacultyOsLeave(
  institutionId: string,
  environment: FacultyOsEnvironment,
  leaveId: string
): Promise<LeaveRequestRecord> {
  const data = await apiJson<{ ok: true; leaveRequest: LeaveRequestRecord }>(`/api/leaves/${encodeURIComponent(leaveId)}/approve`, {
    method: 'PUT',
    body: JSON.stringify({ institutionId, environment }),
  });
  return data.leaveRequest;
}

export async function rejectFacultyOsLeave(
  institutionId: string,
  environment: FacultyOsEnvironment,
  leaveId: string,
  rejectionReason: string
): Promise<LeaveRequestRecord> {
  const data = await apiJson<{ ok: true; leaveRequest: LeaveRequestRecord }>(`/api/leaves/${encodeURIComponent(leaveId)}/reject`, {
    method: 'PUT',
    body: JSON.stringify({ institutionId, environment, rejectionReason }),
  });
  return data.leaveRequest;
}

export async function markFacultyOsNotificationsRead(
  institutionId: string,
  environment: FacultyOsEnvironment
): Promise<FacultyOsNotification[]> {
  const data = await apiJson<{ ok: true; notifications: FacultyOsNotification[] }>('/api/facultyos/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ institutionId, environment }),
  });
  return data.notifications;
}

export async function fetchFacultyOsReport(
  institutionId: string,
  environment: FacultyOsEnvironment,
  kind: 'institution' | 'department' | 'faculty' | 'student',
  filters: {
    startDate?: string;
    endDate?: string;
    departmentId?: string;
    semester?: string;
    facultyId?: string;
    studentId?: string;
  }
): Promise<any> {
  const qs = new URLSearchParams({
    institutionId,
    environment,
    ...(filters.startDate ? { startDate: filters.startDate } : {}),
    ...(filters.endDate ? { endDate: filters.endDate } : {}),
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.semester ? { semester: filters.semester } : {}),
    ...(filters.facultyId ? { facultyId: filters.facultyId } : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
  });
  const data = await apiJson<{ ok: true; report: any }>(`/api/reports/${kind}?${qs.toString()}`);
  return data.report;
}
