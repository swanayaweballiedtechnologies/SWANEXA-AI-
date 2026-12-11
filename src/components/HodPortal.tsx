/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Layers,
  Calendar,
  Users,
  Handshake,
  CheckCircle2,
  ShieldCheck,
  Plus,
  FileText,
  UploadCloud,
  Scale,
  Eye,
  Download,
  X,
} from 'lucide-react';
import {
  SwanayaDatabase,
  User,
  Course,
  Subject,
  Instructor,
  ClassSchedule,
  CourseSelectionRegistration,
  IndustryTieUp,
  Student,
  CondonationPolicy,
  CondonationRequest,
  FeeDocument,
  FeeDocumentCategory,
} from '../db/mockDb';
import { getAuthToken } from '../utils/authSession';
import {
  DOCUMENT_CATEGORY_LABELS,
  readPdfFileAsDataUrl,
  fetchAuthenticatedPdfPreview,
  type PdfPreviewState,
} from '../utils/feeDocuments';

interface HodPortalProps {
  currentUser: User;
  onRefreshAllData: () => void;
  onNavigate?: (tab: string) => void;
}

export default function HodPortal({
  currentUser,
  onRefreshAllData,
  onNavigate,
}: HodPortalProps) {
  const [subjects] = useState<Subject[]>(() => SwanayaDatabase.get<Subject[]>('subjects') || []);
  const [courses] = useState<Course[]>(() => SwanayaDatabase.get<Course[]>('courses') || []);
  const [instructors] = useState<Instructor[]>(() => SwanayaDatabase.get<Instructor[]>('instructors') || []);
  const [classes, setClasses] = useState<ClassSchedule[]>(() => SwanayaDatabase.get<ClassSchedule[]>('classes') || []);
  const [students] = useState<Student[]>(() => SwanayaDatabase.get<Student[]>('students') || []);
  const [courseRegs, setCourseRegs] = useState<CourseSelectionRegistration[]>(
    () => SwanayaDatabase.get<CourseSelectionRegistration[]>('courseRegistrations') || []
  );
  const [tieUps, setTieUps] = useState<IndustryTieUp[]>(
    () => SwanayaDatabase.get<IndustryTieUp[]>('industryTieUps') || []
  );

  const [newTieUpName, setNewTieUpName] = useState('');
  const [newTieUpSector, setNewTieUpSector] = useState('AI & Cloud Engineering');
  const [newTieUpSeats, setNewTieUpSeats] = useState(20);
  const [hodNotice, setHodNotice] = useState<string | null>(null);

  const tenantId = SwanayaDatabase.getActiveTenant()?.id || 'ten-swanaya-academy';
  const [condonationPolicy, setCondonationPolicy] = useState<CondonationPolicy | null>(() => {
    const list = SwanayaDatabase.get<CondonationPolicy[]>('condonationPolicies') || [];
    return list[0] || null;
  });
  const [condonationRequests, setCondonationRequests] = useState<CondonationRequest[]>(
    () => SwanayaDatabase.get<CondonationRequest[]>('condonationRequests') || []
  );
  const [documents, setDocuments] = useState<FeeDocument[]>(
    () => SwanayaDatabase.get<FeeDocument[]>('feeDocuments') || []
  );
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewState | null>(null);

  // HOD Educational PDF Upload Form
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<FeeDocumentCategory>('EDUCATIONAL_PDF');
  const [docCourseId, setDocCourseId] = useState('');
  const [docFile, setDocFile] = useState<{ dataUrl: string; fileName: string; sizeBytes: number } | null>(null);
  const [docUploading, setDocUploading] = useState(false);

  useEffect(() => {
    const token = getAuthToken();
    const isDemo = Boolean(
      currentUser?.isDemo ||
        tenantId === 'ten-demo-sandbox' ||
        tenantId === 'ten-early-college' ||
        tenantId === 'ten-early-academy'
    );
    fetch(`/api/fees/overview?tenantId=${encodeURIComponent(tenantId)}${isDemo ? '&environment=DEMO' : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.ok) return;
        if (data.condonationPolicy) {
          setCondonationPolicy(data.condonationPolicy);
          SwanayaDatabase.set('condonationPolicies', [data.condonationPolicy]);
        }
        if (Array.isArray(data.condonationRequests)) {
          setCondonationRequests(data.condonationRequests);
          SwanayaDatabase.set('condonationRequests', data.condonationRequests);
        }
        if (Array.isArray(data.documents)) {
          setDocuments(data.documents);
          SwanayaDatabase.set('feeDocuments', data.documents);
        }
      })
      .catch(() => {});
  }, [tenantId]);

  const atRiskStudents = students.filter((s) => (Number(s.attendancePercentage) || 100) < 80);

  const handleHodReviewCondonation = async (req: CondonationRequest, decision: 'HOD_RECOMMENDED' | 'REJECTED') => {
    const token = getAuthToken();
    let updated: CondonationRequest = {
      ...req,
      status: decision,
      hodRemarks: decision === 'HOD_RECOMMENDED' ? 'Recommended by HOD for Final Condonation Decision' : 'Returned by HOD',
      hodReviewedBy: currentUser.name,
      hodReviewedAt: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0],
    };

    if (token) {
      try {
        const res = await fetch(`/api/fees/condonation-requests/${req.id}/review`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            decision,
            remarks: updated.hodRemarks,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setHodNotice(data.error || 'Unable to save HOD review.');
          return;
        }
        updated = data.request;
      } catch {
        setHodNotice('Network error while updating condonation petition.');
        return;
      }
    }

    const next = condonationRequests.map((r) => (r.id === req.id ? updated : r));
    setCondonationRequests(next);
    SwanayaDatabase.set('condonationRequests', next);
    setHodNotice(
      decision === 'HOD_RECOMMENDED'
        ? `Recommended condonation petition for ${req.studentName} to Principal / Finance Desk.`
        : `Rejected condonation petition for ${req.studentName}.`
    );
    onRefreshAllData();
  };

  const handleHodPdfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await readPdfFileAsDataUrl(file);
      setDocFile(parsed);
      if (!docTitle.trim()) setDocTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
    } catch (err: any) {
      setHodNotice(err?.message || 'Only valid PDF files under 5 MB are allowed.');
    }
  };

  const handleHodUploadEduPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !docTitle.trim()) {
      setHodNotice('Select a .pdf file and enter a title first.');
      return;
    }
    setDocUploading(true);
    try {
      const crs = courses.find((c) => c.id === docCourseId);
      const token = getAuthToken();
      let saved: FeeDocument | null = null;
      if (token) {
        const res = await fetch('/api/fees/documents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            title: docTitle.trim(),
            category: docCategory,
            courseId: docCourseId || undefined,
            courseName: crs ? `${crs.code} · ${crs.name}` : undefined,
            department: currentUser.department,
            fileName: docFile.fileName,
            dataUrl: docFile.dataUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Upload rejected.');
        saved = data.document;
      } else {
        saved = {
          id: `doc-${Date.now()}`,
          tenantId,
          title: docTitle.trim(),
          category: docCategory,
          courseId: docCourseId || undefined,
          courseName: crs ? `${crs.code} · ${crs.name}` : undefined,
          department: currentUser.department,
          fileName: docFile.fileName,
          fileSizeBytes: docFile.sizeBytes,
          mimeType: 'application/pdf',
          dataUrl: docFile.dataUrl,
          uploadedBy: currentUser.name,
          uploadedByRole: 'HOD',
          uploadedByUserId: currentUser.id,
          createdAt: new Date().toISOString().split('T')[0],
        };
      }
      const nextDocs = [saved!, ...documents];
      setDocuments(nextDocs);
      SwanayaDatabase.set('feeDocuments', nextDocs);
      setDocTitle('');
      setDocFile(null);
      setHodNotice(`Published Educational PDF "${saved!.title}".`);
    } catch (err: any) {
      setHodNotice(err?.message || 'Unable to upload Educational PDF.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleOpenPdf = async (doc: FeeDocument) => {
    try {
      const preview = await fetchAuthenticatedPdfPreview(doc, tenantId);
      setPdfPreview(preview);
    } catch (err: any) {
      setHodNotice(err?.message || 'Could not load PDF document.');
    }
  };

  const handleVerifyCourseSelection = (regId: string) => {
    const updated = courseRegs.map((r) =>
      r.id === regId
        ? {
            ...r,
            status: 'DEPARTMENT_VERIFIED' as const,
            departmentVerificationStatus: 'VERIFIED' as const,
            departmentVerifiedBy: currentUser.name,
            departmentVerifiedRole: 'HOD',
            departmentVerifiedAt: new Date().toISOString().split('T')[0],
          }
        : r
    );
    SwanayaDatabase.set('courseRegistrations', updated);
    setCourseRegs(updated);
    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'HOD_COURSE_VERIFIED',
      `Verified course registration ${regId}`
    );
    setHodNotice(`Verified course registration ${regId} at HOD desk.`);
    onRefreshAllData();
  };

  const handleAddTieUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTieUpName.trim()) return;
    const entry: IndustryTieUp = {
      id: `tie-${Date.now()}`,
      partnerName: newTieUpName.trim(),
      sector: newTieUpSector.trim(),
      tieUpType: 'INTERNSHIP_TRACK',
      seatsAllocated: Number(newTieUpSeats) || 15,
      activeSince: new Date().toISOString().split('T')[0],
      coordinator: `${currentUser.name} (HOD)`,
      status: 'ACTIVE',
    };
    const next = [entry, ...tieUps];
    SwanayaDatabase.set('industryTieUps', next);
    setTieUps(next);
    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'INDUSTRY_TIEUP_ADDED',
      `Registered campus industry tie-up: ${entry.partnerName} (${entry.seatsAllocated} seats)`
    );
    setNewTieUpName('');
    setHodNotice(`Added industry tie-up with ${entry.partnerName}.`);
    onRefreshAllData();
  };

  const handleQuickAddTimetableSlot = () => {
    if (courses.length === 0 || subjects.length === 0) {
      setHodNotice('Please ensure at least one course and subject paper exist before adding timetable slots.');
      return;
    }
    const slot: ClassSchedule = {
      id: `cls-hod-${Date.now()}`,
      courseId: courses[0].id,
      batchId: SwanayaDatabase.get<any[]>('batches')?.[0]?.id || 'b-1',
      subjectId: subjects[0].id,
      instructorId: instructors[0]?.id || 'inst-1',
      date: new Date().toISOString().split('T')[0],
      startTime: '02:00 PM',
      endTime: '03:30 PM',
      room: 'Dept. Seminar Room 204',
      type: 'HYBRID',
    };
    const next = [slot, ...classes];
    SwanayaDatabase.set('classes', next);
    setClasses(next);
    SwanayaDatabase.log(currentUser.email, currentUser.name, 'TIMETABLE_SLOT_ADDED', `Scheduled ${subjects[0].code}`);
    setHodNotice(`Scheduled timetable session for ${subjects[0].name} at 02:00 PM.`);
    onRefreshAllData();
  };

  return (
    <div className="space-y-6">
      {/* Department Header */}
      <div className="glass-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-violet-400 font-semibold">
            <Layers className="w-4 h-4" />
            <span>Head of Department (HOD) Academic Desk</span>
          </div>
          <h2 className="text-2xl font-serif font-bold text-white">
            {currentUser.department || 'Academic Department Control'}
          </h2>
          <p className="text-xs text-slate-400">
            Manage faculty timetable allocation, syllabus coverage, course selection sign-offs, and department industry tie-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('events-venues')}
                className="px-4 py-2 bg-[#060b1d] hover:bg-slate-800 border border-amber-500/40 text-amber-200 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Dept Notices &amp; IV/LLL
              </button>
              <button
                type="button"
                onClick={() => onNavigate('course-syllabus-creator')}
                className="px-4 py-2 bg-[#060b1d] hover:bg-slate-800 border border-blue-500/40 text-blue-200 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Courses &amp; Syllabi
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bonafide-letters')}
                className="px-4 py-2 bg-[#060b1d] hover:bg-slate-800 border border-emerald-500/40 text-emerald-200 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Letters &amp; Approvals
              </button>
              <button
                type="button"
                onClick={() => onNavigate('course-timetable')}
                className="px-4 py-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Open Drag &amp; Drop Timetable Engine</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('course-verification')}
                className="px-4 py-2 bg-[#060b1d] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Open Full Verification Queue
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleQuickAddTimetableSlot}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Timetable Slot</span>
          </button>
        </div>
      </div>

      {hodNotice && (
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs flex items-center justify-between">
          <span>{hodNotice}</span>
          <button type="button" onClick={() => setHodNotice(null)} className="text-slate-400 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5 space-y-1.5">
          <span className="text-xs text-slate-400">Department Subjects</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-white">{subjects.length}</p>
          <p className="text-xs text-blue-400">{courses.length} active degree tracks</p>
        </div>
        <div className="glass-card rounded-2xl p-5 space-y-1.5">
          <span className="text-xs text-slate-400">Assigned Faculty &amp; Trainers</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-white">{instructors.length}</p>
          <p className="text-xs text-violet-300">{classes.length} scheduled timetable sessions</p>
        </div>
        <div className="glass-card rounded-2xl p-5 space-y-1.5">
          <span className="text-xs text-slate-400">Attendance Escalations (&lt;80%)</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-400">{atRiskStudents.length}</p>
          <p className="text-xs text-slate-400">Monitored from live class registers</p>
        </div>
        <div className="glass-card rounded-2xl p-5 space-y-1.5">
          <span className="text-xs text-slate-400">Active Industry Tie-Ups</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400">{tieUps.length}</p>
          <p className="text-xs text-slate-400">MoUs &amp; studio internship tracks</p>
        </div>
      </div>

      {/* Main Split Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Timetable & Faculty Allocation */}
        <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>Department Weekly Timetable</span>
            </h3>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">{classes.length} sessions</span>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('course-timetable')}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
                >
                  Open Scheduler &amp; Substitutes →
                </button>
              )}
            </div>
          </div>

          {classes.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No timetable sessions scheduled yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-3">Date &amp; Time</th>
                    <th className="py-2.5 pr-3">Subject</th>
                    <th className="py-2.5 pr-3">Faculty / Room</th>
                    <th className="py-2.5 text-right">Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {classes.map((cls) => {
                    const subj = subjects.find((s) => s.id === cls.subjectId);
                    const fac = instructors.find((i) => i.id === cls.instructorId);
                    return (
                      <tr key={cls.id} className="hover:bg-slate-900/40">
                        <td className="py-3 pr-3 font-mono tabular-nums text-slate-200">
                          <div>{cls.date}</div>
                          <div className="text-blue-400">{cls.startTime} – {cls.endTime}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-white">{subj?.name || cls.subjectId}</div>
                          <div className="text-slate-400 font-mono">{subj?.code || 'MODULE'}</div>
                        </td>
                        <td className="py-3 pr-3 text-slate-300">
                          <div>{fac?.name || 'Assigned Faculty'}</div>
                          <div className="text-slate-500">{cls.room}</div>
                        </td>
                        <td className="py-3 text-right font-mono text-violet-300">{cls.type}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pending HOD Course Selections */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Pending Department Course Verifications</span>
            </h4>
            {courseRegs.filter((r) => r.departmentVerificationStatus === 'PENDING').length === 0 ? (
              <p className="text-xs text-slate-400">All course selection requests are verified at department level.</p>
            ) : (
              <div className="space-y-2">
                {courseRegs
                  .filter((r) => r.departmentVerificationStatus === 'PENDING')
                  .slice(0, 4)
                  .map((reg) => (
                    <div
                      key={reg.id}
                      className="p-3 rounded-xl bg-[#050918]/80 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">{reg.studentName}</p>
                        <p className="text-slate-400">{reg.courseTitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleVerifyCourseSelection(reg.id)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Approve Dept
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Industry Tie-Ups & Student Escalations */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <Handshake className="w-4 h-4 text-sky-400" />
                <span>Department Industry Tie-Ups</span>
              </h3>
              <span className="text-xs text-slate-400 font-mono">{tieUps.length} active</span>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {tieUps.map((t) => (
                <div key={t.id} className="p-3 rounded-xl bg-[#050918]/70 border border-slate-800/80 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{t.partnerName}</span>
                    <span className="font-mono tabular-nums text-emerald-400">{t.seatsAllocated} seats</span>
                  </div>
                  <p className="text-slate-400">
                    {t.sector} · {t.tieUpType.replace('_', ' ')}
                  </p>
                </div>
              ))}
              {tieUps.length === 0 && (
                <p className="text-xs text-slate-400">No industry tie-ups added yet.</p>
              )}
            </div>

            <form onSubmit={handleAddTieUp} className="pt-3 border-t border-slate-800 space-y-2.5 text-xs">
              <p className="font-semibold text-slate-200">Register New Industry Tie-Up</p>
              <input
                type="text"
                required
                placeholder="Partner Organization Name"
                value={newTieUpName}
                onChange={(e) => setNewTieUpName(e.target.value)}
                className="w-full bg-[#050918] border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newTieUpSector}
                  onChange={(e) => setNewTieUpSector(e.target.value)}
                  placeholder="Sector"
                  className="bg-[#050918] border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="number"
                  min={1}
                  value={newTieUpSeats}
                  onChange={(e) => setNewTieUpSeats(Number(e.target.value))}
                  placeholder="Seats"
                  className="bg-[#050918] border border-slate-800 rounded-lg px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg font-semibold cursor-pointer transition-colors"
              >
                Add Tie-Up Partner
              </button>
            </form>
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-3">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-rose-400" />
              <span>Student Academic Escalations</span>
            </h3>
            {atRiskStudents.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>All enrolled scholars meet institutional attendance thresholds (≥80%).</span>
              </div>
            ) : (
              <div className="space-y-2">
                {atRiskStudents.map((st) => (
                  <div key={st.id} className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs flex justify-between">
                    <div>
                      <p className="font-semibold text-white">{st.name}</p>
                      <p className="text-slate-400">{st.studentId}</p>
                    </div>
                    <span className="font-mono font-bold text-rose-300">{st.attendancePercentage}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HOD Attendance Condonation Desk & Educational PDF Upload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-blue-400" />
              <span>Department Attendance Condonation Desk</span>
            </h3>
            {condonationPolicy?.policyDocumentId && (
              <button
                type="button"
                onClick={() => {
                  const polDoc = documents.find((d) => d.id === condonationPolicy.policyDocumentId);
                  if (polDoc) handleOpenPdf(polDoc);
                }}
                className="px-3 py-1 bg-[#050918] border border-blue-500/35 text-blue-300 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Condonation Policy PDF</span>
              </button>
            )}
          </div>

          {condonationPolicy && (
            <p className="text-[11px] text-slate-400">
              Minimum Threshold: <strong className="text-slate-200">{condonationPolicy.minRequiredAttendance}%</strong> ·
              Condonable Floor: <strong className="text-amber-300">{condonationPolicy.condonableMinAttendance}%</strong> · Base
              Fee: <strong className="text-slate-200">₹{condonationPolicy.baseCondonationFee.toLocaleString('en-IN')}</strong>
            </p>
          )}

          {condonationRequests.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No student attendance condonation petitions pending.</p>
          ) : (
            <div className="space-y-3">
              {condonationRequests.map((req) => {
                const proof = req.supportingDocId ? documents.find((d) => d.id === req.supportingDocId) : undefined;
                return (
                  <div key={req.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-white">{req.studentName}</p>
                        <p className="text-[11px] font-mono text-rose-400">Attendance: {req.currentAttendance}%</p>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-blue-300 font-bold">
                        {req.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-slate-300">{req.reason}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                      {proof ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPdf(proof)}
                          className="text-[11px] font-mono text-blue-300 underline flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>View Proof PDF</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-500">No PDF proof attached</span>
                      )}
                      {req.status === 'PENDING_HOD' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleHodReviewCondonation(req, 'HOD_RECOMMENDED')}
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Recommend
                          </button>
                          <button
                            type="button"
                            onClick={() => handleHodReviewCondonation(req, 'REJECTED')}
                            className="px-3 py-1 bg-rose-600/80 hover:bg-rose-500 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-serif font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <UploadCloud className="w-4 h-4 text-emerald-400" />
            <span>Upload Educational PDFs</span>
          </h3>
          <form onSubmit={handleHodUploadEduPdf} className="space-y-3 text-xs">
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as FeeDocumentCategory)}
              className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
            >
              <option value="EDUCATIONAL_PDF">Educational Study Material PDF</option>
              <option value="SYLLABUS_HANDBOOK">Syllabus &amp; Exam Handbook PDF</option>
            </select>
            <input
              type="text"
              required
              placeholder="Document Title (e.g. Semester 2 AI Lab Manual)"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
            />
            <select
              value={docCourseId}
              onChange={(e) => setDocCourseId(e.target.value)}
              className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
            >
              <option value="">All Department Programmes</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
            <label className="block border border-dashed border-slate-700 hover:border-blue-400 rounded-xl p-4 text-center cursor-pointer bg-[#050918]/60">
              <input type="file" accept="application/pdf,.pdf" onChange={handleHodPdfFileChange} className="sr-only" />
              <p className="font-semibold text-slate-200">{docFile ? docFile.fileName : 'Choose .pdf file (max 5 MB)'}</p>
            </label>
            <button
              type="submit"
              disabled={docUploading}
              className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold uppercase cursor-pointer"
            >
              {docUploading ? 'Uploading PDF...' : 'Publish Educational PDF'}
            </button>
          </form>

          {documents.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2 max-h-52 overflow-y-auto">
              {documents.slice(0, 6).map((doc) => (
                <div key={doc.id} className="p-2.5 rounded-lg bg-[#050918]/80 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{doc.title}</p>
                    <p className="text-[10px] font-mono text-slate-400">{DOCUMENT_CATEGORY_LABELS[doc.category]}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenPdf(doc)}
                    className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-blue-300 rounded text-[11px] cursor-pointer shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {pdfPreview && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/35 rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase text-blue-300 font-bold block">{pdfPreview.categoryLabel}</span>
                <h3 className="text-sm font-bold text-white">{pdfPreview.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <a href={pdfPreview.blobUrl} download={pdfPreview.fileName} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(pdfPreview.blobUrl);
                    setPdfPreview(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe src={pdfPreview.blobUrl} title={pdfPreview.title} className="w-full flex-grow rounded-xl bg-slate-900 border border-slate-800" />
          </div>
        </div>
      )}
    </div>
  );
}
