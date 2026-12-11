/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Layers,
  Copy,
  CheckCircle2,
  Printer,
  Plus,
  Archive,
  Send,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  CourseBlueprint,
  CourseOutcomeSpec,
  SyllabusDocument,
  SyllabusUnit,
} from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface CourseSyllabusCreatorPortalProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  onRefreshAllData?: () => void;
}

export default function CourseSyllabusCreatorPortal({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  onRefreshAllData,
}: CourseSyllabusCreatorPortalProps) {
  const [subTab, setSubTab] = useState<'courses' | 'syllabus'>('courses');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [courses, setCourses] = useState<CourseBlueprint[]>([]);
  const [syllabi, setSyllabi] = useState<SyllabusDocument[]>([]);
  const [printSyllabus, setPrintSyllabus] = useState<SyllabusDocument | null>(null);

  // Course Creator Form
  const [courseForm, setCourseForm] = useState({
    code: '',
    title: '',
    departmentName: 'Computer Science & Engineering',
    durationLabel: '3 Years · 6 Semesters',
    totalSemesters: 6,
    totalCredits: 120,
    courseDirectorName: currentUser.name || 'Prof. Deepa Krishnan',
    tutorName: 'Suresh Menon',
    description: '',
    subjectLine: 'CS501 | Neural Systems & Cloud Engineering | Sem 5 | 4',
  });

  // Syllabus Creator Form
  const [sylForm, setSylForm] = useState({
    courseBlueprintId: '',
    courseTitle: 'B.Sc Applied AI & Cloud Engineering',
    semesterNumber: 4,
    subjectCode: '',
    subjectTitle: '',
    credits: 4,
    theoryHours: 45,
    practicalHours: 15,
    unitTitle: 'Foundations & System Architecture',
    unitTopics: 'Core Principles, Architectural Patterns, Performance Analysis',
    unitObjectives: 'Design scalable solutions, Evaluate system reliability',
    co1Statement: 'Apply theoretical principles to engineer modular production software.',
    co1Po1: 3 as 1 | 2 | 3,
    co1Po2: 2 as 1 | 2 | 3,
    co1Po3: 2 as 1 | 2 | 3,
    referencesText: 'Kleppmann — Designing Data-Intensive Applications',
  });

  const role = (currentUser.role || '').toUpperCase();
  const canAuthor = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'COURSE_DIRECTOR', 'TUTOR', 'INSTRUCTOR', 'TRAINER', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);
  const canApprove = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);

  const loadData = async () => {
    setLoading(true);
    try {
      const ws = await fetchErpWorkspace({ institutionId, isDemo: isDemoSandbox });
      setCourses(ws.courseBlueprints || []);
      setSyllabi(ws.syllabusDocuments || []);
      if (ws.courseBlueprints?.length) {
        setSylForm((p) => ({
          ...p,
          courseBlueprintId: p.courseBlueprintId || ws.courseBlueprints[0].id,
          courseTitle: p.courseTitle || ws.courseBlueprints[0].title,
        }));
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load courses & syllabi.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [institutionId, isDemoSandbox]);

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const subjects = courseForm.subjectLine
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => {
          const [code, title, sem, cr] = line.split('|').map((s) => s.trim());
          return {
            id: `sub-${Date.now()}-${i}`,
            code: (code || `SUB-${i + 1}`).toUpperCase(),
            title: title || 'Core Subject',
            semesterNumber: Number(String(sem || '1').replace(/\D/g, '')) || 1,
            credits: Number(cr) || 4,
            teachingHours: 60,
            facultyName: currentUser.name,
          };
        });

      const res = await erpMutate<{ courseBlueprint: CourseBlueprint }>(
        '/api/erp/courses-blueprint',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          code: courseForm.code,
          title: courseForm.title,
          departmentName: courseForm.departmentName,
          durationLabel: courseForm.durationLabel,
          totalSemesters: courseForm.totalSemesters,
          totalCredits: courseForm.totalCredits,
          courseDirectorName: courseForm.courseDirectorName,
          tutorName: courseForm.tutorName,
          description: courseForm.description,
          subjects,
          approvalStatus: 'HOD_PENDING',
        }
      );
      setCourses((prev) => [res.courseBlueprint, ...prev]);
      setCourseForm((p) => ({ ...p, code: '', title: '', description: '' }));
      setNotice({ type: 'ok', text: `Course "${res.courseBlueprint.title}" created.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save course blueprint.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicateCourse = async (id: string) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ courseBlueprint: CourseBlueprint }>(
        `/api/erp/courses-blueprint/${id}/duplicate`,
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {}
      );
      setCourses((prev) => [res.courseBlueprint, ...prev]);
      setNotice({ type: 'ok', text: `Duplicated as ${res.courseBlueprint.code}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Duplication failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionCourse = async (
    id: string,
    approvalStatus: CourseBlueprint['approvalStatus'],
    publishedToStudents?: boolean
  ) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ courseBlueprint: CourseBlueprint }>(
        `/api/erp/courses-blueprint/${id}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { approvalStatus, publishedToStudents }
      );
      setCourses((prev) => prev.map((c) => (c.id === id ? res.courseBlueprint : c)));
      setNotice({ type: 'ok', text: `Course status updated to ${approvalStatus}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const units: SyllabusUnit[] = [
        {
          id: `u-${Date.now()}`,
          unitNumber: 1,
          title: sylForm.unitTitle,
          hours: Math.max(10, Math.round(sylForm.theoryHours / 3)),
          topics: sylForm.unitTopics.split(',').map((s) => s.trim()).filter(Boolean),
          subtopics: ['Case Studies', 'Practical Implementation'],
          learningObjectives: sylForm.unitObjectives.split(',').map((s) => s.trim()).filter(Boolean),
        },
      ];
      const courseOutcomes: CourseOutcomeSpec[] = [
        {
          code: 'CO1',
          statement: sylForm.co1Statement,
          poMapping: { PO1: sylForm.co1Po1, PO2: sylForm.co1Po2, PO3: sylForm.co1Po3 },
        },
      ];
      const res = await erpMutate<{ syllabus: SyllabusDocument }>(
        '/api/erp/syllabi',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          courseBlueprintId: sylForm.courseBlueprintId,
          courseTitle: sylForm.courseTitle,
          semesterNumber: sylForm.semesterNumber,
          subjectCode: sylForm.subjectCode,
          subjectTitle: sylForm.subjectTitle,
          credits: sylForm.credits,
          theoryHours: sylForm.theoryHours,
          practicalHours: sylForm.practicalHours,
          programmeOutcomes: [
            'PO1: Engineering Knowledge & Reasoning',
            'PO2: System Design & Analytical Problem Solving',
            'PO3: Modern Tooling & Professional Ethics',
          ],
          courseOutcomes,
          units,
          readingReferences: sylForm.referencesText.split('\n').map((s) => s.trim()).filter(Boolean),
          approvalStatus: 'DRAFT',
        }
      );
      setSyllabi((prev) => [res.syllabus, ...prev]);
      setSylForm((p) => ({ ...p, subjectCode: '', subjectTitle: '' }));
      setNotice({ type: 'ok', text: `Syllabus ${res.syllabus.subjectCode} (v${res.syllabus.versionNumber}) created.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to create syllabus.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionSyllabus = async (
    id: string,
    approvalStatus: SyllabusDocument['approvalStatus']
  ) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ syllabus: SyllabusDocument }>(
        `/api/erp/syllabi/${id}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { approvalStatus }
      );
      setSyllabi((prev) => prev.map((s) => (s.id === id ? res.syllabus : s)));
      setNotice({ type: 'ok', text: `Syllabus updated to ${approvalStatus}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update syllabus status.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-400" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-blue-300">
              MODULES 08 &amp; 09 · CURRICULUM ARCHITECTURE
            </span>
          </div>
          <h2 className="text-xl font-serif font-bold text-white">
            Course Creator &amp; Outcome-Based Syllabus Builder
          </h2>
          <p className="text-xs text-slate-400">
            Design degree/diploma programmes, map units &amp; CO-PO attainment matrices, route through HOD &amp; Principal approval, and publish printable PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPrintSyllabus(null);
              setSubTab('courses');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'courses'
                ? 'bg-blue-500/20 text-blue-200 border-blue-400/50'
                : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Course Creator ({courses.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintSyllabus(null);
              setSubTab('syllabus');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'syllabus'
                ? 'bg-amber-500 text-black border-amber-400 font-bold'
                : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Online Syllabus &amp; CO-PO ({syllabi.length})
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`no-print p-3 rounded-lg border text-xs flex items-center justify-between ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-[10px] font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* SUBTAB 1: COURSE CREATOR */}
      {subTab === 'courses' && !printSyllabus && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {courses.map((c) => (
              <div key={c.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded">
                      {c.code}
                    </span>
                    <h3 className="text-base font-bold text-white mt-1">{c.title}</h3>
                    <p className="text-xs text-slate-400">
                      {c.departmentName} · {c.durationLabel} · {c.totalCredits} Credits
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      c.approvalStatus === 'PUBLISHED'
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    {c.approvalStatus}
                  </span>
                </div>

                <p className="text-xs text-slate-300">{c.description}</p>
                <p className="text-[11px] font-mono text-slate-400">
                  Director: {c.courseDirectorName} · Tutor: {c.tutorName} · Enrolled: {c.enrolledStudentIds.length} students
                </p>

                {c.subjects.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                    {c.subjects.map((sub) => (
                      <div key={sub.id} className="p-2 bg-[#0b132b] border border-slate-800 rounded text-[11px]">
                        <span className="font-mono text-sky-300 font-bold">{sub.code}</span> · {sub.title} (Sem {sub.semesterNumber}, {sub.credits} Cr)
                      </div>
                    ))}
                  </div>
                )}

                {canAuthor && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDuplicateCourse(c.id)}
                      className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Duplicate
                    </button>
                    {canApprove && c.approvalStatus !== 'PUBLISHED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransitionCourse(c.id, 'PUBLISHED', true)}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold cursor-pointer"
                      >
                        Approve &amp; Publish to Students
                      </button>
                    )}
                    {canApprove && c.approvalStatus !== 'ARCHIVED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransitionCourse(c.id, 'ARCHIVED', false)}
                        className="px-2.5 py-1 bg-slate-800 text-slate-300 rounded text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3 h-3" /> Archive
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {canAuthor && (
            <form onSubmit={handleSaveCourse} className="lg:col-span-5 bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 space-y-3 text-xs h-fit">
              <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                Design New Degree / Studio Course
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. MCA26)"
                  value={courseForm.code}
                  onChange={(e) => setCourseForm((p) => ({ ...p, code: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono uppercase"
                />
                <input
                  type="text"
                  required
                  placeholder="Programme Title"
                  value={courseForm.title}
                  onChange={(e) => setCourseForm((p) => ({ ...p, title: e.target.value }))}
                  className="col-span-2 bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={courseForm.departmentName}
                  onChange={(e) => setCourseForm((p) => ({ ...p, departmentName: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
                <input
                  type="text"
                  value={courseForm.durationLabel}
                  onChange={(e) => setCourseForm((p) => ({ ...p, durationLabel: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Programme overview..."
                value={courseForm.description}
                onChange={(e) => setCourseForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-slate-400">Subjects (Code | Title | Sem | Credits)</label>
                <textarea
                  rows={3}
                  value={courseForm.subjectLine}
                  onChange={(e) => setCourseForm((p) => ({ ...p, subjectLine: e.target.value }))}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>
              <button type="submit" disabled={busy} className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer">
                Submit Course Blueprint
              </button>
            </form>
          )}
        </div>
      )}

      {/* SUBTAB 2: ONLINE SYLLABUS & CO-PO MATRIX */}
      {subTab === 'syllabus' && !printSyllabus && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {syllabi.map((s) => (
              <div key={s.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-300">{s.subjectCode}</span>
                      <span className="text-[10px] font-mono text-slate-400">v{s.versionNumber} · Sem {s.semesterNumber} · {s.credits} Credits</span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-0.5">{s.subjectTitle}</h3>
                    <p className="text-xs text-slate-400">{s.courseTitle} · Theory {s.theoryHours}h / Practical {s.practicalHours}h</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded text-[10px] font-mono">
                      {s.approvalStatus}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPrintSyllabus(s)}
                      className="px-2.5 py-1 bg-blue-600/20 border border-blue-500/40 text-blue-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> PDF View
                    </button>
                  </div>
                </div>

                {/* CO-PO Matrix */}
                {s.courseOutcomes.length > 0 && (
                  <div className="overflow-x-auto border border-slate-800 rounded-lg">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#0b132b] text-slate-400 font-mono">
                        <tr>
                          <th className="p-2">CO</th>
                          <th className="p-2">Outcome Statement</th>
                          <th className="p-2 text-center">PO1</th>
                          <th className="p-2 text-center">PO2</th>
                          <th className="p-2 text-center">PO3</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.courseOutcomes.map((co) => (
                          <tr key={co.code} className="border-t border-slate-800/70">
                            <td className="p-2 font-mono font-bold text-amber-300">{co.code}</td>
                            <td className="p-2 text-slate-200">{co.statement}</td>
                            <td className="p-2 text-center font-mono text-sky-300">{co.poMapping.PO1 || '-'}</td>
                            <td className="p-2 text-center font-mono text-sky-300">{co.poMapping.PO2 || '-'}</td>
                            <td className="p-2 text-center font-mono text-sky-300">{co.poMapping.PO3 || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-2">
                  {s.units.map((u) => (
                    <div key={u.id} className="p-3 bg-[#0b132b] border border-slate-800 rounded-lg text-xs">
                      <p className="font-bold text-white">Unit {u.unitNumber}: {u.title} ({u.hours} hrs)</p>
                      <p className="text-slate-400 mt-1">Topics: {u.topics.join(' · ')}</p>
                    </div>
                  ))}
                </div>

                {canApprove && s.approvalStatus !== 'PUBLISHED' && (
                  <div className="flex gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTransitionSyllabus(s.id, 'PUBLISHED')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold cursor-pointer"
                    >
                      Approve &amp; Publish Syllabus
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTransitionSyllabus(s.id, 'RETURNED')}
                      className="px-3 py-1.5 bg-orange-500/15 border border-orange-500/30 text-orange-300 rounded text-xs cursor-pointer"
                    >
                      Return
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {canAuthor && (
            <form onSubmit={handleSaveSyllabus} className="lg:col-span-5 bg-[#060b1d] border border-amber-500/25 rounded-xl p-5 space-y-3 text-xs h-fit">
              <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                Author Online Syllabus Document
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="CS405"
                  value={sylForm.subjectCode}
                  onChange={(e) => setSylForm((p) => ({ ...p, subjectCode: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono uppercase"
                />
                <input
                  type="text"
                  required
                  placeholder="Subject Title"
                  value={sylForm.subjectTitle}
                  onChange={(e) => setSylForm((p) => ({ ...p, subjectTitle: e.target.value }))}
                  className="col-span-2 bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Unit 1 Title"
                value={sylForm.unitTitle}
                onChange={(e) => setSylForm((p) => ({ ...p, unitTitle: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <textarea
                rows={2}
                placeholder="Comma-separated Unit Topics"
                value={sylForm.unitTopics}
                onChange={(e) => setSylForm((p) => ({ ...p, unitTopics: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <textarea
                rows={2}
                placeholder="Course Outcome CO1 statement"
                value={sylForm.co1Statement}
                onChange={(e) => setSylForm((p) => ({ ...p, co1Statement: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <label className="p-2 bg-[#0b132b] border border-slate-800 rounded text-center">
                  PO1 Map
                  <select
                    value={sylForm.co1Po1}
                    onChange={(e) => setSylForm((p) => ({ ...p, co1Po1: Number(e.target.value) as 1 | 2 | 3 }))}
                    className="w-full mt-1 bg-[#060b1d] border border-slate-700 rounded px-1 py-1 text-white"
                  >
                    <option value={1}>1 (Low)</option>
                    <option value={2}>2 (Mod)</option>
                    <option value={3}>3 (High)</option>
                  </select>
                </label>
                <label className="p-2 bg-[#0b132b] border border-slate-800 rounded text-center">
                  PO2 Map
                  <select
                    value={sylForm.co1Po2}
                    onChange={(e) => setSylForm((p) => ({ ...p, co1Po2: Number(e.target.value) as 1 | 2 | 3 }))}
                    className="w-full mt-1 bg-[#060b1d] border border-slate-700 rounded px-1 py-1 text-white"
                  >
                    <option value={1}>1 (Low)</option>
                    <option value={2}>2 (Mod)</option>
                    <option value={3}>3 (High)</option>
                  </select>
                </label>
                <label className="p-2 bg-[#0b132b] border border-slate-800 rounded text-center">
                  PO3 Map
                  <select
                    value={sylForm.co1Po3}
                    onChange={(e) => setSylForm((p) => ({ ...p, co1Po3: Number(e.target.value) as 1 | 2 | 3 }))}
                    className="w-full mt-1 bg-[#060b1d] border border-slate-700 rounded px-1 py-1 text-white"
                  >
                    <option value={1}>1 (Low)</option>
                    <option value={2}>2 (Mod)</option>
                    <option value={3}>3 (High)</option>
                  </select>
                </label>
              </div>
              <button type="submit" disabled={busy} className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer">
                <Send className="w-3.5 h-3.5" /> Save Version &amp; Submit
              </button>
            </form>
          )}
        </div>
      )}

      {/* PRINTABLE SYLLABUS PDF VIEW */}
      {printSyllabus && (
        <div className="space-y-4">
          <div className="no-print flex justify-between items-center bg-[#060b1d] border border-slate-800 rounded-xl p-4">
            <span className="text-xs font-mono text-slate-200">Official Syllabus · {printSyllabus.subjectCode}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.print()} className="px-4 py-1.5 bg-amber-500 text-black font-bold rounded-lg text-xs cursor-pointer">
                Print / Save Syllabus PDF
              </button>
              <button type="button" onClick={() => setPrintSyllabus(null)} className="px-3 py-1.5 bg-[#0b132b] border border-slate-700 text-slate-200 rounded-lg text-xs cursor-pointer">
                Back
              </button>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-xl p-10 max-w-3xl mx-auto border border-slate-300 space-y-6">
            <div className="border-b-2 border-slate-900 pb-4">
              <p className="text-xs font-mono uppercase text-slate-500">{institutionName}</p>
              <h2 className="text-2xl font-serif font-bold">{printSyllabus.subjectCode}: {printSyllabus.subjectTitle}</h2>
              <p className="text-xs text-slate-600">{printSyllabus.courseTitle} · Semester {printSyllabus.semesterNumber} · {printSyllabus.credits} Credits · Version {printSyllabus.versionNumber}</p>
            </div>
            <div className="space-y-3">
              {printSyllabus.units.map((u) => (
                <div key={u.id} className="p-4 border border-slate-300 rounded">
                  <h4 className="font-bold">Unit {u.unitNumber}: {u.title} ({u.hours} Hours)</h4>
                  <p className="text-sm text-slate-700 mt-1">{u.topics.join(' · ')}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-300 pt-4 text-xs text-slate-600">
              <p><strong>Exam Pattern:</strong> Internal {printSyllabus.examPattern.internalMarks} + External {printSyllabus.examPattern.externalMarks} + Practical {printSyllabus.examPattern.practicalMarks} ({printSyllabus.examPattern.passCriteria})</p>
              <p className="mt-1"><strong>References:</strong> {printSyllabus.readingReferences.join(' | ')}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
