/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// SWANNEXA AI — Python SQLite Backend Database Client Service (/api/pydb/*)
// Replaces Firestore/Firebase Storage cleanly with real Python 3 + SQLite persistence.

import { auth } from '../firebase';
import { getAuthHeaders, getAuthToken } from '../utils/authSession';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function buildHeaders(includeAuth = true): Record<string, string> {
  if (includeAuth && getAuthToken()) {
    return getAuthHeaders();
  }
  return { 'Content-Type': 'application/json' };
}

async function pydbFetch(path: string, init: RequestInit = {}, requireSession = false): Promise<any> {
  if (requireSession && !getAuthToken()) {
    return null;
  }
  const res = await fetch(`/api/pydb${path}`, {
    ...init,
    headers: {
      ...buildHeaders(true),
      ...(init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
        ? (init.headers as Record<string, string>)
        : {}),
    },
  });
  if (res.status === 401 || res.status === 403 || res.status === 404) {
    return null;
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(json?.error || `Python DB request failed (HTTP ${res.status})`);
  }
  return json;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file bytes for upload.'));
    reader.readAsDataURL(file);
  });
}

export const academyService = {
  // --- HEALTH ---
  async getPythonDbHealth() {
    return pydbFetch('/health', { method: 'GET' }, false);
  },

  // --- USER PROFILES ---
  async getUserProfile(uid: string) {
    if (!uid) return null;
    const res = await pydbFetch(`/collections/users/${encodeURIComponent(uid)}`, { method: 'GET' }, true);
    return res?.item || null;
  },

  async createUserProfile(uid: string, profile: any) {
    const now = new Date().toISOString();
    await pydbFetch(
      `/collections/users/${encodeURIComponent(uid)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...profile, id: uid, createdAt: profile.createdAt || now, updatedAt: now }),
      },
      true
    );
  },

  async updateUserProfile(uid: string, profile: any) {
    const now = new Date().toISOString();
    await pydbFetch(
      `/collections/users/${encodeURIComponent(uid)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ ...profile, id: uid, updatedAt: now }),
      },
      true
    );
  },

  async uploadProfileFaceImage(
    uid: string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<string> {
    onProgress?.(20);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `avatars/${uid}/${Date.now()}_${safeName}`;
    const dataBase64 = await fileToBase64(file);
    onProgress?.(60);

    const res = await pydbFetch(
      '/files/upload',
      {
        method: 'POST',
        body: JSON.stringify({
          storagePath,
          contentType: file.type || 'image/jpeg',
          dataBase64,
        }),
      },
      true
    );
    if (!res?.ok || !res?.url) {
      throw new Error('Authentication required to upload files to Python database.');
    }
    onProgress?.(100);
    return res.url;
  },

  // --- BLOGS ---
  async getBlogs(publishedOnly = true) {
    const qs = publishedOnly ? '?status=PUBLISHED' : '';
    const res = await pydbFetch(`/collections/blogs${qs}`, { method: 'GET' }, false);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createBlog(blogData: any) {
    const res = await pydbFetch(
      '/collections/blogs',
      { method: 'POST', body: JSON.stringify(blogData) },
      true
    );
    return res?.id || null;
  },

  async updateBlog(blogId: string, blogData: any) {
    await pydbFetch(
      `/collections/blogs/${encodeURIComponent(blogId)}`,
      { method: 'PATCH', body: JSON.stringify(blogData) },
      true
    );
  },

  async deleteBlog(blogId: string) {
    await pydbFetch(`/collections/blogs/${encodeURIComponent(blogId)}`, { method: 'DELETE' }, true);
  },

  // --- MEDIA ASSETS ---
  async getMediaAssets() {
    const res = await pydbFetch('/collections/media_assets', { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async uploadMedia(file: File, type: 'IMAGE' | 'VIDEO' | 'DOCUMENT', uploadedBy: string) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `media/${Date.now()}_${safeName}`;
    const dataBase64 = await fileToBase64(file);
    const upRes = await pydbFetch(
      '/files/upload',
      {
        method: 'POST',
        body: JSON.stringify({
          storagePath,
          contentType: file.type || 'application/octet-stream',
          dataBase64,
        }),
      },
      true
    );
    if (!upRes?.ok || !upRes?.url) {
      throw new Error('Unable to upload media to Python SQLite database.');
    }

    const docRes = await pydbFetch(
      '/collections/media_assets',
      {
        method: 'POST',
        body: JSON.stringify({
          title: file.name,
          url: upRes.url,
          type,
          size: file.size,
          storagePath,
          uploadedBy,
        }),
      },
      true
    );
    return { id: docRes?.id, url: upRes.url };
  },

  async deleteMedia(assetId: string, storagePath: string) {
    if (storagePath) {
      await pydbFetch(`/files/raw?path=${encodeURIComponent(storagePath)}`, { method: 'DELETE' }, true);
    }
    await pydbFetch(`/collections/media_assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' }, true);
  },

  // --- COURSES ---
  async getCourses() {
    const res = await pydbFetch('/collections/courses', { method: 'GET' }, false);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createCourse(course: any) {
    const res = await pydbFetch(
      '/collections/courses',
      { method: 'POST', body: JSON.stringify(course) },
      true
    );
    return res?.id || null;
  },

  // --- REGISTRATIONS ---
  async registerForCourse(registration: any) {
    const nowIso = new Date().toISOString();
    const recordId = registration.id || `creg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id: recordId,
      userId: auth.currentUser?.uid || registration.userId || registration.studentId,
      studentId: registration.studentId,
      studentName: registration.studentName,
      studentEmail: registration.studentEmail || '',
      studentPhone: registration.studentPhone || '',
      source: registration.source || 'PORTAL_COURSE_SELECTION',
      courseId: registration.courseId,
      courseCode: registration.courseCode || '',
      courseTitle: registration.courseTitle,
      courseCategory: registration.courseCategory || 'Media Science',
      answers: registration.answers || {},
      status: 'PENDING',
      departmentVerificationStatus: 'PENDING',
      mdVerificationStatus: 'PENDING_MD',
      captchaVerifiedAt: nowIso,
      timestamp: registration.timestamp || nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (getAuthToken()) {
      await pydbFetch('/collections/registrations', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, true).catch(() => undefined);
    }

    fetch('/api/registrations/welcome', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentName: registration.studentName,
        studentEmail: registration.studentEmail,
        courseTitle: registration.courseTitle,
        courseCategory: registration.courseCategory || 'Media Science',
      }),
    }).catch(() => undefined);

    return payload;
  },

  async getRegistrations(userIdOrStudentId?: string) {
    const qs = userIdOrStudentId ? `?userId=${encodeURIComponent(userIdOrStudentId)}` : '';
    const res = await pydbFetch(`/collections/registrations${qs}`, { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async updateCourseRegistration(regId: string, updateData: any) {
    await pydbFetch(
      `/collections/registrations/${encodeURIComponent(regId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  // --- LIBRARY / POSTS ---
  async getLibraryPosts() {
    const res = await pydbFetch('/collections/library_posts', { method: 'GET' }, false);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createLibraryPost(post: any) {
    const res = await pydbFetch(
      '/collections/library_posts',
      { method: 'POST', body: JSON.stringify(post) },
      true
    );
    return res?.id || null;
  },

  // --- NOTIFICATIONS ---
  async getNotifications(userId?: string) {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await pydbFetch(`/collections/notifications${qs}`, { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  // --- EXAMINATION SESSIONS & REGISTRATIONS ---
  async getExamSessions() {
    const res = await pydbFetch('/collections/exam_sessions', { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createExamSession(sessionData: any) {
    const res = await pydbFetch(
      '/collections/exam_sessions',
      { method: 'POST', body: JSON.stringify(sessionData) },
      true
    );
    return res?.id || null;
  },

  async updateExamSession(sessionId: string, sessionData: any) {
    await pydbFetch(
      `/collections/exam_sessions/${encodeURIComponent(sessionId)}`,
      { method: 'PATCH', body: JSON.stringify(sessionData) },
      true
    );
  },

  async getExamRegistrations(userId?: string) {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await pydbFetch(`/collections/exam_registrations${qs}`, { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async registerForExam(registrationData: any) {
    const res = await pydbFetch(
      '/collections/exam_registrations',
      { method: 'POST', body: JSON.stringify(registrationData) },
      true
    );
    return res?.id || null;
  },

  async updateExamRegistration(regId: string, updateData: any) {
    await pydbFetch(
      `/collections/exam_registrations/${encodeURIComponent(regId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  // --- ACADEMY REVIEWS ---
  async getReviews(publishedOnly = true) {
    const qs = publishedOnly ? '?status=PUBLISHED' : '';
    const res = await pydbFetch(`/collections/reviews${qs}`, { method: 'GET' }, false);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createReview(reviewData: any) {
    const res = await pydbFetch(
      '/collections/reviews',
      { method: 'POST', body: JSON.stringify(reviewData) },
      true
    );
    return res?.id || null;
  },

  async updateReview(reviewId: string, updateData: any) {
    await pydbFetch(
      `/collections/reviews/${encodeURIComponent(reviewId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  async deleteReview(reviewId: string) {
    await pydbFetch(`/collections/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' }, true);
  },

  // --- QUESTION PAPERS, MCQ EXAMS & ANSWERBOOK SUBMISSIONS ---
  async getQuestionPapers() {
    const res = await pydbFetch('/collections/exam_question_papers', { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createQuestionPaper(paperData: any) {
    const res = await pydbFetch(
      '/collections/exam_question_papers',
      { method: 'POST', body: JSON.stringify(paperData) },
      true
    );
    return res?.id || null;
  },

  async updateQuestionPaper(paperId: string, updateData: any) {
    await pydbFetch(
      `/collections/exam_question_papers/${encodeURIComponent(paperId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  async getMcqExams() {
    const res = await pydbFetch('/collections/mcq_exams', { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createMcqExam(examData: any) {
    const res = await pydbFetch(
      '/collections/mcq_exams',
      { method: 'POST', body: JSON.stringify(examData) },
      true
    );
    return res?.id || null;
  },

  async updateMcqExam(examId: string, updateData: any) {
    await pydbFetch(
      `/collections/mcq_exams/${encodeURIComponent(examId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  async getExamSubmissions(studentUid?: string) {
    const qs = studentUid ? `?userId=${encodeURIComponent(studentUid)}` : '';
    const res = await pydbFetch(`/collections/exam_submissions${qs}`, { method: 'GET' }, true);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createExamSubmission(subData: any) {
    const res = await pydbFetch(
      '/collections/exam_submissions',
      { method: 'POST', body: JSON.stringify(subData) },
      true
    );
    return res?.id || null;
  },

  async updateExamSubmission(subId: string, updateData: any) {
    await pydbFetch(
      `/collections/exam_submissions/${encodeURIComponent(subId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  // --- EXAMINATION ANNOUNCEMENTS ---
  async getExamAnnouncements(officialActiveOnly = true) {
    const qs = officialActiveOnly ? '?active=true&approvalStatus=OFFICIAL' : '';
    const res = await pydbFetch(`/collections/exam_announcements${qs}`, { method: 'GET' }, false);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async createExamAnnouncement(annData: any) {
    const res = await pydbFetch(
      '/collections/exam_announcements',
      { method: 'POST', body: JSON.stringify(annData) },
      true
    );
    return res?.id || null;
  },

  async updateExamAnnouncement(annId: string, updateData: any) {
    await pydbFetch(
      `/collections/exam_announcements/${encodeURIComponent(annId)}`,
      { method: 'PATCH', body: JSON.stringify(updateData) },
      true
    );
  },

  async deleteExamAnnouncement(annId: string) {
    await pydbFetch(`/collections/exam_announcements/${encodeURIComponent(annId)}`, { method: 'DELETE' }, true);
  },

  // --- FRONT PAGE / SITE SETTINGS ---
  async getFrontPageConfig() {
    const res = await pydbFetch('/collections/site_settings/front_page', { method: 'GET' }, false);
    return res?.item || null;
  },

  async saveFrontPageConfig(config: any) {
    await pydbFetch(
      '/collections/site_settings/front_page',
      { method: 'PUT', body: JSON.stringify({ ...config, id: 'front_page' }) },
      true
    );
  },
};
