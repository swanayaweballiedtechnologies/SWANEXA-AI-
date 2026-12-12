/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  Filter,
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Send,
  Bell,
  User as UserIcon,
  HelpCircle,
  Eye,
  Trash2,
  Edit3,
  Clock,
  ShieldCheck,
  X,
  ChevronRight,
  FolderOpen,
} from 'lucide-react';
import {
  platformApi,
  type V1Application,
  type V1Course,
  type V1CourseConfig,
  type V1Document,
  type V1FormField,
  type V1FormTemplate,
  type V1Notification,
  type V1User,
} from '../services/platformApi';
import { getAuthToken } from '../utils/authSession';

export type DynamicPlatformTab =
  | 'directory'
  | 'apply'
  | 'applications'
  | 'profile'
  | 'notifications'
  | 'support';

interface DynamicCoursePlatformProps {
  mode?: 'public' | 'portal';
  initialCourseId?: string;
  initialTab?: DynamicPlatformTab;
  prefillUser?: {
    name?: string;
    email?: string;
    phone?: string;
  } | null;
  onOpenSignIn?: () => void;
  onApplicationsChanged?: () => void;
}

const SECTION_LABELS: Record<string, string> = {
  personal_info: '01 · Personal Information',
  contact_details: '02 · Contact Details',
  qualifications: '03 · Educational Qualifications',
  course_specific: '04 · Course-Specific Requirements',
  documents: '05 · Document Uploads',
  custom: '06 · Additional Information',
};

