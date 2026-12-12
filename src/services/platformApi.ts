/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAuthHeaders, getAuthToken } from '../utils/authSession';

export interface V1CourseConfig {
  courseId: string;
  registrationOpen: boolean;
  allowFormEditing: boolean;
  preventDuplicates: boolean;
  requireDocumentUpload: boolean;
  maxFileSizeMb: number;
  allowedFileTypes: string[];
  autoNotifyAdmin: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface V1Course {
  id: string;
  code: string;
  title: string;
  name?: string;
  description: string;
  category: string;
  level: string;
  duration: string;
  mode: string;
  fee: number;
  feeInr?: number;
  eligibility: string;
  coordinator: string;
  department: string;
  thumbnailUrl?: string;
  isActive: boolean;
  status?: 'ACTIVE' | 'ARCHIVED';
  learningObjectives: string[];
  careerOutcomes: string[];
  formFieldCount?: number;
  applicationCount?: number;
  config?: V1CourseConfig;
  createdAt?: string;
  updatedAt?: string;
}

export interface V1FormTemplate {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  successMessage: string;
  version: number;
  isActive: boolean;
  updatedAt?: string;
}

export interface V1FormField {
  id: string;
  templateId?: string;
  courseId: string;
  fieldKey: string;
  label: string;
  section: string;
  fieldType: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'date' | 'checkbox' | 'file' | 'number';
  placeholder?: string;
  helpText?: string;
  isRequired: boolean;
  isSystem: boolean;
  sortOrder: number;
  options: string[];
  validationRules: Record<string, any>;
}

export interface V1Document {
  id: string;
  applicationId?: string;
  courseId?: string;
  userId?: string;
  documentType: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  status: 'UPLOADED' | 'VERIFIED' | 'REJECTED';
  reviewNotes?: string;
  createdAt: string;
}

export interface V1Application {
  id: string;
  referenceNumber: string;
  courseId: string;
  courseCode?: string;
  courseTitle: string;
  templateId?: string;
  templateVersion?: number;
  userId?: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED';
  reviewerId?: string;
  reviewerName?: string;
  reviewRemarks?: string;
  allowEditOverride?: boolean;
  answers: Record<string, any>;
  documents: V1Document[];
  submittedAt: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface V1Notification {
  id: string;
  userId: string;
  recipientRole: string;
  title: string;
  message: string;
  category: string;
  eventType: string;
  referenceId?: string;
  isRead: boolean;
  createdAt: string;
  readAt?: string;
}

export interface V1AuditLog {
  id: string;
  event: string;
  actorId: string;
  actorRole: string;
  tenantId?: string;
  resourceType?: string;
  resourceId?: string;
  ipAddress?: string;
  details: Record<string, any>;
  createdAt: string;
}

export interface V1User {
  id: string;
  username: string;
  email: string;
  name: string;
  role: string;
  tenantId?: string;
  phone?: string;
  department?: string;
  preferredCourseId?: string;
  status: 'ACTIVE' | 'INACTIVE';
  isDemo?: boolean;
  isVerified?: boolean;
  createdAt?: string;
}

export interface V1ReportsSummary {
  totalCourses: number;
  totalApplications: number;
  totalDocuments: number;
  totalUsers: number;
  applicationsByStatus: Record<string, number>;
  applicationsByCourse: Array<{
    courseId: string;
    courseCode: string;
    courseTitle: string;
    count: number;
  }>;
  generatedAt: string;
}

async function apiRequest<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...getAuthHeaders(),
    ...(init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {}),
  };
  const res = await fetch(`/api/v1${path}`, { ...init, headers });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err: any = new Error(json?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json as T;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const platformApi = {
  // Courses & Dynamic Form Schemas
  async listCourses(params?: { q?: string; category?: string; level?: string; includeInactive?: boolean; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params?.level && params.level !== 'ALL') qs.set('level', params.level);
    if (params?.includeInactive) qs.set('includeInactive', 'true');
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return apiRequest<{ ok: boolean; items: V1Course[]; meta: { page: number; limit: number; total: number } }>(
      `/courses${qs.toString() ? `?${qs.toString()}` : ''}`
    );
  },

  async getCourseForm(courseId: string) {
    return apiRequest<{
      ok: boolean;
      course: V1Course;
      template: V1FormTemplate | null;
      fields: V1FormField[];
      config: V1CourseConfig | null;
    }>(`/courses/${encodeURIComponent(courseId)}/form`);
  },

  async createCourse(payload: Partial<V1Course>) {
    return apiRequest<{ ok: boolean; course: V1Course }>('/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateCourse(courseId: string, payload: Partial<V1Course>) {
    return apiRequest<{ ok: boolean; course: V1Course }>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async archiveCourse(courseId: string) {
    return apiRequest<{ ok: boolean }>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
    });
  },

  async updateCourseConfig(courseId: string, config: Partial<V1CourseConfig>) {
    return apiRequest<{ ok: boolean; config: V1CourseConfig }>(`/courses/${encodeURIComponent(courseId)}/config`, {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  async saveCourseFormSchema(
    courseId: string,
    payload: { title?: string; instructions?: string; successMessage?: string; isActive?: boolean; fields: Partial<V1FormField>[] }
  ) {
    return apiRequest<{ ok: boolean; template: V1FormTemplate; fields: V1FormField[] }>(
      `/forms/${encodeURIComponent(courseId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  async addCourseFormField(courseId: string, field: Partial<V1FormField>) {
    return apiRequest<{ ok: boolean; field: V1FormField }>(`/forms/${encodeURIComponent(courseId)}/fields`, {
      method: 'POST',
      body: JSON.stringify(field),
    });
  },

  async deleteCourseFormField(courseId: string, fieldId: string) {
    return apiRequest<{ ok: boolean }>(
      `/forms/${encodeURIComponent(courseId)}/fields/${encodeURIComponent(fieldId)}`,
      { method: 'DELETE' }
    );
  },

  // Applications
  async submitApplication(payload: {
    courseId: string;
    applicantName?: string;
    applicantEmail?: string;
    applicantPhone?: string;
    answers: Record<string, any>;
    documentIds?: string[];
  }) {
    return apiRequest<{ ok: boolean; application: V1Application }>('/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async listApplications(params?: { courseId?: string; status?: string; q?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.courseId && params.courseId !== 'ALL') qs.set('courseId', params.courseId);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.q) qs.set('q', params.q);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return apiRequest<{ ok: boolean; items: V1Application[]; meta: { page: number; limit: number; total: number } }>(
      `/applications${qs.toString() ? `?${qs.toString()}` : ''}`
    );
  },

  async updateOwnApplication(applicationId: string, answers: Record<string, any>) {
    return apiRequest<{ ok: boolean; updatedAt: string }>(`/applications/${encodeURIComponent(applicationId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ answers }),
    });
  },

  async reviewApplication(applicationId: string, status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED', remarks: string) {
    return apiRequest<{ ok: boolean; status: string; reviewedAt: string }>(
      `/applications/${encodeURIComponent(applicationId)}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, remarks }),
      }
    );
  },

  // Documents (Authenticated Blob Preview/Download)
  async uploadDocument(payload: {
    file: File;
    courseId?: string;
    applicationId?: string;
    documentType?: string;
  }) {
    const dataBase64 = await fileToBase64(payload.file);
    return apiRequest<{ ok: boolean; document: V1Document }>('/documents', {
      method: 'POST',
      body: JSON.stringify({
        originalFilename: payload.file.name,
        documentType: payload.documentType || 'SUPPORTING_DOCUMENT',
        courseId: payload.courseId || '',
        applicationId: payload.applicationId || '',
        dataBase64,
      }),
    });
  },

  async listDocuments(params?: { applicationId?: string; userId?: string }) {
    const qs = new URLSearchParams();
    if (params?.applicationId) qs.set('applicationId', params.applicationId);
    if (params?.userId) qs.set('userId', params.userId);
    return apiRequest<{ ok: boolean; items: V1Document[] }>(`/documents${qs.toString() ? `?${qs.toString()}` : ''}`);
  },

  async updateDocumentStatus(docId: string, status: 'UPLOADED' | 'VERIFIED' | 'REJECTED', reviewNotes = '') {
    return apiRequest<{ ok: boolean; status: string }>(`/documents/${encodeURIComponent(docId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reviewNotes }),
    });
  },

  async deleteDocument(docId: string) {
    return apiRequest<{ ok: boolean }>(`/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' });
  },

  async fetchDocumentBlobUrl(docId: string): Promise<{ blobUrl: string; mimeType: string }> {
    const token = getAuthToken();
    const res = await fetch(`/api/v1/documents/${encodeURIComponent(docId)}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Unable to download document binary.');
    }
    const blob = await res.blob();
    return {
      blobUrl: URL.createObjectURL(blob),
      mimeType: blob.type || 'application/octet-stream',
    };
  },

  // Notifications
  async listNotifications() {
    return apiRequest<{ ok: boolean; items: V1Notification[] }>('/notifications');
  },

  async markNotificationRead(id: string) {
    return apiRequest<{ ok: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
  },

  async broadcastNotification(payload: { title: string; message: string; recipientRole?: string; category?: string }) {
    return apiRequest<{ ok: boolean; notification: V1Notification }>('/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Users & Profile
  async getMyProfile() {
    return apiRequest<{ ok: boolean; user: V1User }>('/users/me');
  },

  async updateMyProfile(payload: { name?: string; phone?: string; whatsappPhone?: string; department?: string; preferredCourseId?: string }) {
    return apiRequest<{ ok: boolean; user: V1User }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async listUsers(params?: { q?: string; role?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.role && params.role !== 'ALL') qs.set('role', params.role);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return apiRequest<{ ok: boolean; items: V1User[]; meta: { page: number; limit: number; total: number } }>(
      `/users${qs.toString() ? `?${qs.toString()}` : ''}`
    );
  },

  async updateUserAdmin(userId: string, payload: { role?: string; status?: 'ACTIVE' | 'INACTIVE'; name?: string }) {
    return apiRequest<{ ok: boolean; user: V1User }>(`/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Reports, Settings, Audit, Support, Backup
  async getReportsSummary() {
    return apiRequest<{ ok: boolean; summary: V1ReportsSummary }>('/reports/summary');
  },

  async downloadCsvReport() {
    const token = getAuthToken();
    const res = await fetch('/api/v1/reports/export.csv', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Unable to export CSV report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swanexa-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },

  async getSettings() {
    return apiRequest<{ ok: boolean; adminSettings: any; systemConfigs?: any }>('/settings');
  },

  async updateSettings(adminSettings: Record<string, any>) {
    return apiRequest<{ ok: boolean; updatedAt: string }>('/settings', {
      method: 'PUT',
      body: JSON.stringify({ adminSettings }),
    });
  },

  async listAuditLogs(limit = 100) {
    return apiRequest<{ ok: boolean; items: V1AuditLog[] }>(`/audit-logs?limit=${limit}`);
  },

  async submitSupportTicket(payload: { name: string; email: string; category: string; subject: string; message: string }) {
    return apiRequest<{ ok: boolean; ticketId: string }>('/support/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async downloadDatabaseBackup() {
    const token = getAuthToken();
    const res = await fetch('/api/v1/admin/backup', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      throw new Error(json?.error || 'Backup export denied or unavailable.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swanexa-sqlite-backup-${new Date().toISOString().slice(0, 10)}.db`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },
};
