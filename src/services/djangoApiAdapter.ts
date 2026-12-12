/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAuthToken, getSuperAdminToken } from '../utils/authSession';

export type ApiBackendMode = 'express' | 'django';

export interface DjangoModuleDescriptor {
  id: string;
  app: string;
  title: string;
  apiPrefix: string;
  models: string[];
  roles: string[];
  asyncTasks: string[];
}

export const DJANGO_MODULES_CATALOG: DjangoModuleDescriptor[] = [
  {
    id: 'tenancy',
    app: 'apps.tenancy',
    title: 'Multi-Institution Tenancy & SaaS Licensing',
    apiPrefix: '/api/v1/tenancy/',
    models: ['Institution', 'Campus', 'TrialRequest', 'QuoteEnquiry', 'BaseTenantModel'],
    roles: ['SUPER_ADMIN', 'ADMIN', 'PRINCIPAL', 'MD'],
    asyncTasks: ['Tenant provisioning audit'],
  },
  {
    id: 'accounts',
    app: 'apps.accounts',
    title: '21-Role RBAC Auth & Legacy Scrypt Compatibility',
    apiPrefix: '/api/v1/accounts/',
    models: ['SwanexaUser', 'SwanexaScryptPasswordHasher', 'TenantScopedViewSetMixin'],
    roles: ['ALL 21 ROLES'],
    asyncTasks: ['Verification & password reset mailers'],
  },
  {
    id: 'academics',
    app: 'apps.academics',
    title: 'Departments, Courses, Clash-Free Timetable & Certificates',
    apiPrefix: '/api/v1/academics/',
    models: ['Department', 'AcademicProgramme', 'AcademicCourse', 'Semester', 'Subject', 'Batch', 'Classroom', 'TimetableEntry', 'CalendarEvent', 'CertificateRequest'],
    roles: ['ADMIN', 'ACADEMIC_ADMIN', 'HOD', 'PRINCIPAL', 'STUDENT'],
    asyncTasks: ['Timetable conflict guard'],
  },
  {
    id: 'facultyos',
    app: 'apps.facultyos',
    title: 'FacultyOS: Faculty, Staff, Workload & Leave Workflows',
    apiPrefix: '/api/v1/facultyos/',
    models: ['FacultyProfile', 'StaffProfile', 'StaffAttendanceLog', 'LeaveRequest'],
    roles: ['ADMIN', 'PRINCIPAL', 'HOD', 'INSTRUCTOR', 'OFFICE_STAFF'],
    asyncTasks: ['Two-stage HOD -> Principal approval'],
  },
  {
    id: 'attendance',
    app: 'apps.attendance',
    title: 'Rotating Nonce QR Attendance & Shortage Analytics',
    apiPrefix: '/api/v1/attendance/',
    models: ['AttendanceSession', 'AttendanceRecord', 'AttendanceCorrectionRequest'],
    roles: ['INSTRUCTOR', 'HOD', 'ADMIN', 'STUDENT'],
    asyncTasks: ['purge_expired_qr_tokens'],
  },
  {
    id: 'fees',
    app: 'apps.fees',
    title: 'Fees Collection, Reconciliation, PDF Receipts & Condonation',
    apiPrefix: '/api/v1/fees/',
    models: ['FeeStructure', 'FeeInvoice', 'FeePayment', 'CondonationPolicy', 'CondonationRequest'],
    roles: ['FINANCE', 'ADMIN', 'PRINCIPAL', 'STUDENT', 'PARENT'],
    asyncTasks: ['reconcile_overdue_invoices', 'ReportLab PDF receipt'],
  },
  {
    id: 'examinations',
    app: 'apps.examinations',
    title: 'Examination Control, Centre Portal, Seat Allocation & Marks',
    apiPrefix: '/api/v1/examinations/',
    models: ['ExaminationCentre', 'ExaminationSession', 'ExaminationRoom', 'SeatAllocation', 'MarksEntry', 'RevaluationRequest'],
    roles: ['EXAM_CONTROLLER', 'ADMIN', 'PRINCIPAL', 'STUDENT'],
    asyncTasks: ['Auto-grid allocator & PDF Hall Tickets'],
  },
  {
    id: 'lms',
    app: 'apps.lms',
    title: 'LMS Courses, Syllabi, Assignments & Rubric Grading',
    apiPrefix: '/api/v1/lms/',
    models: ['LmsCourse', 'LmsAssignment', 'LmsSubmission'],
    roles: ['COURSE_DIRECTOR', 'INSTRUCTOR', 'TRAINER', 'TUTOR', 'STUDENT'],
    asyncTasks: ['Submission grading ledger'],
  },
  {
    id: 'campus',
    app: 'apps.campus',
    title: 'Campus Graph Navigation (Dijkstra) & Institutional Events',
    apiPrefix: '/api/v1/campus/',
    models: ['CampusNavNode', 'CampusNavEdge', 'InstitutionalEvent'],
    roles: ['ALL ROLES', 'EVENT_COORDINATOR'],
    asyncTasks: ['Shortest-path routing & QR anchor lookup'],
  },
  {
    id: 'ai_analytics',
    app: 'apps.ai_analytics',
    title: 'Executive KPI Aggregation & Server-Side Gemini Insights',
    apiPrefix: '/api/v1/ai-analytics/',
    models: ['InstitutionalKpiDashboardView', 'AiInsightProxyView'],
    roles: ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'FINANCE'],
    asyncTasks: ['refresh_institutional_kpi_snapshots'],
  },
  {
    id: 'audit_ops',
    app: 'apps.audit_ops',
    title: 'Immutable Security Audit Logs & PostgreSQL Backups',
    apiPrefix: '/api/v1/audit-ops/',
    models: ['AuditLog', 'DatabaseBackupRecord'],
    roles: ['SUPER_ADMIN', 'ADMIN', 'PRINCIPAL', 'MD'],
    asyncTasks: ['run_scheduled_backup_manifest', 'migrate_from_legacy'],
  },
];

