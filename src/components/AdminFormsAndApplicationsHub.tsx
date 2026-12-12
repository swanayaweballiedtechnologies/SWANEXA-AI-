/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Database,
  Download,
  Eye,
  FilePlus2,
  Layers,
  Megaphone,
  Plus,
  Save,
  Settings,
  Shield,
  Trash2,
  Users,
  X,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  platformApi,
  type V1Application,
  type V1AuditLog,
  type V1Course,
  type V1CourseConfig,
  type V1Document,
  type V1FormField,
  type V1FormTemplate,
  type V1ReportsSummary,
  type V1User,
} from '../services/platformApi';

type AdminHubTab = 'reports' | 'applications' | 'forms' | 'courses' | 'users' | 'governance';

interface AdminFormsAndApplicationsHubProps {
  currentUserRole?: string;
  isDemo?: boolean;
  onDataChanged?: () => void;
}

export default function AdminFormsAndApplicationsHub({
  currentUserRole = 'ADMIN',
  isDemo = false,
  onDataChanged,
}: AdminFormsAndApplicationsHubProps) {
  const [activeTab, setActiveTab] = useState<AdminHubTab>('applications');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Reports & Summary
  const [summary, setSummary] = useState<V1ReportsSummary | null>(null);

  // Courses
  const [courses, setCourses] = useState<V1Course[]>([]);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<V1Course | null>(null);
  const [courseForm, setCourseForm] = useState({
    code: '',
    title: '',
    description: '',
    category: 'Software & Web Engineering',
    level: 'DIPLOMA',
    duration: '6 Months',
    mode: 'HYBRID',
    feeInr: 75000,
    eligibility: '12th Standard / Graduate',
    coordinator: 'Academic Director',
    department: 'Academic Studies',
  });

  // Dynamic Form Builder
  const [builderCourseId, setBuilderCourseId] = useState<string>('');
  const [builderTemplate, setBuilderTemplate] = useState<V1FormTemplate | null>(null);
  const [builderFields, setBuilderFields] = useState<V1FormField[]>([]);
  const [builderConfig, setBuilderConfig] = useState<V1CourseConfig | null>(null);
  const [newField, setNewField] = useState({
    fieldKey: '',
    label: '',
    section: 'course_specific',
    fieldType: 'text' as V1FormField['fieldType'],
    placeholder: '',
    helpText: '',
    isRequired: false,
    optionsText: '',
  });

  // Applications
  const [applications, setApplications] = useState<V1Application[]>([]);
  const [appStatusFilter, setAppStatusFilter] = useState('ALL');
  const [appCourseFilter, setAppCourseFilter] = useState('ALL');
  const [appSearch, setAppSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState<V1Application | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');

  // Users
  const [users, setUsers] = useState<V1User[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Settings, Broadcast & Audit
  const [adminSettings, setAdminSettings] = useState<Record<string, any>>({});
  const [auditLogs, setAuditLogs] = useState<V1AuditLog[]>([]);
  const [broadcast, setBroadcast] = useState({ title: '', message: '', recipientRole: 'ALL', category: 'ANNOUNCEMENT' });

  // Document Blob Preview
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string; mimeType: string } | null>(null);

  const isPrivilegedAdmin = ['SUPER_ADMIN', 'ADMIN', 'MD', 'PRINCIPAL', 'ACADEMIC_ADMIN'].includes(
    currentUserRole.toUpperCase()
  );

  const loadCoursesAndSummary = useCallback(async () => {
    try {
      const [cRes, sRes] = await Promise.all([
        platformApi.listCourses({ includeInactive: true, limit: 100 }),
        platformApi.getReportsSummary().catch(() => null),
      ]);
      const cList = cRes.items || [];
      setCourses(cList);
      if (!builderCourseId && cList.length > 0) {
        setBuilderCourseId(cList[0].id);
      }
      if (sRes?.summary) setSummary(sRes.summary);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load courses.' });
    }
  }, [builderCourseId]);

  const loadApplications = useCallback(async () => {
    try {
      const res = await platformApi.listApplications({
        status: appStatusFilter,
        courseId: appCourseFilter,
        q: appSearch.trim() || undefined,
        limit: 100,
      });
      setApplications(res.items || []);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load applications.' });
    }
  }, [appStatusFilter, appCourseFilter, appSearch]);

  const loadBuilderSchema = useCallback(async (cid: string) => {
    if (!cid) return;
    try {
      const res = await platformApi.getCourseForm(cid);
      setBuilderTemplate(res.template);
      setBuilderFields(res.fields || []);
      setBuilderConfig(res.config);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load form schema.' });
    }
  }, []);

  const loadGovernanceData = useCallback(async () => {
    if (!isPrivilegedAdmin) return;
    try {
      const [uRes, setRes, audRes] = await Promise.all([
        platformApi.listUsers({ q: userSearch.trim() || undefined, limit: 100 }).catch(() => ({ items: [] })),
        platformApi.getSettings().catch(() => null),
        platformApi.listAuditLogs(100).catch(() => ({ items: [] })),
      ]);
      setUsers(uRes.items || []);
      if (setRes?.adminSettings?.platform_defaults) {
        setAdminSettings(setRes.adminSettings.platform_defaults);
      } else if (setRes?.adminSettings) {
        setAdminSettings(setRes.adminSettings);
      }
      setAuditLogs(audRes.items || []);
    } catch {
      // Ignore partial governance load error for non-admin staff roles
    }
  }, [isPrivilegedAdmin, userSearch]);

  useEffect(() => {
    loadCoursesAndSummary();
  }, [loadCoursesAndSummary]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    if (builderCourseId) loadBuilderSchema(builderCourseId);
  }, [builderCourseId, loadBuilderSchema]);

  useEffect(() => {
    if (activeTab === 'users' || activeTab === 'governance') {
      loadGovernanceData();
    }
  }, [activeTab, loadGovernanceData]);

  const handleReviewApplication = async (
    appId: string,
    status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED'
  ) => {
    try {
      await platformApi.reviewApplication(appId, status, reviewRemarks);
      setNotice({ type: 'ok', text: `Application status updated to ${status}. Event notification dispatched.` });
      setReviewRemarks('');
      await loadApplications();
      const updatedList = await platformApi.listApplications({ limit: 100 });
      const refreshed = updatedList.items.find((a) => a.id === appId) || null;
      setSelectedApp(refreshed);
      loadCoursesAndSummary();
      onDataChanged?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Review update failed.' });
    }
  };

  const handleVerifyDocument = async (docId: string, status: 'VERIFIED' | 'REJECTED') => {
    try {
      await platformApi.updateDocumentStatus(docId, status, status === 'VERIFIED' ? 'Verified by Reviewer' : 'Please upload a clearer document');
      setNotice({ type: 'ok', text: `Document marked as ${status}.` });
      await loadApplications();
      if (selectedApp) {
        const res = await platformApi.listApplications({ limit: 100 });
        setSelectedApp(res.items.find((a) => a.id === selectedApp.id) || null);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Document status update failed.' });
    }
  };

  const handleOpenPreview = async (doc: V1Document) => {
    try {
      const { blobUrl, mimeType } = await platformApi.fetchDocumentBlobUrl(doc.id);
      setPreviewDoc({ title: doc.originalFilename, url: blobUrl, mimeType });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load document preview.' });
    }
  };

  const handleAddBuilderField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!builderCourseId || !newField.fieldKey.trim() || !newField.label.trim()) return;
    try {
      const options = newField.fieldType === 'select'
        ? newField.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      await platformApi.addCourseFormField(builderCourseId, {
        fieldKey: newField.fieldKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        label: newField.label.trim(),
        section: newField.section,
        fieldType: newField.fieldType,
        placeholder: newField.placeholder.trim(),
        helpText: newField.helpText.trim(),
        isRequired: newField.isRequired,
        options,
      });
      setNewField({
        fieldKey: '',
        label: '',
        section: 'course_specific',
        fieldType: 'text',
        placeholder: '',
        helpText: '',
        isRequired: false,
        optionsText: '',
      });
      setNotice({ type: 'ok', text: 'Dynamic form field added to course template.' });
      await loadBuilderSchema(builderCourseId);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to add form field.' });
    }
  };

  const handleSaveEntireFormSchema = async () => {
    if (!builderCourseId || !builderTemplate) return;
    try {
      await platformApi.saveCourseFormSchema(builderCourseId, {
        title: builderTemplate.title,
        instructions: builderTemplate.instructions,
        successMessage: builderTemplate.successMessage,
        isActive: builderTemplate.isActive,
        fields: builderFields,
      });
      if (builderConfig) {
        await platformApi.updateCourseConfig(builderCourseId, builderConfig);
      }
      setNotice({ type: 'ok', text: 'Course form schema and registration rules saved cleanly.' });
      await loadBuilderSchema(builderCourseId);
      loadCoursesAndSummary();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save course schema.' });
    }
  };

  const moveField = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= builderFields.length) return;
    const copy = [...builderFields];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setBuilderFields(copy.map((f, idx) => ({ ...f, sortOrder: idx + 1 })));
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCourse) {
        await platformApi.updateCourse(editingCourse.id, courseForm);
        setNotice({ type: 'ok', text: `Updated course ${courseForm.title}.` });
      } else {
        await platformApi.createCourse(courseForm);
        setNotice({ type: 'ok', text: `Created course ${courseForm.title} with default dynamic form.` });
      }
      setCourseModalOpen(false);
      await loadCoursesAndSummary();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save course.' });
    }
  };

  const handleDownloadCsv = async () => {
    try {
      await platformApi.downloadCsvReport();
      setNotice({ type: 'ok', text: 'Applications CSV report downloaded.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'CSV export failed.' });
    }
  };

  const handleDownloadBackup = async () => {
    try {
      await platformApi.downloadDatabaseBackup();
      setNotice({ type: 'ok', text: 'SQLite hot backup downloaded (.db).' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Backup download denied.' });
    }
  };

  return (
    <div className="space-y-6 text-slate-100">
      {/* Header */}
      <div className="bg-[#080f24] border border-blue-500/25 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-amber-400">
            SWANEXA · Server-Controlled Admin Operations
          </span>
          <h2 className="text-xl font-serif font-bold text-white mt-0.5">
            Courses, Dynamic Form Builder, Applications &amp; Governance
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'applications' as const, label: 'Applications & Docs', icon: ClipboardCheck },
            { id: 'forms' as const, label: 'Course Form Builder', icon: FilePlus2 },
            { id: 'courses' as const, label: 'Courses', icon: BookOpen },
            { id: 'reports' as const, label: 'Reports & Backup', icon: BarChart3 },
            ...(isPrivilegedAdmin
              ? [
                  { id: 'users' as const, label: 'Users & Roles', icon: Users },
                  { id: 'governance' as const, label: 'Alerts, Settings & Audit', icon: Shield },
                ]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === tab.id
                    ? 'bg-amber-500 text-black'
                    : 'bg-[#0d1734] text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="underline text-[11px] cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: APPLICATIONS REVIEW DESK */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          <div className="bg-[#080f24] border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={appSearch}
              onChange={(e) => setAppSearch(e.target.value)}
              placeholder="Search reference no, applicant name, or email..."
              className="md:col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <select
              value={appCourseFilter}
              onChange={(e) => setAppCourseFilter(e.target.value)}
              className="md:col-span-4 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
            >
              <option value="ALL">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
            <select
              value={appStatusFilter}
              onChange={(e) => setAppStatusFilter(e.target.value)}
              className="md:col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUBMITTED">SUBMITTED</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="CHANGES_REQUESTED">CHANGES_REQUESTED</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 space-y-3">
              {applications.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-[#080f24] border border-slate-800 rounded-xl">
                  No applications match the current filters.
                </div>
              ) : (
                applications.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setSelectedApp(app);
                      setReviewRemarks(app.reviewRemarks || '');
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                      selectedApp?.id === app.id
                        ? 'bg-[#0e1a3a] border-amber-400/60'
                        : 'bg-[#080f24] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-amber-400">{app.referenceNumber}</span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                        {app.status}
                      </span>
                    </div>
                    <h4 className="text-sm font-serif font-bold text-white">{app.applicantName}</h4>
                    <p className="text-xs text-slate-400">
                      {app.applicantEmail} · {app.courseTitle}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Submitted {app.submittedAt.slice(0, 16).replace('T', ' ')} · {app.documents?.length || 0} Doc(s)
                    </p>
                  </button>
                ))
              )}
            </div>

            <div className="lg:col-span-6 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
              {!selectedApp ? (
                <p className="text-xs text-slate-400 py-10 text-center">
                  Select an application on the left to inspect answers, preview uploaded documents, and approve or reject.
                </p>
              ) : (
                <>
                  <div className="border-b border-slate-800 pb-3 flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-mono font-bold text-amber-400">{selectedApp.referenceNumber}</span>
                      <h3 className="text-lg font-serif font-bold text-white">{selectedApp.applicantName}</h3>
                      <p className="text-xs text-slate-400">
                        {selectedApp.applicantEmail} · {selectedApp.applicantPhone || 'No phone'}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-slate-900 border border-slate-700 text-amber-300">
                      {selectedApp.status}
                    </span>
                  </div>

                  {/* Dynamic Form Answers */}
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    <h4 className="text-xs font-mono uppercase text-slate-400 font-bold">Submitted Form Answers</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {Object.entries(selectedApp.answers || {}).map(([k, v]) => (
                        <div key={k} className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                          <span className="text-[10px] font-mono text-slate-500 block uppercase">{k.replace(/_/g, ' ')}</span>
                          <span className="text-slate-200 break-words">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Attached Documents */}
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <h4 className="text-xs font-mono uppercase text-slate-400 font-bold">
                      Uploaded Documents ({selectedApp.documents?.length || 0})
                    </h4>
                    {(selectedApp.documents || []).length === 0 ? (
                      <p className="text-xs text-slate-500">No files attached to this application.</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedApp.documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate">{doc.originalFilename}</p>
                              <p className="text-[11px] text-slate-400">Status: {doc.status}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenPreview(doc)}
                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-amber-400" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                                className="px-2 py-1 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyDocument(doc.id, 'REJECTED')}
                                className="px-2 py-1 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Review Decision Controls */}
                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <label className="text-xs font-semibold text-slate-300 block">Reviewer Remarks</label>
                    <textarea
                      rows={2}
                      value={reviewRemarks}
                      onChange={(e) => setReviewRemarks(e.target.value)}
                      placeholder="Enter evaluation comments or instructions for applicant..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(selectedApp.id, 'UNDER_REVIEW')}
                        className="px-3 py-2 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Under Review
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(selectedApp.id, 'CHANGES_REQUESTED')}
                        className="px-3 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Request Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(selectedApp.id, 'APPROVED')}
                        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(selectedApp.id, 'REJECTED')}
                        className="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COURSE-WISE FORM BUILDER */}
      {activeTab === 'forms' && (
        <div className="space-y-5">
          <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-mono text-amber-400 uppercase font-bold">Course Form Schema &amp; Rules</span>
              <h3 className="text-base font-serif font-bold text-white">Configure Individual Course Registration Form</h3>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={builderCourseId}
                onChange={(e) => setBuilderCourseId(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSaveEntireFormSchema}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Schema</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Existing Fields */}
            <div className="lg:col-span-7 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
              {builderTemplate && (
                <div className="space-y-3 border-b border-slate-800 pb-4 text-xs">
                  <div>
                    <label className="text-slate-400 block mb-1">Form Title (v{builderTemplate.version})</label>
                    <input
                      type="text"
                      value={builderTemplate.title}
                      onChange={(e) => setBuilderTemplate({ ...builderTemplate, title: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Applicant Instructions</label>
                    <input
                      type="text"
                      value={builderTemplate.instructions}
                      onChange={(e) => setBuilderTemplate({ ...builderTemplate, instructions: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase text-slate-400 font-bold">
                  Ordered Form Fields ({builderFields.length})
                </h4>
                {builderFields.map((f, idx) => (
                  <div
                    key={f.id}
                    className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {f.label} <span className="font-mono text-[10px] text-amber-400">({f.fieldKey})</span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {f.section} · {f.fieldType} {f.isSystem ? '· System Core' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer mr-1">
                        <input
                          type="checkbox"
                          checked={f.isRequired}
                          onChange={(e) =>
                            setBuilderFields((prev) =>
                              prev.map((x) => (x.id === f.id ? { ...x, isRequired: e.target.checked } : x))
                            )
                          }
                        />
                        <span>Req</span>
                      </label>
                      <button type="button" onClick={() => moveField(idx, -1)} className="p-1 bg-slate-800 rounded text-slate-300 cursor-pointer">
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => moveField(idx, 1)} className="p-1 bg-slate-800 rounded text-slate-300 cursor-pointer">
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {!f.isSystem && (
                        <button
                          type="button"
                          onClick={async () => {
                            await platformApi.deleteCourseFormField(builderCourseId, f.id);
                            loadBuilderSchema(builderCourseId);
                          }}
                          className="p-1 bg-rose-500/10 text-rose-400 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Add Field + Course Rules Config */}
            <div className="lg:col-span-5 space-y-5">
              <form onSubmit={handleAddBuilderField} className="bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                <h4 className="text-sm font-serif font-bold text-white border-b border-slate-800 pb-2">
                  Add Dynamic Field
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="field_key (e.g. portfolio_url)"
                    value={newField.fieldKey}
                    onChange={(e) => setNewField((p) => ({ ...p, fieldKey: e.target.value }))}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Field Label *"
                    value={newField.label}
                    onChange={(e) => setNewField((p) => ({ ...p, label: e.target.value }))}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                  />
                  <select
                    value={newField.section}
                    onChange={(e) => setNewField((p) => ({ ...p, section: e.target.value }))}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="personal_info">Personal Info</option>
                    <option value="contact_details">Contact Details</option>
                    <option value="qualifications">Qualifications</option>
                    <option value="course_specific">Course Specific</option>
                    <option value="documents">Documents</option>
                    <option value="custom">Custom</option>
                  </select>
                  <select
                    value={newField.fieldType}
                    onChange={(e) => setNewField((p) => ({ ...p, fieldType: e.target.value as any }))}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="text">Text Input</option>
                    <option value="textarea">Multi-line Textarea</option>
                    <option value="select">Dropdown Select</option>
                    <option value="email">Email</option>
                    <option value="tel">Phone</option>
                    <option value="date">Date</option>
                    <option value="number">Number</option>
                    <option value="checkbox">Checkbox</option>
                    <option value="file">File Upload</option>
                  </select>
                </div>
                {newField.fieldType === 'select' && (
                  <input
                    type="text"
                    placeholder="Comma-separated options (e.g. Option A, Option B)"
                    value={newField.optionsText}
                    onChange={(e) => setNewField((p) => ({ ...p, optionsText: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                  />
                )}
                <input
                  type="text"
                  placeholder="Placeholder / Help hint"
                  value={newField.placeholder}
                  onChange={(e) => setNewField((p) => ({ ...p, placeholder: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newField.isRequired}
                    onChange={(e) => setNewField((p) => ({ ...p, isRequired: e.target.checked }))}
                  />
                  <span>Mark field mandatory</span>
                </label>
                <button
                  type="submit"
                  className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  + Add Field to Course Form
                </button>
              </form>

              {builderConfig && (
                <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <h4 className="text-sm font-serif font-bold text-white border-b border-slate-800 pb-2">
                    Course Submission Rules
                  </h4>
                  {[
                    { key: 'registrationOpen' as const, label: 'Registration Open (Event-driven availability)' },
                    { key: 'allowFormEditing' as const, label: 'Allow Applicant Editing Before Final Review' },
                    { key: 'preventDuplicates' as const, label: 'Prevent Duplicate Applications per User/Email' },
                    { key: 'requireDocumentUpload' as const, label: 'Require Document Verification Uploads' },
                  ].map((rule) => (
                    <label key={rule.key} className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-slate-300">{rule.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(builderConfig[rule.key])}
                        onChange={(e) => setBuilderConfig({ ...builderConfig, [rule.key]: e.target.checked })}
                      />
                    </label>
                  ))}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <span className="text-slate-300">Max Upload Size (MB)</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={builderConfig.maxFileSizeMb}
                      onChange={(e) => setBuilderConfig({ ...builderConfig, maxFileSizeMb: Number(e.target.value || 5) })}
                      className="w-20 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-white text-center"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COURSES MANAGER */}
      {activeTab === 'courses' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#080f24] border border-slate-800 rounded-xl p-4">
            <h3 className="text-base font-serif font-bold text-white">Courses Catalog ({courses.length})</h3>
            <button
              type="button"
              onClick={() => {
                setEditingCourse(null);
                setCourseForm({
                  code: `SMA-${Math.floor(100 + Math.random() * 900)}`,
                  title: '',
                  description: '',
                  category: 'Software & Web Engineering',
                  level: 'DIPLOMA',
                  duration: '6 Months',
                  mode: 'HYBRID',
                  feeInr: 75000,
                  eligibility: '12th Standard / Graduate',
                  coordinator: 'Academic Director',
                  department: 'Academic Studies',
                });
                setCourseModalOpen(true);
              }}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Course</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => (
              <div key={c.id} className="bg-[#080f24] border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-amber-400 font-bold">{c.code}</span>
                  <span className={c.isActive ? 'text-emerald-400' : 'text-rose-400'}>
                    {c.isActive ? 'ACTIVE' : 'ARCHIVED'}
                  </span>
                </div>
                <h4 className="text-sm font-serif font-bold text-white">{c.title}</h4>
                <p className="text-xs text-slate-400 line-clamp-2">{c.description}</p>
                <div className="text-[11px] text-slate-400 flex justify-between border-t border-slate-800 pt-2">
                  <span>{c.formFieldCount || 0} Form Fields</span>
                  <span>{c.applicationCount || 0} Applications</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCourse(c);
                      setCourseForm({
                        code: c.code,
                        title: c.title,
                        description: c.description,
                        category: c.category,
                        level: c.level,
                        duration: c.duration,
                        mode: c.mode,
                        feeInr: Number(c.fee || 0),
                        eligibility: c.eligibility,
                        coordinator: c.coordinator,
                        department: c.department,
                      });
                      setCourseModalOpen(true);
                    }}
                    className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs rounded-lg text-slate-200 cursor-pointer"
                  >
                    Edit Course
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBuilderCourseId(c.id);
                      setActiveTab('forms');
                    }}
                    className="flex-1 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-200 text-xs rounded-lg cursor-pointer"
                  >
                    Edit Form
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: REPORTS & BACKUPS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#080f24] border border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-mono text-slate-400 uppercase">Active Courses</span>
              <p className="text-2xl font-serif font-bold text-white mt-1">{summary?.totalCourses ?? courses.length}</p>
            </div>
            <div className="bg-[#080f24] border border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-mono text-slate-400 uppercase">Total Applications</span>
              <p className="text-2xl font-serif font-bold text-amber-400 mt-1">{summary?.totalApplications ?? applications.length}</p>
            </div>
            <div className="bg-[#080f24] border border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-mono text-slate-400 uppercase">Uploaded Documents</span>
              <p className="text-2xl font-serif font-bold text-white mt-1">{summary?.totalDocuments ?? 0}</p>
            </div>
            <div className="bg-[#080f24] border border-slate-800 rounded-xl p-4">
              <span className="text-[11px] font-mono text-slate-400 uppercase">Registered Accounts</span>
              <p className="text-2xl font-serif font-bold text-emerald-400 mt-1">{summary?.totalUsers ?? 0}</p>
            </div>
          </div>

          <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-serif font-bold text-white">Reports &amp; SQLite Database Backups</h3>
              <p className="text-xs text-slate-400 mt-1">
                Export sanitized CSV reports (protected against formula injection) or create a hot online SQLite backup.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {isPrivilegedAdmin && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Applications CSV</span>
                  </button>
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold uppercase rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5 text-amber-400" />
                      <span>Download SQLite .db Backup</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: USERS & RBAC GOVERNANCE */}
      {activeTab === 'users' && isPrivilegedAdmin && (
        <div className="bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base font-serif font-bold text-white">Users &amp; Role Assignment ({users.length})</h3>
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users..."
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px] uppercase">
                  <th className="py-2.5 pr-3">Name &amp; Username</th>
                  <th className="py-2.5 pr-3">Email</th>
                  <th className="py-2.5 pr-3">Role</th>
                  <th className="py-2.5 pr-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <strong className="text-white block">{u.name}</strong>
                      <span className="text-[11px] text-slate-400">@{u.username}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">{u.email}</td>
                    <td className="py-2.5 pr-3">
                      <select
                        value={u.role}
                        onChange={async (e) => {
                          try {
                            await platformApi.updateUserAdmin(u.id, { role: e.target.value });
                            setNotice({ type: 'ok', text: `Updated role for ${u.name}.` });
                            loadGovernanceData();
                          } catch (err: any) {
                            setNotice({ type: 'err', text: err?.message || 'Role update failed.' });
                          }
                        }}
                        className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                      >
                        {['REGISTERED_USER', 'STUDENT', 'STAFF', 'COURSE_MANAGER', 'INSTRUCTOR', 'ADMIN', 'SUPER_ADMIN'].map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextStatus = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
                          await platformApi.updateUserAdmin(u.id, { status: nextStatus });
                          loadGovernanceData();
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold cursor-pointer ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {u.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: BROADCAST, SETTINGS & AUDIT LEDGER */}
      {activeTab === 'governance' && isPrivilegedAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await platformApi.broadcastNotification(broadcast);
                setBroadcast({ title: '', message: '', recipientRole: 'ALL', category: 'ANNOUNCEMENT' });
                setNotice({ type: 'ok', text: 'System announcement broadcasted cleanly.' });
              } catch (err: any) {
                setNotice({ type: 'err', text: err?.message || 'Broadcast failed.' });
              }
            }}
            className="lg:col-span-5 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-3 text-xs"
          >
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-2">
              <Megaphone className="w-4 h-4 text-amber-400" />
              <span>Broadcast Notification</span>
            </h3>
            <input
              type="text"
              required
              placeholder="Announcement Title *"
              value={broadcast.title}
              onChange={(e) => setBroadcast((p) => ({ ...p, title: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
            <select
              value={broadcast.recipientRole}
              onChange={(e) => setBroadcast((p) => ({ ...p, recipientRole: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            >
              <option value="ALL">All Users</option>
              <option value="STUDENT">Students</option>
              <option value="REGISTERED_USER">Applicants</option>
              <option value="STAFF">Staff</option>
              <option value="ADMIN">Administrators</option>
            </select>
            <textarea
              rows={3}
              required
              placeholder="Announcement message..."
              value={broadcast.message}
              onChange={(e) => setBroadcast((p) => ({ ...p, message: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
            <button type="submit" className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold uppercase rounded-lg cursor-pointer">
              Send Broadcast
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-2">
              <Settings className="w-4 h-4 text-amber-400" />
              <span>Platform Settings</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Platform Name</label>
                <input
                  type="text"
                  value={String(adminSettings.platformName || 'SWANNEXA')}
                  onChange={(e) => setAdminSettings((p) => ({ ...p, platformName: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Support Email</label>
                <input
                  type="email"
                  value={String(adminSettings.supportEmail || '')}
                  onChange={(e) => setAdminSettings((p) => ({ ...p, supportEmail: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await platformApi.updateSettings(adminSettings);
                setNotice({ type: 'ok', text: 'Platform settings updated cleanly.' });
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase rounded-lg cursor-pointer"
            >
              Save Settings
            </button>
          </div>

          <div className="lg:col-span-12 bg-[#080f24] border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>Security &amp; Audit Ledger ({auditLogs.length})</span>
            </h3>
            <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-lg flex flex-wrap justify-between gap-2">
                  <div>
                    <strong className="text-amber-300 font-mono">{log.event}</strong>
                    <span className="text-slate-400 ml-2">
                      Actor: {log.actorId || 'SYSTEM'} ({log.actorRole || 'SYS'})
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{log.createdAt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT COURSE MODAL */}
      {courseModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveCourse} className="bg-[#080f24] border border-blue-500/30 rounded-2xl max-w-xl w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-serif font-bold text-white">
                {editingCourse ? 'Edit Course Details' : 'Create Course & Dynamic Form'}
              </h3>
              <button type="button" onClick={() => setCourseModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Course Code *"
                value={courseForm.code}
                onChange={(e) => setCourseForm((p) => ({ ...p, code: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
              <input
                type="text"
                required
                placeholder="Course Title *"
                value={courseForm.title}
                onChange={(e) => setCourseForm((p) => ({ ...p, title: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
              <input
                type="text"
                placeholder="Category"
                value={courseForm.category}
                onChange={(e) => setCourseForm((p) => ({ ...p, category: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
              <select
                value={courseForm.level}
                onChange={(e) => setCourseForm((p) => ({ ...p, level: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              >
                <option value="BEGINNER">BEGINNER</option>
                <option value="INTERMEDIATE">INTERMEDIATE</option>
                <option value="DIPLOMA">DIPLOMA</option>
                <option value="ADVANCED">ADVANCED</option>
              </select>
              <input
                type="text"
                placeholder="Duration"
                value={courseForm.duration}
                onChange={(e) => setCourseForm((p) => ({ ...p, duration: e.target.value }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
              <input
                type="number"
                placeholder="Fee (INR)"
                value={courseForm.feeInr}
                onChange={(e) => setCourseForm((p) => ({ ...p, feeInr: Number(e.target.value || 0) }))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Course description..."
              value={courseForm.description}
              onChange={(e) => setCourseForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCourseModalOpen(false)} className="px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 bg-amber-500 text-black font-bold uppercase rounded-lg cursor-pointer">
                Save Course
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BLOB DOCUMENT PREVIEW */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080f24] border border-blue-500/30 rounded-2xl max-w-4xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-sm font-serif font-bold text-white truncate">{previewDoc.title}</h4>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewDoc.url);
                  setPreviewDoc(null);
                }}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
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
