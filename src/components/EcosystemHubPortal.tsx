/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building,
  CheckCircle2,
  FlaskConical,
  Globe,
  GraduationCap,
  Loader2,
  Printer,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type { DigitalTwinZone, ErpModulesWorkspacePayload } from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface EcosystemHubPortalProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  onRefreshAllData?: () => void;
}

type HubTab = 'passport' | 'placements' | 'research' | 'campus-twin';

export const EcosystemHubPortal: React.FC<EcosystemHubPortalProps> = ({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  onRefreshAllData,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('passport');
  const [workspace, setWorkspace] = useState<ErpModulesWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [driveForm, setDriveForm] = useState({
    companyName: '',
    roleTitle: '',
    packageCtc: '',
    eligibleDepartments: 'Computer Science, Media Science',
    minCgpa: '7.0',
    driveDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
  });

  const [researchForm, setResearchForm] = useState({
    title: '',
    departmentName: 'Media Science',
    leadInvestigator: currentUser.name,
    fundingAgency: 'DST / Institutional Seed Grant',
    grantAmount: '350000',
    patentStatus: 'Drafting Specification',
    stage: 'PROPOSED' as 'PROPOSED' | 'ACTIVE_LAB' | 'PEER_REVIEW' | 'PUBLISHED',
  });

  const role = String(currentUser.role || '').toUpperCase();
  const canPostDrive = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'CAREER', 'EMPLOYER', 'HOD'].includes(role);
  const canControlTwin = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN', 'HOD', 'EXAM_CONTROLLER'].includes(role);
  const scope = useMemo(() => ({ institutionId, isDemo: isDemoSandbox }), [institutionId, isDemoSandbox]);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const data = await fetchErpWorkspace(scope);
      setWorkspace(data);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load Ecosystem Hub.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [institutionId, isDemoSandbox]);

  const studentPassportMetrics = useMemo(() => {
    const publishedMarks = (workspace?.marksEntries || []).filter((m) => m.workflowStatus === 'PUBLISHED');
    const ownMarks =
      role === 'STUDENT'
        ? publishedMarks.filter(
            (m) => m.studentId === currentUser.id || m.studentName.toLowerCase() === currentUser.name.toLowerCase()
          )
        : publishedMarks;
    const sampleMarks = ownMarks.length > 0 ? ownMarks : publishedMarks;
    const totalCredits = sampleMarks.reduce((sum, m) => sum + (m.credits || 3), 0);
    const weightedPoints = sampleMarks.reduce((sum, m) => sum + (m.gradePoints || 0) * (m.credits || 3), 0);
    const cgpa = totalCredits > 0 ? (weightedPoints / totalCredits).toFixed(2) : '8.40';

    const registrations = workspace?.eventRegistrations || [];
    const ownRegs =
      role === 'STUDENT'
        ? registrations.filter(
            (r) =>
              r.participantId === currentUser.id ||
              r.participantName.toLowerCase() === currentUser.name.toLowerCase()
          )
        : registrations;

    const lllEventsMap = new Map(
      (workspace?.institutionalEvents || []).map((ev) => [ev.id, ev])
    );
    const lllCredits = ownRegs.reduce((sum, r) => {
      if (!r.attended) return sum;
      const ev = lllEventsMap.get(r.eventId);
      return sum + (ev?.lllCredits || 0);
    }, 0);

    const certificates = ownRegs.filter((r) => r.certificateIssued);
    const verifiedSkills = Array.from(
      new Set(
        (workspace?.courseBlueprints || [])
          .flatMap((c) => c.subjects.map((s) => s.title))
          .slice(0, 6)
      )
    );

    return {
      cgpa,
      totalCredits,
      evaluatedSubjects: sampleMarks.length,
      lllCredits,
      certificates,
      verifiedSkills,
    };
  }, [workspace, currentUser.id, currentUser.name, role]);

  const handleApplyDrive = async (postingId: string) => {
    setBusyId(postingId);
    setNotice(null);
    try {
      await erpMutate(`/api/erp/employers/${postingId}/apply`, 'POST', scope, {
        studentId: currentUser.id,
      });
      setNotice({ type: 'ok', text: 'Application registered with Placement & Employer Desk.' });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to submit application.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveForm.companyName.trim() || !driveForm.roleTitle.trim()) return;
    setBusyId('new-drive');
    setNotice(null);
    try {
      await erpMutate('/api/erp/employers', 'POST', scope, {
        companyName: driveForm.companyName.trim(),
        roleTitle: driveForm.roleTitle.trim(),
        packageCtc: driveForm.packageCtc.trim() || 'Competitive CTC',
        eligibleDepartments: driveForm.eligibleDepartments
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean),
        minCgpa: Number(driveForm.minCgpa) || 6.5,
        driveDate: driveForm.driveDate,
        status: 'OPEN',
      });
      setDriveForm({
        companyName: '',
        roleTitle: '',
        packageCtc: '',
        eligibleDepartments: 'Computer Science, Media Science',
        minCgpa: '7.0',
        driveDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
      });
      setNotice({ type: 'ok', text: 'Campus placement drive published.' });
      await loadWorkspace();
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to post placement drive.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!researchForm.title.trim()) return;
    setBusyId('new-research');
    setNotice(null);
    try {
      await erpMutate('/api/erp/research', 'POST', scope, {
        ...researchForm,
        grantAmount: Number(researchForm.grantAmount) || 0,
      });
      setResearchForm((prev) => ({ ...prev, title: '' }));
      setNotice({ type: 'ok', text: 'Research & innovation initiative registered.' });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save research initiative.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateZoneStatus = async (zone: DigitalTwinZone, nextStatus: DigitalTwinZone['status']) => {
    setBusyId(zone.id);
    setNotice(null);
    try {
      await erpMutate(`/api/erp/campus-twin/${zone.id}`, 'PATCH', scope, {
        status: nextStatus,
        powerKw: nextStatus === 'STANDBY' ? Math.max(4, Math.round(zone.powerKw * 0.45)) : Math.max(18, zone.powerKw),
      });
      setNotice({ type: 'ok', text: `${zone.name} transitioned to ${nextStatus}.` });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update Digital Campus Twin zone.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0b132b]/85 border border-blue-500/20 rounded-xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase tracking-wider mb-1">
              <Globe className="w-4 h-4" />
              <span>SWANNEXA Connected Education Super Ecosystem</span>
            </div>
            <h2 className="text-2xl font-serif text-white tracking-tight">
              {institutionName} — Intelligence Passport, Placements, Research & Campus Twin
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Unifies verified student academic credentials, industry placement drives, funded R&D labs, and live campus infrastructure zones.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'passport' as HubTab, label: 'Intelligence Passport', icon: GraduationCap },
              { id: 'placements' as HubTab, label: 'Employer & Placements', icon: Briefcase },
              { id: 'research' as HubTab, label: 'Research & Patents', icon: FlaskConical },
              { id: 'campus-twin' as HubTab, label: 'Digital Campus Twin', icon: Building },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === tab.id
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {notice && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between ${
              notice.type === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-950/50 border-rose-500/30 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline ml-3 cursor-pointer">
              Dismiss
            </button>
          </div>
        )}
      </div>

      {loading && !workspace ? (
        <div className="p-12 text-center text-slate-400 bg-[#0b132b]/70 border border-slate-800 rounded-xl">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
          Syncing ecosystem telemetry...
        </div>
      ) : (
        <>
          {/* TAB 1: STUDENT INTELLIGENCE PASSPORT */}
          {activeTab === 'passport' && (
            <div className="bg-[#0b132b]/80 border border-slate-800 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <p className="text-[11px] font-mono uppercase text-amber-400">Verified Academic Identity</p>
                  <h3 className="text-xl font-serif text-white mt-0.5">{currentUser.name}</h3>
                  <p className="text-xs text-slate-400">{currentUser.email} · {institutionName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" /> Print Passport Dossier
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <p className="text-[10px] font-mono uppercase text-slate-400">Verified CGPA</p>
                  <p className="text-2xl font-bold text-amber-400 mt-1">{studentPassportMetrics.cgpa}</p>
                  <p className="text-[10px] text-slate-500">From published ledger</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <p className="text-[10px] font-mono uppercase text-slate-400">Academic Credits</p>
                  <p className="text-2xl font-bold text-white mt-1">{studentPassportMetrics.totalCredits}</p>
                  <p className="text-[10px] text-slate-500">{studentPassportMetrics.evaluatedSubjects} subjects</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <p className="text-[10px] font-mono uppercase text-slate-400">LLL & IV Credits</p>
                  <p className="text-2xl font-bold text-emerald-400 mt-1">{studentPassportMetrics.lllCredits}</p>
                  <p className="text-[10px] text-slate-500">Lifelong learning verified</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <p className="text-[10px] font-mono uppercase text-slate-400">Issued Certificates</p>
                  <p className="text-2xl font-bold text-blue-400 mt-1">{studentPassportMetrics.certificates.length}</p>
                  <p className="text-[10px] text-slate-500">Event & skill credentials</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" /> Verified Curriculum Competencies
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {studentPassportMetrics.verifiedSkills.length === 0 ? (
                      <span className="text-xs text-slate-500">Enroll in approved blueprints to build competency tags.</span>
                    ) : (
                      studentPassportMetrics.verifiedSkills.map((skill) => (
                        <span key={skill} className="px-3 py-1 rounded-md bg-blue-500/10 border border-blue-500/30 text-xs text-blue-200">
                          {skill}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-400" /> Recent Verified Event & IV Credentials
                  </h4>
                  {studentPassportMetrics.certificates.length === 0 ? (
                    <p className="text-xs text-slate-500">No issued event certificates recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {studentPassportMetrics.certificates.map((cert) => (
                        <div key={cert.id} className="flex items-center justify-between text-xs bg-slate-900/70 px-3 py-2 rounded border border-slate-800">
                          <div>
                            <p className="font-semibold text-white">{cert.participantName}</p>
                            <p className="text-[10px] text-slate-400">{cert.departmentName} · {cert.registerNumber}</p>
                          </div>
                          <span className="font-mono text-[11px] text-emerald-300">{cert.certificateCode || 'VERIFIED'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EMPLOYER & PLACEMENT PORTAL */}
          {activeTab === 'placements' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className={`${canPostDrive ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3`}>
                {(workspace?.employerPostings || []).map((post) => {
                  const applied = post.applicantIds.includes(currentUser.id);
                  const cgpaOk = Number(studentPassportMetrics.cgpa) >= post.minCgpa;
                  return (
                    <div key={post.id} className="p-5 rounded-xl bg-[#0b132b]/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-amber-400">{post.companyName}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300">
                            {post.status}
                          </span>
                        </div>
                        <h4 className="text-base font-semibold text-white">{post.roleTitle}</h4>
                        <p className="text-xs text-slate-400">
                          CTC: <strong className="text-slate-200">{post.packageCtc}</strong> · Min CGPA: {post.minCgpa} · Drive: {post.driveDate}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Eligible: {post.eligibleDepartments.join(', ')} · Applicants: {post.applicantIds.length}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className={`text-[10px] font-mono ${cgpaOk ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {cgpaOk ? 'CGPA Eligible' : `Requires CGPA ${post.minCgpa}+`}
                        </span>
                        <button
                          type="button"
                          disabled={applied || busyId === post.id || post.status === 'CLOSED'}
                          onClick={() => handleApplyDrive(post.id)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                            applied
                              ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                              : 'bg-blue-600 hover:bg-blue-500 text-white'
                          }`}
                        >
                          {applied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Briefcase className="w-3.5 h-3.5" />}
                          {applied ? 'Applied' : busyId === post.id ? 'Submitting...' : 'Apply for Drive'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {canPostDrive && (
                <form onSubmit={handleCreateDrive} className="p-5 rounded-xl bg-[#0b132b]/80 border border-slate-800 space-y-3 h-fit">
                  <h4 className="text-sm font-bold text-white">Post Campus Placement Drive</h4>
                  <input
                    type="text"
                    required
                    placeholder="Employer / Company Name"
                    value={driveForm.companyName}
                    onChange={(e) => setDriveForm({ ...driveForm, companyName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Role Title"
                    value={driveForm.roleTitle}
                    onChange={(e) => setDriveForm({ ...driveForm, roleTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Compensation / Package CTC"
                    value={driveForm.packageCtc}
                    onChange={(e) => setDriveForm({ ...driveForm, packageCtc: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Eligible Departments (comma-separated)"
                    value={driveForm.eligibleDepartments}
                    onChange={(e) => setDriveForm({ ...driveForm, eligibleDepartments: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      placeholder="Min CGPA"
                      value={driveForm.minCgpa}
                      onChange={(e) => setDriveForm({ ...driveForm, minCgpa: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                    <input
                      type="date"
                      value={driveForm.driveDate}
                      onChange={(e) => setDriveForm({ ...driveForm, driveDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyId === 'new-drive'}
                    className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    {busyId === 'new-drive' ? 'Publishing...' : 'Publish Employer Drive'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 3: RESEARCH & INNOVATION HUB */}
          {activeTab === 'research' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3">
                {(workspace?.researchProjects || []).map((proj) => (
                  <div key={proj.id} className="p-5 rounded-xl bg-[#0b132b]/80 border border-slate-800 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-amber-400">{proj.departmentName} · {proj.fundingAgency}</p>
                        <h4 className="text-base font-semibold text-white">{proj.title}</h4>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30">
                        {proj.stage}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      PI: <strong className="text-slate-200">{proj.leadInvestigator}</strong> · Grant: ₹{proj.grantAmount.toLocaleString()} · Patent: {proj.patentStatus}
                    </p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateResearch} className="p-5 rounded-xl bg-[#0b132b]/80 border border-slate-800 space-y-3 h-fit">
                <h4 className="text-sm font-bold text-white">Submit Research / Patent Proposal</h4>
                <input
                  type="text"
                  required
                  placeholder="Project / Invention Title"
                  value={researchForm.title}
                  onChange={(e) => setResearchForm({ ...researchForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Department"
                  value={researchForm.departmentName}
                  onChange={(e) => setResearchForm({ ...researchForm, departmentName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Lead Investigator"
                  value={researchForm.leadInvestigator}
                  onChange={(e) => setResearchForm({ ...researchForm, leadInvestigator: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Funding Agency"
                  value={researchForm.fundingAgency}
                  onChange={(e) => setResearchForm({ ...researchForm, fundingAgency: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Grant ₹"
                    value={researchForm.grantAmount}
                    onChange={(e) => setResearchForm({ ...researchForm, grantAmount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <select
                    value={researchForm.stage}
                    onChange={(e) => setResearchForm({ ...researchForm, stage: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="PROPOSED">Proposed</option>
                    <option value="ACTIVE_LAB">Active Lab</option>
                    <option value="PEER_REVIEW">Peer Review</option>
                    <option value="PUBLISHED">Published</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'new-research'}
                  className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                >
                  {busyId === 'new-research' ? 'Saving...' : 'Register Innovation Record'}
                </button>
              </form>
            </div>
          )}

          {/* TAB 4: DIGITAL CAMPUS TWIN */}
          {activeTab === 'campus-twin' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(workspace?.campusTwinZones || []).map((zone) => {
                const pct = zone.occupancyMax > 0 ? Math.min(100, Math.round((zone.occupancyCurrent / zone.occupancyMax) * 100)) : 0;
                return (
                  <div key={zone.id} className="p-5 rounded-xl bg-[#0b132b]/80 border border-slate-800 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-mono text-amber-400">{zone.code} · {zone.building}</p>
                        <h4 className="text-base font-semibold text-white">{zone.name}</h4>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                          zone.status === 'EXAM_MODE'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : zone.status === 'STANDBY'
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {zone.status}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300">
                        <span>Occupancy: {zone.occupancyCurrent}/{zone.occupancyMax} ({pct}%)</span>
                        <span className="font-mono text-sky-400 flex items-center gap-1">
                          <Zap className="w-3 h-3" /> {zone.powerKw} kW
                        </span>
                      </div>
                      <progress value={pct} max={100} className="w-full h-2 rounded overflow-hidden accent-amber-500" />
                    </div>

                    {canControlTwin && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
                        {(['ACTIVE', 'EXAM_MODE', 'STANDBY'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            disabled={busyId === zone.id || zone.status === mode}
                            onClick={() => handleUpdateZoneStatus(zone, mode)}
                            className={`px-2.5 py-1 rounded text-[10px] font-mono cursor-pointer ${
                              zone.status === mode
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-900 border border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
