/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Send,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Printer,
  ShieldCheck,
  QrCode,
  Clock,
  Plus,
  Search,
  RefreshCw,
  AlertTriangle,
  History,
  FileBadge,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  CertificateRequest,
  LetterCategory,
  LetterTemplate,
  LetterWorkflowStatus,
} from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface BonafideLettersPortalProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  onRefreshAllData?: () => void;
}

const STATUS_BADGE: Record<LetterWorkflowStatus, string> = {
  SUBMITTED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  TUTOR_VERIFIED: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  HOD_VERIFIED: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  OFFICE_PROCESSED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PRINCIPAL_APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  RETURNED: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

function DeterministicQrGrid({ code }: { code: string }) {
  const cells = useMemo(() => {
    const size = 9;
    const grid: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isCorner =
          (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
        if (isCorner) {
          const inner = r === 1 && c === 1 || r === 1 && c === size - 2 || r === size - 2 && c === 1;
          const border = r === 0 || c === 0 || r === 2 || c === 2 || r === size - 1 || c === size - 1 || c === size - 3 || r === size - 3;
          grid.push(inner || border);
        } else {
          const bit = ((hash >>> ((r * size + c) % 31)) ^ (r * 7 + c * 13)) & 1;
          grid.push(bit === 1);
        }
      }
    }
    return grid;
  }, [code]);

  return (
    <div className="p-2 bg-white rounded-lg border border-slate-300 inline-block">
      <div className="grid grid-cols-9 gap-0.5 w-20 h-20">
        {cells.map((filled, idx) => (
          <div key={idx} className={filled ? 'bg-slate-900 rounded-[1px]' : 'bg-transparent'} />
        ))}
      </div>
    </div>
  );
}