export const LEGACY_TO_DJANGO_ROUTE_MAP: Record<string, string> = {
  '/api/auth/login': '/api/v1/accounts/login/',
  '/api/auth/register': '/api/v1/accounts/register/',
  '/api/auth/me': '/api/v1/accounts/me/',
  '/api/auth/logout': '/api/v1/accounts/logout/',
  '/api/auth/change-password': '/api/v1/accounts/change-password/',
  '/api/saas/tenants': '/api/v1/tenancy/public-institutions/',
  '/api/saas/packages': '/api/v1/tenancy/packages/',
  '/api/facultyos/workspace': '/api/v1/facultyos/faculty/',
  '/api/facultyos/attendance/sessions': '/api/v1/attendance/sessions/',
  '/api/fees/overview': '/api/v1/fees/invoices/financial-summary/',
  '/api/erp/exam-centres': '/api/v1/examinations/centres/',
  '/api/erp/seat-allocations': '/api/v1/examinations/seats/',
  '/api/erp/campus-route': '/api/v1/campus/route/',
  '/api/ai/analytics': '/api/v1/ai-analytics/insights/',
};

export function getConfiguredDjangoBaseUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_DJANGO_API_URL
      ? String((import.meta as any).env.VITE_DJANGO_API_URL).trim()
      : '';
  return envUrl.replace(/\/+$/, '');
}

export function getActiveBackendMode(): ApiBackendMode {
  const mode =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BACKEND_MODE
      ? String((import.meta as any).env.VITE_API_BACKEND_MODE).toLowerCase()
      : 'express';
  return mode === 'django' && Boolean(getConfiguredDjangoBaseUrl()) ? 'django' : 'express';
}

export function resolveBackendEndpoint(expressPath: string, baseOverride?: string): string {
  const cleanOverride = (baseOverride || '').trim().replace(/\/+$/, '');
  const djangoBase = cleanOverride || getConfiguredDjangoBaseUrl();
  if (!djangoBase) return expressPath;
  const mapped = LEGACY_TO_DJANGO_ROUTE_MAP[expressPath] || expressPath;
  return `${djangoBase}${mapped}`;
}

export async function requestDjangoEndpoint<T = unknown>(
  djangoPath: string,
  options: {
    baseUrl?: string;
    method?: string;
    tenantId?: string;
    body?: unknown;
    useSuperAdminToken?: boolean;
  } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string; latencyMs: number }> {
  const base = (options.baseUrl || getConfiguredDjangoBaseUrl()).trim().replace(/\/+$/, '');
  if (!base) {
    return {
      ok: false,
      status: 0,
      error: 'No Django base URL configured. Set VITE_DJANGO_API_URL or provide a target URL.',
      latencyMs: 0,
    };
  }
  const token = options.useSuperAdminToken ? getSuperAdminToken() || getAuthToken() : getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.tenantId) headers['X-Tenant-ID'] = options.tenantId;

  const startedAt = performance.now();
  try {
    const res = await fetch(`${base}${djangoPath}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    const json = await res.json().catch(() => undefined);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: json as T,
        error: (json as any)?.error || `HTTP ${res.status}`,
        latencyMs,
      };
    }
    return { ok: true, status: res.status, data: json as T, latencyMs };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: err?.message || 'Unable to reach Django backend URL.',
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }
}
