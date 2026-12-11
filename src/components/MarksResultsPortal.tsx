/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Upload,
  Lock,
  CheckCircle2,
  RotateCcw,
  Printer,
  FileSpreadsheet,
  Sliders,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  GradingScaleConfig,
  MarksEntry,
  RevaluationRequest,
} from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface MarksResultsPortalProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  onRefreshAllData?: () => void;
}

export default function MarksResultsPortal({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  onRefreshAllData,
}: MarksResultsPortalProps) {
  const [subTab, setSubTab] = useState<'ledger' | 'marksheet' | 'revaluation' | 'grading'>('ledger');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [scales, setScales] = useState<GradingScaleConfig[]>([]);
  const [marks, setMarks] = useState<MarksEntry[]>([]);
  const [revaluations, setRevaluations] = useState<RevaluationRequest[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [subjectFilter, setSubjectFilter] = useState('ALL');

  const [markForm, setMarkForm] = useState({
    semesterNumber: 4,
    courseCode: 'BSC-AI-2026',
    subjectCode: 'CS401',
    subjectName: 'Cloud & Distributed AI Systems',
    credits: 4,
    studentName: '',
    registerNumber: '',
    departmentName: 'Computer Science & Engineering',
    internalMarks: 16,
    assignmentMarks: 8,
    seminarMarks: 8,
    practicalMarks: 15,
    externalMarks: 35,
  });

  const [csvImportText, setCsvImportText] = useState(
    'SWX26CS004,Arjun Menon,CS401,17,8,8,16,38'
  );

  const [revalReason, setRevalReason] = useState('');
  const [revalTargetId, setRevalTargetId] = useState('');
  const [revalType, setRevalType] = useState<RevaluationRequest['requestType']>('REVALUATION');

  const role = (currentUser.role || '').toUpperCase();
  const isStudentOrParent = role === 'STUDENT' || role === 'PARENT';
  const canEnterMarks = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'EXAM_CONTROLLER', 'COURSE_DIRECTOR', 'INSTRUCTOR', 'TRAINER', 'ADMIN'].includes(role);
  const canLockOrPublish = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'EXAM_CONTROLLER', 'ADMIN'].includes(role);
  const canHodReview = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'EXAM_CONTROLLER', 'ADMIN'].includes(role);

  useEffect(() => {
    if (isStudentOrParent) setSubTab('marksheet');
  }, [isStudentOrParent]);

  const loadData = async () => {
    setLoading(true);
    try {
      const ws = await fetchErpWorkspace({ institutionId, isDemo: isDemoSandbox });
      setScales(ws.gradingScales || []);
      setMarks(ws.marksEntries || []);
      setRevaluations(ws.revaluationRequests || []);
      if (ws.marksEntries?.length && !revalTargetId) {
        setRevalTargetId(ws.marksEntries[0].id);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load marks & examination results.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [institutionId, isDemoSandbox]);

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ entry: MarksEntry }>(
        '/api/erp/marks',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        markForm
      );
      setMarks((prev) => [res.entry, ...prev.filter((m) => m.id !== res.entry.id)]);
      setMarkForm((p) => ({ ...p, studentName: '', registerNumber: '' }));
      setNotice({
        type: 'ok',
        text: `Saved ${res.entry.registerNumber} (${res.entry.subjectCode}): ${res.entry.totalObtained}/${res.entry.maxMarks} · Grade ${res.entry.letterGrade}`,
      });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save marks.' });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkCsvImport = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const entries = csvImportText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [reg, name, subCode, intr, asgn, sem, prac, ext] = line.split(',').map((s) => s.trim());
          return {
            registerNumber: reg,
            studentName: name,
            subjectCode: subCode || 'CS401',
            subjectName: 'Imported Subject',
            semesterNumber: 4,
            internalMarks: Number(intr || 0),
            assignmentMarks: Number(asgn || 0),
            seminarMarks: Number(sem || 0),
            practicalMarks: Number(prac || 0),
            externalMarks: Number(ext || 0),
          };
        });
      const res = await erpMutate<{ count: number }>(
        '/api/erp/marks/bulk',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        { entries }
      );
      await loadData();
      setNotice({ type: 'ok', text: `Bulk CSV imported ${res.count} student mark record(s).` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'CSV import failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleWorkflowTransition = async (targetStatus: MarksEntry['workflowStatus']) => {
    const ids = selectedIds.length > 0 ? selectedIds : marks.map((m) => m.id);
    if (ids.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ updatedCount: number }>(
        '/api/erp/marks/workflow',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        { entryIds: ids, targetStatus }
      );
      await loadData();
      setSelectedIds([]);
      setNotice({ type: 'ok', text: `Transitioned ${res.updatedCount} mark record(s) to ${targetStatus}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Workflow update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestRevaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revalTargetId) return;
    setBusy(true);
    try {
      const res = await erpMutate<{ request: RevaluationRequest }>(
        '/api/erp/revaluations',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        { marksEntryId: revalTargetId, requestType: revalType, reason: revalReason }
      );
      setRevaluations((prev) => [res.request, ...prev]);
      setRevalReason('');
      setNotice({ type: 'ok', text: `Revaluation ticket ${res.request.id} submitted.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to submit revaluation request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewRevaluation = async (
    id: string,
    status: RevaluationRequest['status'],
    revisedExternalMarks?: number
  ) => {
    setBusy(true);
    try {
      await erpMutate(
        `/api/erp/revaluations/${id}/review`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { status, revisedExternalMarks }
      );
      await loadData();
      setNotice({ type: 'ok', text: `Revaluation updated to ${status}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Review failed.' });
    } finally {
      setBusy(false);
    }
  };

  const publishedMarks = useMemo(() => marks.filter((m) => m.workflowStatus === 'PUBLISHED'), [marks]);
  const studentPublished = useMemo(() => {
    if (!isStudentOrParent) return publishedMarks;
    return publishedMarks.filter(
      (m) =>
        m.studentId === currentUser.id ||
        m.studentName.toLowerCase().includes((currentUser.name || '').split(' ')[0].toLowerCase()) ||
        isDemoSandbox
    );
  }, [publishedMarks, isStudentOrParent, currentUser, isDemoSandbox]);

  const sgpaStats = useMemo(() => {
    const targetList = studentPublished.filter((m) => m.registerNumber === (studentPublished[0]?.registerNumber || 'SWX26CS001'));
    const totalCredits = targetList.reduce((s, m) => s + m.credits, 0);
    const weightedPoints = targetList.reduce((s, m) => s + m.gradePoints * m.credits, 0);
    const sgpa = totalCredits > 0 ? Math.round((weightedPoints / totalCredits) * 100) / 100 : 0;
    const arrears = targetList.filter((m) => m.passStatus === 'ARREAR').length;
    return { sgpa, totalCredits, arrears, rows: targetList };
  }, [studentPublished]);

  const passRate = useMemo(() => {
    if (marks.length === 0) return 0;
    return Math.round((marks.filter((m) => m.passStatus === 'PASS').length / marks.length) * 100);
  }, [marks]);

  const subjects = useMemo(() => Array.from(new Set(marks.map((m) => m.subjectCode))), [marks]);

  return (
    <div className="space-y-6">
      <div className="no-print bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-300">
              MODULE 10 · EXAMINATION MARKS &amp; RESULTS ENGINE
            </span>
          </div>
          <h2 className="text-xl font-serif font-bold text-white">
            Marks Entry, Grading Policy, GPA Marksheets &amp; Revaluation
          </h2>
          <p className="text-xs text-slate-400">
            Strict Draft → HOD Scrutiny → Exam Controller Lock → Principal Publish governance with CSV import &amp; SGPA calculation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isStudentOrParent && (
            <button
              type="button"
              onClick={() => setSubTab('ledger')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                subTab === 'ledger' ? 'bg-blue-500/20 text-blue-200 border-blue-400/50' : 'bg-[#0b132b] text-slate-300 border-slate-700'
              }`}
            >
              Marks Ledger ({marks.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('marksheet')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'marksheet' ? 'bg-amber-500 text-black border-amber-400 font-bold' : 'bg-[#0b132b] text-slate-300 border-slate-700'
            }`}
          >
            Results &amp; Marksheet
          </button>
          <button
            type="button"
            onClick={() => setSubTab('revaluation')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'revaluation' ? 'bg-violet-500/20 text-violet-200 border-violet-400/50' : 'bg-[#0b132b] text-slate-300 border-slate-700'
            }`}
          >
            Revaluation ({revaluations.length})
          </button>
          {!isStudentOrParent && (
            <button
              type="button"
              onClick={() => setSubTab('grading')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                subTab === 'grading' ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' : 'bg-[#0b132b] text-slate-300 border-slate-700'
              }`}
            >
              Grading Policy
            </button>
          )}
          <button type="button" onClick={loadData} className="p-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`no-print p-3 rounded-lg border text-xs flex items-center justify-between ${
            notice.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-[10px] font-mono underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {/* SUBTAB 1: FACULTY MARKS LEDGER + WORKFLOW */}
      {subTab === 'ledger' && !isStudentOrParent && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-4">
              <p className="text-[10px] font-mono text-slate-400">TOTAL ENTRIES</p>
              <p className="text-2xl font-bold text-white">{marks.length}</p>
            </div>
            <div className="bg-[#060b1d] border border-emerald-500/25 rounded-xl p-4">
              <p className="text-[10px] font-mono text-emerald-300">OVERALL PASS RATE</p>
              <p className="text-2xl font-bold text-emerald-200">{passRate}%</p>
            </div>
            <div className="bg-[#060b1d] border border-amber-500/25 rounded-xl p-4">
              <p className="text-[10px] font-mono text-amber-300">PUBLISHED RESULTS</p>
              <p className="text-2xl font-bold text-amber-200">{publishedMarks.length}</p>
            </div>
            <div className="bg-[#060b1d] border border-rose-500/25 rounded-xl p-4">
              <p className="text-[10px] font-mono text-rose-300">ARREARS FLAGGED</p>
              <p className="text-2xl font-bold text-rose-200">{marks.filter((m) => m.passStatus === 'ARREAR').length}</p>
            </div>
          </div>

          <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
                >
                  <option value="ALL">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <span className="text-xs font-mono text-slate-400">
                  Selected: {selectedIds.length || 'All'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                {canEnterMarks && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleWorkflowTransition('SUBMITTED_TO_HOD')}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Submit to HOD
                  </button>
                )}
                {canHodReview && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleWorkflowTransition('RETURNED_FOR_CORRECTION')}
                    className="px-3 py-1.5 bg-orange-500/15 border border-orange-500/30 text-orange-300 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Return for Correction
                  </button>
                )}
                {canLockOrPublish && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleWorkflowTransition('CONTROLLER_LOCKED')}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Controller Lock
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleWorkflowTransition('PUBLISHED')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Publish Results
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                    <th className="py-2 pr-2">Sel</th>
                    <th className="py-2 pr-3">Reg No</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Subject</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2 pr-3">Grade</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Workflow</th>
                  </tr>
                </thead>
                <tbody>
                  {marks
                    .filter((m) => subjectFilter === 'ALL' || m.subjectCode === subjectFilter)
                    .map((m) => (
                      <tr key={m.id} className="border-b border-slate-800/60">
                        <td className="py-2 pr-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(m.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                              )
                            }
                          />
                        </td>
                        <td className="py-2 pr-3 font-mono text-sky-300">{m.registerNumber}</td>
                        <td className="py-2 pr-3 font-semibold text-white">{m.studentName}</td>
                        <td className="py-2 pr-3 font-mono">{m.subjectCode}</td>
                        <td className="py-2 pr-3 font-mono font-bold text-white">{m.totalObtained}/{m.maxMarks}</td>
                        <td className="py-2 pr-3 font-mono text-amber-300 font-bold">{m.letterGrade} ({m.gradePoints})</td>
                        <td className="py-2 pr-3 font-mono">
                          <span className={m.passStatus === 'PASS' ? 'text-emerald-300' : 'text-rose-400 font-bold'}>
                            {m.passStatus}
                          </span>
                        </td>
                        <td className="py-2 font-mono text-[10px] text-slate-300">
                          {m.isLocked && <Lock className="w-3 h-3 inline mr-1 text-amber-400" />}
                          {m.workflowStatus}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {canEnterMarks && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleSaveMark} className="bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-serif font-bold text-white">Individual Faculty Marks Entry</h3>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Register Number (e.g. SWX26CS005)"
                    value={markForm.registerNumber}
                    onChange={(e) => setMarkForm((p) => ({ ...p, registerNumber: e.target.value }))}
                    className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Student Name"
                    value={markForm.studentName}
                    onChange={(e) => setMarkForm((p) => ({ ...p, studentName: e.target.value }))}
                    className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Subject Code"
                    value={markForm.subjectCode}
                    onChange={(e) => setMarkForm((p) => ({ ...p, subjectCode: e.target.value }))}
                    className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase"
                  />
                  <input
                    type="number"
                    min={0}
                    max={60}
                    placeholder="External (out of 50)"
                    value={markForm.externalMarks}
                    onChange={(e) => setMarkForm((p) => ({ ...p, externalMarks: Number(e.target.value) }))}
                    className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                  />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer">
                  Save Marks Entry
                </button>
              </form>

              <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  CSV Bulk Marks Import
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">Format: RegNo, Name, SubjectCode, Internal, Assign, Seminar, Practical, External</p>
                <textarea
                  rows={3}
                  value={csvImportText}
                  onChange={(e) => setCsvImportText(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleBulkCsvImport}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Import CSV Batch
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: OFFICIAL MARKSHEET & SGPA */}
      {subTab === 'marksheet' && (
        <div className="space-y-4">
          <div className="no-print flex justify-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print Official Marksheet
            </button>
          </div>
          <div className="bg-white text-slate-900 rounded-xl p-8 max-w-3xl mx-auto border-2 border-slate-800 space-y-6">
            <div className="border-b-2 border-slate-800 pb-4 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-serif font-bold">{institutionName}</h2>
                <p className="text-xs font-mono uppercase text-slate-600">STATEMENT OF GRADES &amp; SGPA TRANSCRIPT</p>
              </div>
              <div className="text-right font-mono text-xs">
                <p className="font-bold">SGPA: {sgpaStats.sgpa.toFixed(2)}</p>
                <p className="text-slate-600">Credits Earned: {sgpaStats.totalCredits} · Arrears: {sgpaStats.arrears}</p>
              </div>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-800 font-mono uppercase">
                  <th className="py-2">Code</th>
                  <th className="py-2">Course Title</th>
                  <th className="py-2 text-center">Credits</th>
                  <th className="py-2 text-center">Marks</th>
                  <th className="py-2 text-center">Grade</th>
                  <th className="py-2 text-right">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {sgpaStats.rows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-300">
                    <td className="py-2 font-mono font-bold">{r.subjectCode}</td>
                    <td className="py-2">{r.subjectName}</td>
                    <td className="py-2 text-center font-mono">{r.credits}</td>
                    <td className="py-2 text-center font-mono">{r.totalObtained}/{r.maxMarks}</td>
                    <td className="py-2 text-center font-mono font-bold">{r.letterGrade}</td>
                    <td className="py-2 text-right font-mono font-bold">{r.passStatus}</td>
                  </tr>
                ))}
                {sgpaStats.rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">No published marksheets available yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: REVALUATION WORKFLOW */}
      {subTab === 'revaluation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            {revaluations.map((rev) => (
              <div key={rev.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-bold text-amber-300">{rev.requestType} · {rev.subjectCode}</span>
                  <span className="px-2 py-0.5 bg-[#0b132b] border border-slate-700 rounded font-mono">{rev.status}</span>
                </div>
                <p className="text-white font-semibold">{rev.studentName} ({rev.registerNumber}) — Previous Total: {rev.previousMarks}</p>
                <p className="text-slate-400">{rev.reason}</p>
                {canLockOrPublish && (rev.status === 'REQUESTED' || rev.status === 'UNDER_REVIEW') && (
                  <div className="flex gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleReviewRevaluation(rev.id, 'NO_CHANGE')}
                      className="px-3 py-1 bg-slate-800 text-slate-200 rounded cursor-pointer"
                    >
                      Close (No Change)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewRevaluation(rev.id, 'REVISED', 38)}
                      className="px-3 py-1 bg-emerald-600 text-white font-bold rounded cursor-pointer"
                    >
                      Mark Revised (+4 External)
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleRequestRevaluation} className="lg:col-span-5 bg-[#060b1d] border border-violet-500/25 rounded-xl p-5 space-y-3 text-xs h-fit">
            <h3 className="text-sm font-serif font-bold text-white">Submit Revaluation / Retotaling Request</h3>
            <select
              value={revalTargetId}
              onChange={(e) => setRevalTargetId(e.target.value)}
              className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
            >
              {marks.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.registerNumber} · {m.subjectCode} ({m.totalObtained}/{m.maxMarks})
                </option>
              ))}
            </select>
            <select
              value={revalType}
              onChange={(e) => setRevalType(e.target.value as any)}
              className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
            >
              <option value="REVALUATION">Revaluation</option>
              <option value="RETOTALING">Retotaling</option>
              <option value="PHOTOCOPY">Answer Script Photocopy</option>
            </select>
            <textarea
              rows={3}
              required
              placeholder="Reason for revaluation..."
              value={revalReason}
              onChange={(e) => setRevalReason(e.target.value)}
              className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
            />
            <button type="submit" disabled={busy} className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-lg cursor-pointer">
              Submit Ticket
            </button>
          </form>
        </div>
      )}

      {/* SUBTAB 4: GRADING SCALE */}
      {subTab === 'grading' && !isStudentOrParent && (
        <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            Institutional Outcome-Based Grading Scale
          </h3>
          {scales.map((sc) => (
            <div key={sc.id} className="space-y-3 text-xs">
              <p className="text-slate-300">
                <strong>{sc.programmeName}</strong> · Passing Min: {sc.passingPercentage}% · Split: {sc.internalWeightage}% Internal / {sc.externalWeightage}% External
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {sc.bands.map((b) => (
                  <div key={b.grade} className="p-3 bg-[#0b132b] border border-slate-800 rounded-lg text-center">
                    <p className="text-base font-mono font-bold text-amber-300">{b.grade}</p>
                    <p className="text-[11px] text-white font-mono">≥ {b.minPercentage}%</p>
                    <p className="text-[10px] text-slate-400">GP {b.gradePoint}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