export default function BonafideLettersPortal({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  onRefreshAllData,
}: BonafideLettersPortalProps) {
  const [subTab, setSubTab] = useState<'requests' | 'apply' | 'templates'>('requests');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [templates, setTemplates] = useState<LetterTemplate[]>([]);
  const [requests, setRequests] = useState<CertificateRequest[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});
  const [auditModalReq, setAuditModalReq] = useState<CertificateRequest | null>(null);
  const [printPreviewReq, setPrintPreviewReq] = useState<CertificateRequest | null>(null);

  // Student Apply Form
  const [formState, setFormState] = useState({
    templateId: '',
    category: 'BONAFIDE' as LetterCategory,
    studentName: currentUser.name || '',
    registerNumber: 'SWX26CS001',
    departmentName: 'Computer Science & Engineering',
    courseName: 'B.Sc Applied AI & Cloud Engineering',
    semesterLabel: 'Semester 4',
    purpose: '',
    addressedTo: '',
    customDetails: '',
  });

  // Template Creator Form
  const [tplForm, setTplForm] = useState({
    code: '',
    title: '',
    category: 'BONAFIDE' as LetterCategory,
    bodyTemplate:
      'This is to certify that {{studentName}} (Reg No: {{registerNumber}}) is a bonafide student of {{courseName}} ({{semesterLabel}}) in the Department of {{departmentName}}. Issued for {{purpose}}.',
    requiresTutorVerify: true,
    requiresHodVerify: true,
    requiresOfficeProcess: true,
  });

  const role = (currentUser.role || '').toUpperCase();
  const canManageTemplates = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'OFFICE_STAFF', 'ADMIN'].includes(role);
  const isStaffApprover = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'TUTOR', 'INSTRUCTOR', 'COURSE_DIRECTOR', 'OFFICE_STAFF', 'ADMIN'].includes(role);

  const loadData = async () => {
    setLoading(true);
    try {
      const ws = await fetchErpWorkspace({ institutionId, isDemo: isDemoSandbox });
      setTemplates(ws.letterTemplates || []);
      setRequests(ws.certificateRequests || []);
      if (!formState.templateId && ws.letterTemplates?.[0]) {
        setFormState((prev) => ({
          ...prev,
          templateId: ws.letterTemplates[0].id,
          category: ws.letterTemplates[0].category,
        }));
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load letters module.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [institutionId, isDemoSandbox]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusyId('submit-new');
    try {
      const res = await erpMutate<{ request: CertificateRequest }>(
        '/api/erp/letters/requests',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          ...formState,
          studentId: currentUser.id,
        }
      );
      setRequests((prev) => [res.request, ...prev]);
      setFormState((prev) => ({ ...prev, purpose: '', addressedTo: '', customDetails: '' }));
      setNotice({ type: 'ok', text: `Request ${res.request.requestNo} submitted to verification pipeline.` });
      setSubTab('requests');
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to submit request.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleTransition = async (req: CertificateRequest, nextStatus: LetterWorkflowStatus) => {
    setNotice(null);
    setBusyId(req.id);
    try {
      const res = await erpMutate<{ request: CertificateRequest }>(
        `/api/erp/letters/requests/${req.id}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        {
          workflowStatus: nextStatus,
          remarks: remarkDrafts[req.id] || `Processed by ${currentUser.name} (${role})`,
        }
      );
      setRequests((prev) => prev.map((r) => (r.id === req.id ? res.request : r)));
      setNotice({ type: 'ok', text: `${res.request.requestNo} updated to ${nextStatus.replace(/_/g, ' ')}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Workflow action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusyId('save-tpl');
    try {
      const res = await erpMutate<{ template: LetterTemplate }>(
        '/api/erp/letters/templates',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        tplForm
      );
      setTemplates((prev) => [res.template, ...prev.filter((t) => t.id !== res.template.id)]);
      setTplForm((p) => ({ ...p, code: '', title: '' }));
      setNotice({ type: 'ok', text: `Template "${res.template.title}" saved cleanly.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save letter template.' });
    } finally {
      setBusyId(null);
    }
  };

  const interpolateCertificateBody = (req: CertificateRequest): string => {
    const matchedTpl = templates.find((t) => t.id === req.templateId || t.category === req.category);
    const base =
      matchedTpl?.bodyTemplate ||
      'This is to certify that {{studentName}} (Reg No: {{registerNumber}}) is a bonafide scholar of {{courseName}} ({{semesterLabel}}) in the Department of {{departmentName}}. Issued for {{purpose}}.';
    return base
      .replace(/\{\{studentName\}\}/g, req.studentName)
      .replace(/\{\{registerNumber\}\}/g, req.registerNumber)
      .replace(/\{\{courseName\}\}/g, req.courseName)
      .replace(/\{\{semesterLabel\}\}/g, req.semesterLabel)
      .replace(/\{\{departmentName\}\}/g, req.departmentName)
      .replace(/\{\{purpose\}\}/g, req.purpose)
      .replace(/\{\{addressedTo\}\}/g, req.addressedTo || 'Whomsoever It May Concern');
  };

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (role === 'STUDENT' || role === 'PARENT') {
        const matchesOwn =
          r.studentId === currentUser.id ||
          r.studentName.toLowerCase().includes((currentUser.name || '').split(' ')[0].toLowerCase());
        if (!matchesOwn && !isDemoSandbox) return false;
      }
      if (statusFilter !== 'ALL' && r.workflowStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        r.requestNo.toLowerCase().includes(q) ||
        r.studentName.toLowerCase().includes(q) ||
        r.registerNumber.toLowerCase().includes(q) ||
        r.purpose.toLowerCase().includes(q)
      );
    });
  }, [requests, searchQuery, statusFilter, role, currentUser]);

  const counts = useMemo(() => {
    return {
      total: requests.length,
      pending: requests.filter((r) => !['PRINCIPAL_APPROVED', 'REJECTED'].includes(r.workflowStatus)).length,
      issued: requests.filter((r) => r.workflowStatus === 'PRINCIPAL_APPROVED').length,
    };
  }, [requests]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="no-print bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileBadge className="w-5 h-5 text-amber-400" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-300">
              MODULE 01 · DIGITAL DOCUMENT REGISTRY
            </span>
          </div>
          <h2 className="text-xl font-serif font-bold text-white">
            Request Letter &amp; Multi-Stage Approval Management
          </h2>
          <p className="text-xs text-slate-400">
            End-to-end Bonafide, Study Certificate, and Internship NOC issuance with Tutor → HOD → Office → Principal QR verification seals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              subTab === 'requests'
                ? 'bg-blue-500/20 text-blue-200 border-blue-400/50'
                : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Verification Queue ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('apply')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
              subTab === 'apply'
                ? 'bg-amber-500 text-black border-amber-400 font-bold'
                : 'bg-[#0b132b] text-amber-200 border-amber-500/30 hover:bg-amber-500/15'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            New Request Letter
          </button>
          {canManageTemplates && (
            <button
              type="button"
              onClick={() => setSubTab('templates')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                subTab === 'templates'
                  ? 'bg-violet-500/20 text-violet-200 border-violet-400/50'
                  : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              Letter Templates ({templates.length})
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="p-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 hover:text-white cursor-pointer"
            title="Refresh registry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-4">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Total Requests</p>
          <p className="text-2xl font-bold text-white mt-1">{counts.total}</p>
        </div>
        <div className="bg-[#060b1d] border border-amber-500/25 rounded-xl p-4">
          <p className="text-[10px] font-mono uppercase tracking-wider text-amber-300">In Verification Pipeline</p>
          <p className="text-2xl font-bold text-amber-200 mt-1">{counts.pending}</p>
        </div>
        <div className="bg-[#060b1d] border border-emerald-500/25 rounded-xl p-4">
          <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-300">Digitally Signed &amp; Issued</p>
          <p className="text-2xl font-bold text-emerald-200 mt-1">{counts.issued}</p>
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
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-[10px] font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* SUBTAB 1: REQUESTS PIPELINE */}
      {subTab === 'requests' && !printPreviewReq && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-grow">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Request No, Student Name, Register No, or Purpose..."
                className="w-full bg-[#060b1d] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-[#060b1d] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
            >
              <option value="ALL">All Stages</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="TUTOR_VERIFIED">Tutor Verified</option>
              <option value="HOD_VERIFIED">HOD Verified</option>
              <option value="OFFICE_PROCESSED">Office Processed</option>
              <option value="PRINCIPAL_APPROVED">Principal Approved</option>
              <option value="RETURNED">Returned</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400 bg-[#060b1d] border border-slate-800 rounded-xl">
              Loading institutional letter requests...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 bg-[#060b1d] border border-slate-800 rounded-xl">
              No certificate or official letter requests match your current filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-[#060b1d] border border-slate-800 hover:border-blue-500/30 rounded-xl p-5 space-y-4 transition-colors"
                >
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded">
                          {req.requestNo}
                        </span>
                        <span className="text-[10px] font-mono uppercase text-blue-300 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded">
                          {req.category.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${STATUS_BADGE[req.workflowStatus]}`}
                        >
                          {req.workflowStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white">
                        {req.studentName} · <span className="font-mono text-slate-300">{req.registerNumber}</span>
                      </h3>
                      <p className="text-xs text-slate-400">
                        {req.courseName} ({req.semesterLabel}) · {req.departmentName}
                      </p>
                      <p className="text-xs text-slate-200 pt-1">
                        <strong className="text-slate-400">Purpose:</strong> {req.purpose}
                        {req.addressedTo ? ` · Addressed To: ${req.addressedTo}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAuditModalReq(req)}
                        className="px-2.5 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 rounded-lg text-[11px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5 text-blue-400" />
                        Audit ({req.auditTrail?.length || 0})
                      </button>

                      <button
                        type="button"
                        onClick={() => setPrintPreviewReq(req)}
                        className="px-2.5 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 rounded-lg text-[11px] font-mono text-blue-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {req.workflowStatus === 'PRINCIPAL_APPROVED' ? 'Official Certificate / PDF' : 'Draft Preview'}
                      </button>
                    </div>
                  </div>

                  {/* Stage Indicator Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80 text-[10px] font-mono">
                    <div className={`p-2 rounded border ${req.tutorRemark || ['TUTOR_VERIFIED', 'HOD_VERIFIED', 'OFFICE_PROCESSED', 'PRINCIPAL_APPROVED'].includes(req.workflowStatus) ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-[#0b132b] border-slate-800 text-slate-500'}`}>
                      1. Tutor Verify
                    </div>
                    <div className={`p-2 rounded border ${req.hodRemark || ['HOD_VERIFIED', 'OFFICE_PROCESSED', 'PRINCIPAL_APPROVED'].includes(req.workflowStatus) ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-[#0b132b] border-slate-800 text-slate-500'}`}>
                      2. HOD Verify
                    </div>
                    <div className={`p-2 rounded border ${req.officeRemark || ['OFFICE_PROCESSED', 'PRINCIPAL_APPROVED'].includes(req.workflowStatus) ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-[#0b132b] border-slate-800 text-slate-500'}`}>
                      3. Office Dispatch
                    </div>
                    <div className={`p-2 rounded border ${req.workflowStatus === 'PRINCIPAL_APPROVED' ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 font-bold' : 'bg-[#0b132b] border-slate-800 text-slate-500'}`}>
                      4. Principal QR Seal
                    </div>
                  </div>

                  {/* QR Verification Summary if Approved */}
                  {req.workflowStatus === 'PRINCIPAL_APPROVED' && req.digitalSignatureHash && (
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-lg flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-emerald-200">
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        QR Seal: <strong>{req.qrVerificationCode}</strong>
                      </span>
                      <span>SHA-256 Sig: {req.digitalSignatureHash}</span>
                    </div>
                  )}

                  {/* Staff Verification Action Row */}
                  {isStaffApprover && req.workflowStatus !== 'PRINCIPAL_APPROVED' && req.workflowStatus !== 'REJECTED' && (
                    <div className="pt-3 border-t border-slate-800 flex flex-col lg:flex-row lg:items-center gap-2.5">
                      <input
                        type="text"
                        value={remarkDrafts[req.id] || ''}
                        onChange={(e) => setRemarkDrafts((p) => ({ ...p, [req.id]: e.target.value }))}
                        placeholder="Optional verification remark..."
                        className="flex-grow bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
                      />
                      <div className="flex flex-wrap gap-2">
                        {(role === 'TUTOR' || role === 'INSTRUCTOR' || role === 'COURSE_DIRECTOR' || role === 'SUPER_ADMIN' || role === 'ADMIN') &&
                          req.workflowStatus === 'SUBMITTED' && (
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleTransition(req, 'TUTOR_VERIFIED')}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Tutor Verify
                            </button>
                          )}
                        {(role === 'HOD' || role === 'SUPER_ADMIN' || role === 'ADMIN') &&
                          ['SUBMITTED', 'TUTOR_VERIFIED'].includes(req.workflowStatus) && (
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleTransition(req, 'HOD_VERIFIED')}
                              className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              HOD Verify
                            </button>
                          )}
                        {(role === 'OFFICE_STAFF' || role === 'ADMIN' || role === 'SUPER_ADMIN') &&
                          ['SUBMITTED', 'TUTOR_VERIFIED', 'HOD_VERIFIED'].includes(req.workflowStatus) && (
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleTransition(req, 'OFFICE_PROCESSED')}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs cursor-pointer"
                            >
                              Office Process
                            </button>
                          )}
                        {['PRINCIPAL', 'MD', 'SUPER_ADMIN', 'ADMIN'].includes(role) && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleTransition(req, 'PRINCIPAL_APPROVED')}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Principal Approve &amp; Sign
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleTransition(req, 'RETURNED')}
                          className="px-2.5 py-1.5 bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-300 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Return
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleTransition(req, 'REJECTED')}
                          className="px-2.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: NEW APPLICATION FORM */}
      {subTab === 'apply' && !printPreviewReq && (
        <form
          onSubmit={handleSubmitRequest}
          className="bg-[#060b1d] border border-blue-500/20 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h3 className="text-base font-serif font-bold text-white">Apply for Official Institutional Certificate / Letter</h3>
            <p className="text-xs text-slate-400">
              Requests pass automatically through Tutor → HOD → Office Registry → Principal Approval with QR digital signatures.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Letter Template</label>
              <select
                value={formState.templateId}
                onChange={(e) => {
                  const tpl = templates.find((t) => t.id === e.target.value);
                  setFormState((p) => ({
                    ...p,
                    templateId: e.target.value,
                    category: tpl?.category || p.category,
                  }));
                }}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} · {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Certificate Category</label>
              <select
                value={formState.category}
                onChange={(e) => setFormState((p) => ({ ...p, category: e.target.value as LetterCategory }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              >
                <option value="BONAFIDE">Bonafide Certificate</option>
                <option value="STUDY_CERTIFICATE">Study &amp; Conduct Certificate</option>
                <option value="INTERNSHIP_PERMISSION">Internship / Industrial Training NOC</option>
                <option value="OFFICIAL_REQUEST">Official Institutional Request Letter</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Student Full Name</label>
              <input
                type="text"
                required
                value={formState.studentName}
                onChange={(e) => setFormState((p) => ({ ...p, studentName: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Register Number</label>
              <input
                type="text"
                required
                value={formState.registerNumber}
                onChange={(e) => setFormState((p) => ({ ...p, registerNumber: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono uppercase"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Department</label>
              <input
                type="text"
                required
                value={formState.departmentName}
                onChange={(e) => setFormState((p) => ({ ...p, departmentName: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Course &amp; Semester</label>
              <input
                type="text"
                required
                value={formState.courseName}
                onChange={(e) => setFormState((p) => ({ ...p, courseName: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <label className="text-[10px] font-mono uppercase text-slate-400">Purpose / Reason</label>
              <input
                type="text"
                required
                placeholder="e.g. Passport Renewal, Education Bank Loan, Summer Internship NOC..."
                value={formState.purpose}
                onChange={(e) => setFormState((p) => ({ ...p, purpose: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <label className="text-[10px] font-mono uppercase text-slate-400">Addressed To (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Branch Manager, State Bank of India / HR Lead, Apex Cloud Systems"
                value={formState.addressedTo}
                onChange={(e) => setFormState((p) => ({ ...p, addressedTo: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setSubTab('requests')}
              className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'submit-new'}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {busyId === 'submit-new' ? 'Submitting...' : 'Submit Official Request'}
            </button>
          </div>
        </form>
      )}

      {/* SUBTAB 3: TEMPLATES MANAGER */}
      {subTab === 'templates' && canManageTemplates && !printPreviewReq && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveTemplate}
            className="lg:col-span-5 bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4 text-xs"
          >
            <h3 className="text-sm font-serif font-bold text-white">Create Letter Template</h3>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Template Code</label>
              <input
                type="text"
                required
                placeholder="BON-VISA-04"
                value={tplForm.code}
                onChange={(e) => setTplForm((p) => ({ ...p, code: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono uppercase"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Template Title</label>
              <input
                type="text"
                required
                placeholder="Visa & Embassy Verification Bonafide"
                value={tplForm.title}
                onChange={(e) => setTplForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">Category</label>
              <select
                value={tplForm.category}
                onChange={(e) => setTplForm((p) => ({ ...p, category: e.target.value as LetterCategory }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              >
                <option value="BONAFIDE">Bonafide</option>
                <option value="STUDY_CERTIFICATE">Study Certificate</option>
                <option value="INTERNSHIP_PERMISSION">Internship Permission</option>
                <option value="OFFICIAL_REQUEST">Official Request</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">
                Body Template (supports {'{{studentName}}'}, {'{{registerNumber}}'}, {'{{courseName}}'}, {'{{purpose}}'})
              </label>
              <textarea
                rows={4}
                required
                value={tplForm.bodyTemplate}
                onChange={(e) => setTplForm((p) => ({ ...p, bodyTemplate: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={busyId === 'save-tpl'}
              className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer"
            >
              {busyId === 'save-tpl' ? 'Saving...' : 'Publish Letter Template'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {templates.map((t) => (
              <div key={t.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-amber-300">{t.code}</span>
                  <span className="text-[10px] font-mono text-blue-300">{t.category}</span>
                </div>
                <h4 className="text-sm font-bold text-white">{t.title}</h4>
                <p className="text-xs text-slate-300 leading-relaxed">{t.bodyTemplate}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRINTABLE OFFICIAL CERTIFICATE VIEW */}
      {printPreviewReq && (
        <div className="space-y-4">
          <div className="no-print flex items-center justify-between bg-[#060b1d] border border-blue-500/30 rounded-xl p-4">
            <span className="text-xs text-slate-200 font-mono">
              Document Preview · {printPreviewReq.requestNo}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save Official PDF
              </button>
              <button
                type="button"
                onClick={() => setPrintPreviewReq(null)}
                className="px-3 py-1.5 bg-[#0b132b] border border-slate-700 text-slate-200 rounded-lg text-xs cursor-pointer"
              >
                Back to Queue
              </button>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-xl p-10 max-w-3xl mx-auto border-4 border-double border-slate-800 shadow-2xl space-y-8">
            <div className="border-b-2 border-slate-800 pb-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                  OFFICE OF THE PRINCIPAL &amp; ACADEMIC REGISTRAR
                </p>
                <h1 className="text-2xl font-serif font-bold text-slate-950">{institutionName}</h1>
                <p className="text-xs text-slate-600">Official Institutional Certificate Registry</p>
              </div>
              <div className="text-right font-mono text-xs">
                <p className="font-bold">Ref: {printPreviewReq.requestNo}</p>
                <p className="text-slate-600">
                  Date: {(printPreviewReq.issuedAt || printPreviewReq.updatedAt).split('T')[0]}
                </p>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-lg font-serif font-bold uppercase tracking-wider underline underline-offset-8">
                {printPreviewReq.category.replace(/_/g, ' ')}
              </h2>
            </div>

            {printPreviewReq.addressedTo && (
              <p className="text-sm font-semibold text-slate-800">To: {printPreviewReq.addressedTo}</p>
            )}

            <p className="text-base leading-8 text-slate-800 font-serif">
              {interpolateCertificateBody(printPreviewReq)}
            </p>

            <div className="pt-8 border-t border-slate-300 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
              <div className="flex items-center gap-3">
                <DeterministicQrGrid
                  code={printPreviewReq.qrVerificationCode || printPreviewReq.requestNo}
                />
                <div className="text-[11px] font-mono text-slate-600 space-y-0.5">
                  <p className="font-bold text-slate-900 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5" />
                    {printPreviewReq.workflowStatus === 'PRINCIPAL_APPROVED'
                      ? 'VERIFIED OFFICIAL DOCUMENT'
                      : 'DRAFT / PROVISIONAL PREVIEW'}
                  </p>
                  <p>Code: {printPreviewReq.qrVerificationCode || 'PENDING-FINAL-SEAL'}</p>
                  <p>SHA-256: {printPreviewReq.digitalSignatureHash || 'AWAITING_PRINCIPAL_SIGNATURE'}</p>
                </div>
              </div>

              <div className="text-right text-xs space-y-1">
                <p className="font-serif font-bold text-slate-900">Principal / Managing Director</p>
                <p className="text-slate-600">{institutionName}</p>
                <p className="text-[10px] font-mono text-emerald-700 font-bold">
                  Status: {printPreviewReq.workflowStatus.replace(/_/g, ' ')}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AUDIT TRAIL MODAL */}
      {auditModalReq && (
        <div className="no-print fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                Verification Audit Trail · {auditModalReq.requestNo}
              </h3>
              <button
                type="button"
                onClick={() => setAuditModalReq(null)}
                className="text-xs font-mono text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {(auditModalReq.auditTrail || []).map((step, i) => (
                <div key={i} className="p-3 bg-[#0b132b] border border-slate-800 rounded-lg text-xs space-y-1">
                  <div className="flex justify-between font-mono text-[10px] text-slate-400">
                    <span className="text-amber-300 font-bold">{step.action}</span>
                    <span>{step.timestamp.replace('T', ' ').slice(0, 16)}</span>
                  </div>
                  <p className="text-slate-200 font-semibold">
                    {step.actorName} ({step.actorRole})
                  </p>
                  {step.remarks && <p className="text-slate-400">{step.remarks}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