const SECTION_ORDER = [
  'personal_info',
  'contact_details',
  'qualifications',
  'course_specific',
  'documents',
  'custom',
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DynamicCoursePlatform({
  mode = 'portal',
  initialCourseId,
  initialTab = 'directory',
  prefillUser,
  onOpenSignIn,
  onApplicationsChanged,
}: DynamicCoursePlatformProps) {
  const isAuthenticated = Boolean(getAuthToken());

  const [activeTab, setActiveTab] = useState<DynamicPlatformTab>(initialTab);
  const [courses, setCourses] = useState<V1Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [courseSearch, setCourseSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [detailCourse, setDetailCourse] = useState<V1Course | null>(null);

  // Selected Course Dynamic Form State
  const [selectedCourseId, setSelectedCourseId] = useState<string>(initialCourseId || '');
  const [formCourse, setFormCourse] = useState<V1Course | null>(null);
  const [formTemplate, setFormTemplate] = useState<V1FormTemplate | null>(null);
  const [formFields, setFormFields] = useState<V1FormField[]>([]);
  const [formConfig, setFormConfig] = useState<V1CourseConfig | null>(null);
  const [loadingForm, setLoadingForm] = useState(false);

  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [uploadedDocsByField, setUploadedDocsByField] = useState<Record<string, V1Document>>({});
  const [uploadingFieldKey, setUploadingFieldKey] = useState<string | null>(null);
  const [submittingForm, setSubmittingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<V1Application | null>(null);
  const [editingAppId, setEditingAppId] = useState<string | null>(null);

  // Authenticated User Data State
  const [myApplications, setMyApplications] = useState<V1Application[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [myDocuments, setMyDocuments] = useState<V1Document[]>([]);
  const [myNotifications, setMyNotifications] = useState<V1Notification[]>([]);
  const [myProfile, setMyProfile] = useState<V1User | null>(null);
  const [profileForm, setProfileForm] = useState({ name: '', phone: '', whatsappPhone: '', department: '' });
  const [profileStatus, setProfileStatus] = useState<string | null>(null);

  // Support Form State
  const [supportForm, setSupportForm] = useState({
    name: prefillUser?.name || '',
    email: prefillUser?.email || '',
    category: 'ADMISSIONS',
    subject: '',
    message: '',
  });
  const [supportSending, setSupportSending] = useState(false);
  const [supportResult, setSupportResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Document Blob Preview Modal
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string; mimeType: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await platformApi.listCourses({
        q: courseSearch.trim() || undefined,
        category: categoryFilter,
        level: levelFilter,
      });
      setCourses(res.items || []);
      if (!selectedCourseId && res.items.length > 0) {
        const preferred = initialCourseId && res.items.some((c) => c.id === initialCourseId)
          ? initialCourseId
          : res.items[0].id;
        setSelectedCourseId(preferred);
      }
    } catch {
      setCourses([]);
    } finally {
      setLoadingCourses(false);
    }
  }, [courseSearch, categoryFilter, levelFilter, initialCourseId, selectedCourseId]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const loadAuthenticatedWorkspace = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoadingApps(true);
    try {
      const [appsRes, docsRes, notifsRes, profileRes] = await Promise.all([
        platformApi.listApplications().catch(() => ({ items: [] })),
        platformApi.listDocuments().catch(() => ({ items: [] })),
        platformApi.listNotifications().catch(() => ({ items: [] })),
        platformApi.getMyProfile().catch(() => null),
      ]);
      setMyApplications(appsRes.items || []);
      setMyDocuments(docsRes.items || []);
      setMyNotifications(notifsRes.items || []);
      if (profileRes?.user) {
        setMyProfile(profileRes.user);
        setProfileForm({
          name: profileRes.user.name || '',
          phone: profileRes.user.phone || '',
          whatsappPhone: (profileRes.user as any).whatsappPhone || '',
          department: profileRes.user.department || '',
        });
      }
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadAuthenticatedWorkspace();
    }
  }, [isAuthenticated, loadAuthenticatedWorkspace]);

  const loadCourseFormSchema = useCallback(
    async (courseId: string) => {
      if (!courseId) return;
      setLoadingForm(true);
      setFormError(null);
      try {
        const res = await platformApi.getCourseForm(courseId);
        setFormCourse(res.course);
        setFormTemplate(res.template);
        setFormFields(res.fields || []);
        setFormConfig(res.config);

        if (!editingAppId) {
          const initialAns: Record<string, any> = {};
          for (const f of res.fields || []) {
            if (f.fieldKey === 'full_name' && (myProfile?.name || prefillUser?.name)) {
              initialAns[f.fieldKey] = myProfile?.name || prefillUser?.name || '';
            } else if (f.fieldKey === 'email' && (myProfile?.email || prefillUser?.email)) {
              initialAns[f.fieldKey] = myProfile?.email || prefillUser?.email || '';
            } else if (f.fieldKey === 'phone' && (myProfile?.phone || prefillUser?.phone)) {
              initialAns[f.fieldKey] = myProfile?.phone || prefillUser?.phone || '';
            } else if (f.fieldType === 'checkbox') {
              initialAns[f.fieldKey] = false;
            } else {
              initialAns[f.fieldKey] = '';
            }
          }
          setAnswers(initialAns);
          setUploadedDocsByField({});
        }
      } catch (err: any) {
        setFormError(err?.message || 'Unable to load form schema for this course.');
      } finally {
        setLoadingForm(false);
      }
    },
    [editingAppId, myProfile, prefillUser]
  );

  useEffect(() => {
    if (selectedCourseId) {
      loadCourseFormSchema(selectedCourseId);
    }
  }, [selectedCourseId, loadCourseFormSchema]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => c.category && set.add(c.category));
    return Array.from(set).sort();
  }, [courses]);

  const groupedFields = useMemo(() => {
    const groups = new Map<string, V1FormField[]>();
    for (const sec of SECTION_ORDER) groups.set(sec, []);
    for (const f of formFields) {
      const sec = groups.has(f.section) ? f.section : 'custom';
      groups.get(sec)!.push(f);
    }
    return Array.from(groups.entries()).filter(([, list]) => list.length > 0);
  }, [formFields]);

  const unreadNotifCount = useMemo(
    () => myNotifications.filter((n) => !n.isRead).length,
    [myNotifications]
  );

  const handleOpenCourseApplication = (courseId: string) => {
    setEditingAppId(null);
    setSubmittedConfirmation(null);
    setFormError(null);
    setSelectedCourseId(courseId);
    setActiveTab('apply');
  };

  const handleStartEditApplication = async (app: V1Application) => {
    setSubmittedConfirmation(null);
    setFormError(null);
    setEditingAppId(app.id);
    setSelectedCourseId(app.courseId);
    setAnswers({ ...(app.answers || {}) });
    const docsMap: Record<string, V1Document> = {};
    (app.documents || []).forEach((doc, idx) => {
      docsMap[`existing_${idx}`] = doc;
    });
    setUploadedDocsByField(docsMap);
    setActiveTab('apply');
  };

  const handleFileSelected = async (field: V1FormField, file: File | null) => {
    if (!file) return;
    if (!getAuthToken()) {
      setFormError('Please sign in first to securely upload PDF or image verification documents.');
      return;
    }
    const maxMb = formConfig?.maxFileSizeMb || 5;
    if (file.size > maxMb * 1024 * 1024) {
      setFormError(`Selected file '${file.name}' exceeds the ${maxMb} MB limit.`);
      return;
    }
    setUploadingFieldKey(field.fieldKey);
    setFormError(null);
    try {
      const res = await platformApi.uploadDocument({
        file,
        courseId: selectedCourseId,
        applicationId: editingAppId || '',
        documentType: field.fieldKey.toUpperCase(),
      });
      setUploadedDocsByField((prev) => ({ ...prev, [field.fieldKey]: res.document }));
      setAnswers((prev) => ({ ...prev, [field.fieldKey]: res.document.originalFilename }));
      loadAuthenticatedWorkspace();
    } catch (err: any) {
      setFormError(err?.message || 'Document upload failed.');
    } finally {
      setUploadingFieldKey(null);
    }
  };

  const handleSubmitDynamicForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) {
      setFormError('Please select a course first.');
      return;
    }
    setFormError(null);

    // Client-side validation matching server schema
    for (const f of formFields) {
      const val = answers[f.fieldKey];
      if (f.fieldType === 'file') {
        const hasUploaded = Boolean(uploadedDocsByField[f.fieldKey]) || Object.keys(uploadedDocsByField).length > 0;
        if (f.isRequired && !hasUploaded) {
          setFormError(`Please upload a PDF or image for "${f.label}".`);
          return;
        }
        continue;
      }
      if (f.isRequired) {
        if (f.fieldType === 'checkbox' && !val) {
          setFormError(`Please confirm "${f.label}" before submitting.`);
          return;
        }
        if (f.fieldType !== 'checkbox' && !String(val || '').trim()) {
          setFormError(`Please complete the required field "${f.label}".`);
          return;
        }
      }
    }

    setSubmittingForm(true);
    try {
      if (editingAppId) {
        await platformApi.updateOwnApplication(editingAppId, answers);
        setSubmittedConfirmation({
          id: editingAppId,
          referenceNumber: myApplications.find((a) => a.id === editingAppId)?.referenceNumber || 'UPDATED',
          courseId: selectedCourseId,
          courseTitle: formCourse?.title || 'Course',
          applicantName: String(answers.full_name || ''),
          applicantEmail: String(answers.email || ''),
          applicantPhone: String(answers.phone || ''),
          status: 'SUBMITTED',
          answers,
          documents: Object.values(uploadedDocsByField),
          submittedAt: new Date().toISOString(),
        });
        setEditingAppId(null);
      } else {
        const documentIds = Object.values(uploadedDocsByField).map((d) => d.id);
        const res = await platformApi.submitApplication({
          courseId: selectedCourseId,
          applicantName: String(answers.full_name || ''),
          applicantEmail: String(answers.email || ''),
          applicantPhone: String(answers.phone || ''),
          answers,
          documentIds,
        });
        setSubmittedConfirmation(res.application);
      }
      await loadAuthenticatedWorkspace();
      onApplicationsChanged?.();
    } catch (err: any) {
      setFormError(err?.message || 'Submission failed. Please verify all inputs and try again.');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleOpenPreview = async (doc: V1Document) => {
    setPreviewError(null);
    try {
      const { blobUrl, mimeType } = await platformApi.fetchDocumentBlobUrl(doc.id);
      setPreviewDoc({ title: doc.originalFilename, url: blobUrl, mimeType });
    } catch (err: any) {
      setPreviewError(err?.message || 'Unable to load document preview.');
    }
  };

  const closePreview = () => {
    if (previewDoc?.url) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await platformApi.deleteDocument(docId);
      setMyDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch (err: any) {
      setPreviewError(err?.message || 'Failed to delete document.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);
    try {
      const res = await platformApi.updateMyProfile(profileForm);
      setMyProfile(res.user);
      setProfileStatus('Profile saved cleanly.');
    } catch (err: any) {
      setProfileStatus(err?.message || 'Could not update profile.');
    }
  };

  const handleSendSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportSending(true);
    setSupportResult(null);
    try {
      const res = await platformApi.submitSupportTicket(supportForm);
      setSupportResult({
        type: 'ok',
        text: `Support ticket ${res.ticketId} logged cleanly. Admissions support will respond shortly.`,
      });
      setSupportForm((prev) => ({ ...prev, subject: '', message: '' }));
    } catch (err: any) {
      setSupportResult({ type: 'err', text: err?.message || 'Unable to submit support message.' });
    } finally {
      setSupportSending(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-100">
      {/* Unified Navigation Header */}
      <div className="bg-[#080f24] border border-blue-500/20 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-amber-400">
            SWANNEXA · Server-Controlled Course Platform
          </span>
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-white mt-0.5">
            {mode === 'public' ? 'Course Directory & Dynamic Admissions Portal' : 'Course Registration, Applications & Documents'}
          </h2>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Course platform modules">
          {[
            { id: 'directory' as const, label: 'Courses', icon: BookOpen },
            { id: 'apply' as const, label: editingAppId ? 'Edit Form' : 'Course Form', icon: FileText },
            ...(isAuthenticated
              ? [
                  { id: 'applications' as const, label: `Applications (${myApplications.length})`, icon: CheckCircle2 },
                  { id: 'profile' as const, label: 'Profile & Docs', icon: UserIcon },
                  {
                    id: 'notifications' as const,
                    label: unreadNotifCount > 0 ? `Alerts (${unreadNotifCount})` : 'Alerts',
                    icon: Bell,
                  },
                ]
              : []),
            { id: 'support' as const, label: 'Help & Support', icon: HelpCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-black'
                    : 'bg-[#0d1734] text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: COURSE DIRECTORY & DETAILS */}
      {activeTab === 'directory' && (
        <div className="space-y-5">
          {/* Search & Filters Bar */}
          <div className="bg-[#080f24] border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Search courses by title, code, or curriculum keyword..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              >
                <option value="ALL">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              >
                <option value="ALL">All Levels</option>
                <option value="BEGINNER">Foundation / Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="DIPLOMA">Diploma</option>
                <option value="ADVANCED">Advanced</option>
              </select>
            </div>
          </div>

          {loadingCourses ? (
            <div className="p-12 text-center text-xs font-mono text-slate-400 border border-slate-800 rounded-xl bg-[#080f24]">
              Loading course directory from server...
            </div>
          ) : courses.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 border border-slate-800 rounded-xl bg-[#080f24]">
              No matching active courses found. Adjust your search or filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {courses.map((c) => {
                const regOpen = c.config ? c.config.registrationOpen : true;
                return (
                  <article
                    key={c.id}
                    className="bg-[#080f24] border border-slate-800 hover:border-amber-400/50 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-amber-400 font-bold">{c.code}</span>
                        <span className="text-slate-400">
                          {c.level} · {c.mode}
                        </span>
                      </div>

                      <h3 className="text-base font-serif font-bold text-white leading-snug">
                        {c.title}
                      </h3>

                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                        {c.description}
                      </p>

                      <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                        <div>
                          <span className="block text-slate-500">Duration</span>
                          <strong className="text-slate-200">{c.duration}</strong>
                        </div>
                        <div>
                          <span className="block text-slate-500">Tuition Fee</span>
                          <strong className="text-amber-400 font-mono">₹{Number(c.fee || 0).toLocaleString('en-IN')}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setDetailCourse(c)}
                        className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs font-semibold text-slate-200 cursor-pointer"
                      >
                        Course Details
                      </button>
                      <button
                        type="button"
                        disabled={!regOpen}
                        onClick={() => handleOpenCourseApplication(c.id)}
                        className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1"
                      >
                        <span>{regOpen ? 'Apply Now' : 'Closed'}</span>
                        {regOpen && <ChevronRight className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COURSE-WISE DYNAMIC FORM ENGINE */}
      {activeTab === 'apply' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            {/* Course Switcher */}
            <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-mono text-amber-400 uppercase font-bold">
                  {editingAppId ? 'Updating Submitted Application' : 'Course-Wise Registration Form'}
                </span>
                <h3 className="text-base font-serif font-bold text-white">
                  {formTemplate?.title || formCourse?.title || 'Select Course Program'}
                </h3>
              </div>

              <select
                aria-label="Select course for dynamic form"
                disabled={Boolean(editingAppId)}
                value={selectedCourseId}
                onChange={(e) => {
                  setSubmittedConfirmation(null);
                  setSelectedCourseId(e.target.value);
                }}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 disabled:opacity-60"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </div>

            {!isAuthenticated && (
              <div className="bg-blue-950/40 border border-blue-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-100">
                <div>
                  <strong className="block text-white">Sign in to upload documents &amp; track application review live</strong>
                  <span className="text-blue-200/80">
                    Registered accounts can attach verified PDFs/images, edit permitted fields, and receive approval alerts.
                  </span>
                </div>
                {onOpenSignIn && (
                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold shrink-0 cursor-pointer"
                  >
                    Sign In / Register
                  </button>
                )}
              </div>
            )}

            {submittedConfirmation ? (
              <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-lg font-serif font-bold text-white">
                      Application Recorded on Server
                    </h4>
                    <p className="text-xs text-slate-300">
                      {formTemplate?.successMessage ||
                        'Your application has been validated, assigned a reference number, and queued for staff/admin review.'}
                    </p>
                  </div>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Reference Number</span>
                    <strong className="font-mono text-amber-400 text-sm">{submittedConfirmation.referenceNumber}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Program</span>
                    <strong className="text-white">{submittedConfirmation.courseTitle}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Status</span>
                    <strong className="text-emerald-400">{submittedConfirmation.status}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedConfirmation(null);
                        setActiveTab('applications');
                      }}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg cursor-pointer"
                    >
                      Track My Applications
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedConfirmation(null);
                      loadCourseFormSchema(selectedCourseId);
                    }}
                    className="px-4 py-2 bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Submit Another Course Form
                  </button>
                </div>
              </div>
            ) : loadingForm ? (
              <div className="p-10 text-center text-xs font-mono text-slate-400 border border-slate-800 rounded-xl bg-[#080f24]">
                Loading dynamic fields for selected course...
              </div>
            ) : (
              <form onSubmit={handleSubmitDynamicForm} className="space-y-5">
                {formTemplate?.instructions && (
                  <p className="text-xs text-slate-300 bg-slate-900/70 border border-slate-800 rounded-lg px-4 py-3">
                    {formTemplate.instructions}
                  </p>
                )}

                {groupedFields.map(([sectionKey, fields]) => (
                  <section key={sectionKey} className="bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
                    <h4 className="text-sm font-serif font-bold text-amber-300 border-b border-slate-800 pb-2.5">
                      {SECTION_LABELS[sectionKey] || sectionKey}
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {fields.map((field) => {
                        const colFull = field.fieldType === 'textarea' || field.fieldType === 'file' || field.fieldType === 'checkbox';
                        const uploadedDoc = uploadedDocsByField[field.fieldKey];
                        return (
                          <div key={field.id} className={colFull ? 'md:col-span-2 space-y-1.5' : 'space-y-1.5'}>
                            {field.fieldType !== 'checkbox' && (
                              <label htmlFor={`dyn-${field.fieldKey}`} className="text-xs font-semibold text-slate-200 block">
                                {field.label}{' '}
                                {field.isRequired && <span className="text-rose-400">*</span>}
                              </label>
                            )}

                            {field.fieldType === 'textarea' ? (
                              <textarea
                                id={`dyn-${field.fieldKey}`}
                                rows={3}
                                required={field.isRequired}
                                value={String(answers[field.fieldKey] || '')}
                                placeholder={field.placeholder || ''}
                                onChange={(e) => setAnswers((p) => ({ ...p, [field.fieldKey]: e.target.value }))}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                              />
                            ) : field.fieldType === 'select' ? (
                              <select
                                id={`dyn-${field.fieldKey}`}
                                required={field.isRequired}
                                value={String(answers[field.fieldKey] || '')}
                                onChange={(e) => setAnswers((p) => ({ ...p, [field.fieldKey]: e.target.value }))}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                              >
                                <option value="">{field.placeholder || 'Select an option...'}</option>
                                {(field.options || []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : field.fieldType === 'checkbox' ? (
                              <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer p-3 bg-slate-950/60 border border-slate-800 rounded-lg">
                                <input
                                  type="checkbox"
                                  checked={Boolean(answers[field.fieldKey])}
                                  onChange={(e) => setAnswers((p) => ({ ...p, [field.fieldKey]: e.target.checked }))}
                                  className="mt-0.5 accent-amber-500"
                                />
                                <span>
                                  {field.label} {field.isRequired && <span className="text-rose-400">*</span>}
                                </span>
                              </label>
                            ) : field.fieldType === 'file' ? (
                              <div className="bg-slate-950/70 border border-dashed border-slate-700 rounded-lg p-4 space-y-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div className="text-xs text-slate-400">
                                    {uploadedDoc ? (
                                      <span className="text-emerald-300 font-semibold">
                                        Uploaded: {uploadedDoc.originalFilename} ({formatBytes(uploadedDoc.sizeBytes)})
                                      </span>
                                    ) : (
                                      <span>Accepted: PDF, JPG, PNG, WebP (Max {formConfig?.maxFileSizeMb || 5} MB)</span>
                                    )}
                                  </div>
                                  <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                                    <span>{uploadingFieldKey === field.fieldKey ? 'Uploading...' : uploadedDoc ? 'Replace File' : 'Select File'}</span>
                                    <input
                                      type="file"
                                      accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                                      className="sr-only"
                                      disabled={uploadingFieldKey === field.fieldKey}
                                      onChange={(e) => handleFileSelected(field, e.target.files?.[0] || null)}
                                    />
                                  </label>
                                </div>
                              </div>
                            ) : (
                              <input
                                id={`dyn-${field.fieldKey}`}
                                type={field.fieldType === 'date' ? 'date' : field.fieldType === 'email' ? 'email' : field.fieldType === 'tel' ? 'tel' : field.fieldType === 'number' ? 'number' : 'text'}
                                required={field.isRequired}
                                value={String(answers[field.fieldKey] || '')}
                                placeholder={field.placeholder || ''}
                                onChange={(e) => setAnswers((p) => ({ ...p, [field.fieldKey]: e.target.value }))}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                              />
                            )}

                            {field.helpText && (
                              <p className="text-[11px] text-slate-500">{field.helpText}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {formError && (
                  <div role="alert" className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 text-xs text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  {editingAppId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAppId(null);
                        setActiveTab('applications');
                      }}
                      className="px-4 py-2.5 bg-slate-900 border border-slate-700 text-slate-300 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={submittingForm || (formConfig ? !formConfig.registrationOpen : false)}
                    className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold uppercase tracking-wider rounded-lg flex items-center gap-2 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {submittingForm
                        ? 'Submitting to Server...'
                        : editingAppId
                        ? 'Save Application Changes'
                        : 'Submit Course Application'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right Summary Sidebar */}
          <aside className="lg:col-span-4 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
            <span className="text-[11px] font-mono uppercase text-amber-400 font-bold">Course Summary</span>
            {formCourse ? (
              <div className="space-y-3">
                <h4 className="text-lg font-serif font-bold text-white">{formCourse.title}</h4>
                <p className="text-xs text-slate-400 leading-relaxed">{formCourse.description}</p>
                <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Code</span>
                    <span className="font-mono text-slate-200">{formCourse.code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Duration</span>
                    <span className="text-slate-200">{formCourse.duration}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mode</span>
                    <span className="text-slate-200">{formCourse.mode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Program Fee</span>
                    <span className="font-mono font-bold text-amber-400">₹{Number(formCourse.fee || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Coordinator</span>
                    <span className="text-slate-200">{formCourse.coordinator}</span>
                  </div>
                </div>
                {formConfig && (
                  <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
                    <p>Editing Permitted: <strong className="text-slate-200">{formConfig.allowFormEditing ? 'Yes' : 'Locked after submit'}</strong></p>
                    <p>Duplicate Check: <strong className="text-slate-200">{formConfig.preventDuplicates ? 'Enforced' : 'Open'}</strong></p>
                    <p>Upload Limit: <strong className="text-slate-200">{formConfig.maxFileSizeMb} MB</strong></p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Choose a course from the directory to review form details.</p>
            )}
          </aside>
        </div>
      )}

      {/* TAB 3: APPLICATION STATUS & TRACKING */}
      {activeTab === 'applications' && (
        <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>My Submitted Applications &amp; Review Status</span>
            </h3>
            <button
              type="button"
              onClick={loadAuthenticatedWorkspace}
              className="text-xs text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
            >
              Refresh Status
            </button>
          </div>

          {previewError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300">{previewError}</div>
          )}

          {loadingApps ? (
            <div className="py-10 text-center text-xs font-mono text-slate-400">Loading applications...</div>
          ) : myApplications.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-slate-400">You have not submitted any dynamic course applications yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className="px-4 py-2 bg-amber-500 text-black text-xs font-bold uppercase rounded-lg cursor-pointer"
              >
                Explore Courses
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myApplications.map((app) => {
                const canEdit = app.status === 'SUBMITTED' || app.status === 'CHANGES_REQUESTED';
                return (
                  <div key={app.id} className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-bold text-amber-400">{app.referenceNumber}</span>
                        <h4 className="text-sm font-serif font-bold text-white">{app.courseTitle}</h4>
                        <p className="text-[11px] text-slate-400">
                          Submitted {app.submittedAt?.slice(0, 16).replace('T', ' ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold ${
                            app.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : app.status === 'REJECTED'
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              : app.status === 'CHANGES_REQUESTED'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                          }`}
                        >
                          {app.status}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleStartEditApplication(app)}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {app.reviewRemarks && (
                      <div className="text-xs text-slate-300 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2">
                        <strong className="text-amber-300">Reviewer Remarks:</strong> {app.reviewRemarks}
                      </div>
                    )}

                    {app.documents && app.documents.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {app.documents.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => handleOpenPreview(doc)}
                            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-[11px] text-slate-200 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-amber-400" />
                            <span>{doc.originalFilename}</span>
                            <span className="text-slate-400">({doc.status})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PROFILE & DOCUMENTS */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveProfile} className="lg:col-span-5 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-serif font-bold text-white border-b border-slate-800 pb-2">
              Profile Management
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Full Name</label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Email (Verified Account)</label>
                <input
                  type="email"
                  disabled
                  value={myProfile?.email || ''}
                  className="w-full bg-slate-950/50 border border-slate-800 rounded-lg px-3 py-2 text-slate-400"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Department / Study Track</label>
                <input
                  type="text"
                  value={profileForm.department}
                  onChange={(e) => setProfileForm((p) => ({ ...p, department: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
            </div>
            {profileStatus && <p className="text-xs text-emerald-400">{profileStatus}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg cursor-pointer"
            >
              Update Profile
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-serif font-bold text-white border-b border-slate-800 pb-2 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-amber-400" />
              <span>Submitted Documents ({myDocuments.length})</span>
            </h3>
            {myDocuments.length === 0 ? (
              <p className="text-xs text-slate-400 py-6">No uploaded documents found for your account.</p>
            ) : (
              <div className="space-y-2.5">
                {myDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{doc.originalFilename}</p>
                      <p className="text-[11px] text-slate-400">
                        {doc.mimeType} · {formatBytes(doc.sizeBytes)} ·{' '}
                        <strong className={doc.status === 'VERIFIED' ? 'text-emerald-400' : doc.status === 'REJECTED' ? 'text-rose-400' : 'text-amber-300'}>
                          {doc.status}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(doc)}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-amber-400" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(doc.id)}
                        className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded cursor-pointer"
                        title="Delete document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-serif font-bold text-white border-b border-slate-800 pb-2">
            Notifications &amp; Event Alerts
          </h3>
          {myNotifications.length === 0 ? (
            <p className="text-xs text-slate-400 py-6">No notifications in your inbox.</p>
          ) : (
            <div className="space-y-3">
              {myNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    n.isRead ? 'bg-slate-950/50 border-slate-800' : 'bg-blue-950/30 border-blue-500/30'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                      <Clock className="w-3 h-3" />
                      <span>{n.createdAt.slice(0, 16).replace('T', ' ')}</span>
                      <span className="text-amber-400">{n.category}</span>
                    </div>
                    <h4 className="text-sm font-bold text-white">{n.title}</h4>
                    <p className="text-xs text-slate-300">{n.message}</p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={async () => {
                        await platformApi.markNotificationRead(n.id);
                        setMyNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
                      }}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 rounded-lg shrink-0 cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: HELP & SUPPORT */}
      {activeTab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-serif font-bold text-white border-b border-slate-800 pb-2">
              Help &amp; Admissions Guide
            </h3>
            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                <strong className="text-amber-300 block mb-1">How do course-specific forms work?</strong>
                Every program maintains its own required questions, eligibility checks, and file upload rules configured by administration.
              </div>
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                <strong className="text-amber-300 block mb-1">Which document formats are accepted?</strong>
                Verified PDF, JPEG, PNG, and WebP files up to the course upload limit (default 5 MB).
              </div>
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
                <strong className="text-amber-300 block mb-1">Can I edit a submitted application?</strong>
                Yes, while in SUBMITTED or CHANGES_REQUESTED status when enabled for the course.
              </div>
            </div>
          </div>

          <form onSubmit={handleSendSupport} className="lg:col-span-7 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-serif font-bold text-white border-b border-slate-800 pb-2">
              Contact SWANEXA Admissions &amp; Support
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Your Full Name *"
                value={supportForm.name}
                onChange={(e) => setSupportForm((p) => ({ ...p, name: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white"
              />
              <input
                type="email"
                required
                placeholder="Email Address *"
                value={supportForm.email}
                onChange={(e) => setSupportForm((p) => ({ ...p, email: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white"
              />
              <select
                value={supportForm.category}
                onChange={(e) => setSupportForm((p) => ({ ...p, category: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white"
              >
                <option value="ADMISSIONS">Admissions &amp; Courses</option>
                <option value="DOCUMENTS">Document Verification</option>
                <option value="TECHNICAL">Account &amp; Portal Support</option>
              </select>
              <input
                type="text"
                placeholder="Subject"
                value={supportForm.subject}
                onChange={(e) => setSupportForm((p) => ({ ...p, subject: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white"
              />
            </div>
            <textarea
              rows={4}
              required
              placeholder="Describe your question or issue..."
              value={supportForm.message}
              onChange={(e) => setSupportForm((p) => ({ ...p, message: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
            />
            {supportResult && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  supportResult.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                {supportResult.text}
              </div>
            )}
            <button
              type="submit"
              disabled={supportSending}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg cursor-pointer"
            >
              {supportSending ? 'Sending...' : 'Submit Support Request'}
            </button>
          </form>
        </div>
      )}

      {/* COURSE DETAILS MODAL */}
      {detailCourse && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080f24] border border-blue-500/30 rounded-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs font-mono text-amber-400 font-bold">{detailCourse.code} · {detailCourse.category}</span>
                <h3 className="text-xl font-serif font-bold text-white mt-1">{detailCourse.title}</h3>
              </div>
              <button type="button" onClick={() => setDetailCourse(null)} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{detailCourse.description}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-950/70 p-3.5 rounded-xl border border-slate-800">
              <div><span className="text-slate-500 block">Level</span><strong className="text-white">{detailCourse.level}</strong></div>
              <div><span className="text-slate-500 block">Duration</span><strong className="text-white">{detailCourse.duration}</strong></div>
              <div><span className="text-slate-500 block">Mode</span><strong className="text-white">{detailCourse.mode}</strong></div>
              <div><span className="text-slate-500 block">Fee</span><strong className="text-amber-400 font-mono">₹{Number(detailCourse.fee || 0).toLocaleString('en-IN')}</strong></div>
            </div>

            <div className="text-xs space-y-2">
              <p><strong className="text-slate-300">Eligibility:</strong> <span className="text-slate-400">{detailCourse.eligibility}</span></p>
              <p><strong className="text-slate-300">Coordinator:</strong> <span className="text-slate-400">{detailCourse.coordinator} ({detailCourse.department})</span></p>
            </div>

            {detailCourse.learningObjectives?.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-mono uppercase text-amber-400 font-bold">Learning Objectives</h4>
                <ul className="space-y-1 text-xs text-slate-300">
                  {detailCourse.learningObjectives.map((obj, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDetailCourse(null)}
                className="px-4 py-2 bg-slate-900 border border-slate-700 text-slate-300 text-xs rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const cid = detailCourse.id;
                  setDetailCourse(null);
                  handleOpenCourseApplication(cid);
                }}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg cursor-pointer"
              >
                Open Course Registration Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AUTHENTICATED DOCUMENT BLOB PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080f24] border border-blue-500/30 rounded-2xl max-w-4xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-sm font-serif font-bold text-white truncate">{previewDoc.title}</h4>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  download={previewDoc.title}
                  className="px-3 py-1.5 bg-amber-500 text-black text-xs font-bold rounded-lg"
                >
                  Download
                </a>
                <button type="button" onClick={closePreview} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="h-[70vh] bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center border border-slate-800">
              {previewDoc.mimeType.startsWith('image/') ? (
                <img src={previewDoc.url} alt={previewDoc.title} className="max-h-full max-w-full object-contain" />
              ) : (
                <iframe src={previewDoc.url} title={previewDoc.title} className="w-full h-full border-0" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
