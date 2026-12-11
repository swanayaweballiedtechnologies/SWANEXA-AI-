/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Layers,
  Megaphone,
  Briefcase,
  Users,
  BarChart3,
  ShieldCheck,
  Sliders,
  DollarSign,
  Library,
  Bot,
  Globe,
  ToggleLeft,
  ToggleRight,
  Plus,
  ArrowRight,
  UserCheck,
  ClipboardCheck,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import {
  SwanayaDatabase,
  User,
  Student,
  Instructor,
  Course,
  ExamQuestionPaper,
  McqExam,
  ExamAnnouncement,
  IndustryTieUp,
  Notification,
  AdmissionApplication,
  Invoice,
} from '../db/mockDb';
import { COLLEGE_CORE_MODULES, ModuleSpec, Tenant } from '../types/saas';
import { getAuthToken } from '../utils/authSession';

interface PrincipalDashboardProps {
  currentUser: User;
  activeTenant?: Tenant | null;
  institutionName?: string;
  onRefreshAllData: () => void;
  onNavigate?: (tab: string) => void;
  onUpdateTenantModules?: (modules: string[]) => void;
}

interface CollegeDepartment {
  id: string;
  code: string;
  name: string;
  hodName: string;
  hodEmail: string;
  facultyCount: number;
  studentCount: number;
  programmes: string[];
  syllabusProgress: number;
  activeLab: string;
}

const DEFAULT_DEPARTMENTS: CollegeDepartment[] = [
  {
    id: 'dept-cs',
    code: 'CSE',
    name: 'Computer Science & Engineering',
    hodName: 'Dr. Arvind Swaminathan',
    hodEmail: 'hod.cs@campus.edu.in',
    facultyCount: 14,
    studentCount: 280,
    programmes: ['B.Tech Computer Science', 'M.Tech AI & Data Science'],
    syllabusProgress: 82,
    activeLab: 'Turing Advanced Computing Lab',
  },
  {
    id: 'dept-media',
    code: 'MCS',
    name: 'Media & Communication Studies',
    hodName: 'Prof. Meera Nambiar',
    hodEmail: 'hod.media@campus.edu.in',
    facultyCount: 9,
    studentCount: 195,
    programmes: ['BA Journalism & Digital Media', 'MA Film & Broadcast'],
    syllabusProgress: 76,
    activeLab: 'Swanaya 4K Virtual Studio',
  },
  {
    id: 'dept-ec',
    code: 'ECE',
    name: 'Electronics & Communication',
    hodName: 'Dr. Rajesh Pillai',
    hodEmail: 'hod.ece@campus.edu.in',
    facultyCount: 11,
    studentCount: 220,
    programmes: ['B.Tech Electronics & Comm', 'M.Tech VLSI Design'],
    syllabusProgress: 79,
    activeLab: 'Tesla Embedded Systems & Robotics Lab',
  },
  {
    id: 'dept-mgmt',
    code: 'DOM',
    name: 'Management & Business Administration',
    hodName: 'Dr. Sanjay Menon',
    hodEmail: 'hod.mgmt@campus.edu.in',
    facultyCount: 8,
    studentCount: 240,
    programmes: ['BBA Digital Marketing', 'MBA Strategic Leadership'],
    syllabusProgress: 88,
    activeLab: 'Bloomberg Financial Markets Simulator',
  },
  {
    id: 'dept-design',
    code: 'DES',
    name: 'Visual Design & New Media',
    hodName: 'Prof. Ananya Roy',
    hodEmail: 'hod.design@campus.edu.in',
    facultyCount: 7,
    studentCount: 160,
    programmes: ['B.Des Interactive Media', 'M.Des UI/UX Systems'],
    syllabusProgress: 84,
    activeLab: 'HCI Spatial Experience Studio',
  },
];

export default function PrincipalDashboard({
  currentUser,
  activeTenant,
  institutionName = 'Campus Headquarters',
  onRefreshAllData,
  onNavigate,
  onUpdateTenantModules,
}: PrincipalDashboardProps) {
  const [activeTab, setActiveTab] = useState<string>('executive-overview');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('dept-cs');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Active Modules state
  const [activatedModules, setActivatedModules] = useState<string[]>(() => {
    if (activeTenant?.activatedModules && activeTenant.activatedModules.length > 0) {
      return activeTenant.activatedModules;
    }
    return COLLEGE_CORE_MODULES.map((m) => m.id);
  });

  // DB Data
  const [questionPapers, setQuestionPapers] = useState<ExamQuestionPaper[]>(
    () => SwanayaDatabase.get<ExamQuestionPaper[]>('questionPapers') || []
  );
  const [mcqExams] = useState<McqExam[]>(() => SwanayaDatabase.get<McqExam[]>('mcqExams') || []);
  const [announcements] = useState<ExamAnnouncement[]>(
    () => SwanayaDatabase.get<ExamAnnouncement[]>('examAnnouncements') || []
  );
  const students = SwanayaDatabase.get<Student[]>('students') || [];
  const instructors = SwanayaDatabase.get<Instructor[]>('instructors') || [];
  const courses = SwanayaDatabase.get<Course[]>('courses') || [];
  const tieUps = SwanayaDatabase.get<IndustryTieUp[]>('industryTieUps') || [];
  const admissions = SwanayaDatabase.get<AdmissionApplication[]>('admissions') || [];
  const invoices = SwanayaDatabase.get<Invoice[]>('invoices') || [];
  const feeCollected = invoices.reduce((s, inv) => s + (inv.paidAmount || 0), 0);
  const feeOutstanding = invoices.reduce((s, inv) => s + Math.max(0, inv.amount - (inv.paidAmount || 0)), 0);

  // Circular Form State
  const [circularTitle, setCircularTitle] = useState('');
  const [circularBody, setCircularBody] = useState('');

  const pendingPapers = questionPapers.filter((p) => p.mdVerificationStatus === 'PENDING_MD');
  const pendingMcqs = mcqExams.filter((m) => m.mdVerificationStatus === 'PENDING_MD');

  // Handle module toggle
  const handleToggleModule = async (moduleId: string) => {
    let next: string[];
    if (activatedModules.includes(moduleId)) {
      if (activatedModules.length <= 1) {
        setStatusMessage('At least one core module must remain active.');
        return;
      }
      next = activatedModules.filter((id) => id !== moduleId);
    } else {
      next = [...activatedModules, moduleId];
    }
    setActivatedModules(next);

    if (activeTenant?.id) {
      try {
        const token = getAuthToken();
        const res = await fetch(`/api/saas/tenants/${activeTenant.id}/modules`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ activatedModules: next }),
        });
        const data = await res.json();
        if (data.ok) {
          setStatusMessage('Collegiate module configuration updated.');
          if (onUpdateTenantModules) onUpdateTenantModules(next);
        } else {
          setStatusMessage(data.error || 'Failed to update modules on server.');
        }
      } catch (err: any) {
        setStatusMessage(err.message || 'Error communicating with tenant server.');
      }
    }
  };

  const handleApprovePaper = (paperId: string) => {
    const updated = questionPapers.map((p) =>
      p.id === paperId
        ? {
            ...p,
            mdVerificationStatus: 'VERIFIED' as const,
            mdVerifiedBy: currentUser.name,
            mdVerifiedAt: new Date().toISOString().split('T')[0],
            mdRemarks: 'Approved from Principal Executive Desk.',
          }
        : p
    );
    SwanayaDatabase.set('questionPapers', updated);
    setQuestionPapers(updated);
    SwanayaDatabase.log(currentUser.email, currentUser.name, 'PRINCIPAL_EXAM_APPROVED', `Approved Paper ${paperId}`);
    setStatusMessage(`Exam Question Paper ${paperId} cleared for publication.`);
    onRefreshAllData();
  };

  const handleIssueCircular = (e: React.FormEvent) => {
    e.preventDefault();
    if (!circularTitle.trim() || !circularBody.trim()) return;
    const existingNotifs = SwanayaDatabase.get<Notification[]>('notifications') || [];
    const newNotif: Notification = {
      id: `not-prin-${Date.now()}`,
      userId: 'ALL',
      title: `Principal Circular: ${circularTitle.trim()}`,
      message: circularBody.trim(),
      type: 'INFO',
      read: false,
      createdAt: new Date().toISOString().split('T')[0],
    };
    SwanayaDatabase.set('notifications', [newNotif, ...existingNotifs]);
    SwanayaDatabase.log(currentUser.email, currentUser.name, 'PRINCIPAL_CIRCULAR_ISSUED', circularTitle.trim());
    setCircularTitle('');
    setCircularBody('');
    setStatusMessage('Official collegiate circular broadcasted campus-wide.');
    onRefreshAllData();
  };

  const activeDept = DEFAULT_DEPARTMENTS.find((d) => d.id === selectedDeptId) || DEFAULT_DEPARTMENTS[0];

  return (
    <div className="space-y-6">
      {/* Executive Header Banner */}
      <div className="glass-card rounded-2xl p-6 bg-gradient-to-r from-[#10182B] via-[#0e1d3e] to-[#10182B] border border-blue-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-blue-300 font-semibold uppercase tracking-wider">
            <Award className="w-4 h-4 text-blue-400" />
            <span>Principal Executive Governance Desk · College ERP</span>
          </div>
          <h2 className="text-2xl font-serif font-bold text-white">
            {institutionName || activeTenant?.institutionName || 'University Campus'}
          </h2>
          <p className="text-xs text-slate-300">
            Institutional oversight: independent departmental dashboards, examination controllership, admissions, and accreditation readiness.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('module-governance')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'module-governance'
                ? 'bg-blue-600 text-white'
                : 'bg-[#060b1d] border border-blue-500/40 text-blue-200 hover:bg-blue-950/40'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Module Governance ({activatedModules.length}/16)</span>
          </button>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('approval-center')}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approval Centre</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('exam-seat-locator')}
                className="px-3.5 py-2 bg-[#060b1d] border border-blue-500/40 text-blue-200 hover:bg-blue-950/40 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Seat Locator</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('events-venues')}
                className="px-3.5 py-2 bg-[#060b1d] border border-violet-500/40 text-violet-200 hover:bg-violet-950/40 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Events, IV &amp; LLL</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('system-optimisation')}
                className="px-3.5 py-2 bg-[#060b1d] border border-emerald-500/40 text-emerald-200 hover:bg-emerald-950/40 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>System Optimisation</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="px-3.5 py-2 bg-[#060b1d] border border-emerald-500/40 text-emerald-200 hover:bg-emerald-950/40 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Fees &amp; Billing</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('course-timetable')}
                className="px-3.5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Campus Timetable Hub</span>
              </button>
            </>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-blue-900/30 border border-blue-500/40 text-blue-200 text-xs flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white cursor-pointer">
            Close
          </button>
        </div>
      )}

      {/* College ERP Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800">
        {[
          { id: 'executive-overview', label: 'Executive Overview', icon: BarChart3 },
          { id: 'departments', label: 'Department Management', icon: Layers },
          { id: 'admissions-students', label: 'Admissions & Students', icon: GraduationCap },
          { id: 'exam-controllership', label: 'Exam Sign-Off Queue', icon: ShieldCheck },
          { id: 'circular-desk', label: 'Campus Circular Broadcast', icon: Megaphone },
          { id: 'module-governance', label: 'Module Activation & Governance', icon: Sliders },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-[#060b1d] text-slate-300 hover:text-white border border-slate-800 hover:border-blue-500/30'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-blue-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXECUTIVE OVERVIEW */}
      {activeTab === 'executive-overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card rounded-2xl p-5 space-y-1 border border-blue-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Enrolled Scholars</span>
                <GraduationCap className="w-4 h-4 text-blue-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">{students.length}</p>
              <p className="text-xs text-blue-300/80">{DEFAULT_DEPARTMENTS.length} Academic Departments</p>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-1 border border-blue-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Faculty &amp; Professors</span>
                <Users className="w-4 h-4 text-indigo-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">{instructors.length}</p>
              <p className="text-xs text-indigo-300/80">Full-time institutional faculty</p>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-1 border border-blue-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Pending Exam Sign-Offs</span>
                <ShieldCheck className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-sky-300">
                {pendingPapers.length + pendingMcqs.length}
              </p>
              <p className="text-xs text-slate-400">{announcements.length} Published exam dates</p>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-1 border border-blue-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Fees Collected / Due</span>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-400">
                ₹{feeCollected.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-amber-300/90 font-mono tabular-nums">
                Due: ₹{feeOutstanding.toLocaleString('en-IN')} · {admissions.length} Admissions
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 glass-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  <span>Collegiate Department Snapshots</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('departments')}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Manage All Departments →
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {DEFAULT_DEPARTMENTS.slice(0, 4).map((d) => (
                  <div
                    key={d.id}
                    onClick={() => {
                      setSelectedDeptId(d.id);
                      setActiveTab('departments');
                    }}
                    className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 hover:border-blue-500/40 transition-all cursor-pointer space-y-2 text-xs"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-white">{d.name}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-300 font-mono text-[10px]">
                        {d.code}
                      </span>
                    </div>
                    <p className="text-slate-400 text-[11px]">HOD: <span className="text-slate-200">{d.hodName}</span></p>
                    <div className="pt-2 border-t border-slate-800 flex justify-between text-[11px] text-slate-300">
                      <span>Faculty: {d.facultyCount}</span>
                      <span className="text-emerald-400 font-mono">{d.syllabusProgress}% Syllabus Done</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span>Accreditation &amp; Compliance</span>
              </h3>
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-[#050918] rounded-xl border border-slate-800 space-y-1">
                  <div className="flex justify-between text-slate-300 font-medium">
                    <span>NAAC Cycle Readiness</span>
                    <span className="text-emerald-400 font-mono font-bold">Grade A++ (3.68)</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-emerald-400 h-full w-[92%]" />
                  </div>
                </div>

                <div className="p-3 bg-[#050918] rounded-xl border border-slate-800 space-y-1">
                  <div className="flex justify-between text-slate-300 font-medium">
                    <span>Faculty-Student Ratio</span>
                    <span className="text-blue-400 font-mono font-bold">1:18 (Optimal)</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-blue-400 h-full w-[85%]" />
                  </div>
                </div>

                <div className="p-3 bg-[#050918] rounded-xl border border-slate-800 space-y-1">
                  <div className="flex justify-between text-slate-300 font-medium">
                    <span>Average Attendance</span>
                    <span className="text-amber-400 font-mono font-bold">86.4%</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-amber-400 h-full w-[86%]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENT MANAGEMENT (Independent Department Dashboards) */}
      {activeTab === 'departments' && (
        <div className="space-y-6">
          {/* Department Selector */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {DEFAULT_DEPARTMENTS.map((dept) => (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDeptId(dept.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  selectedDeptId === dept.id
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-[#050918] border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <span>{dept.code} · {dept.name}</span>
              </button>
            ))}
          </div>

          {/* Department Independent Dashboard */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 glass-card rounded-2xl p-6 space-y-4">
              <div className="flex justify-between items-start">
                <div>
                  <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-300 text-[10px] font-mono font-bold">
                    {activeDept.code}
                  </span>
                  <h3 className="text-lg font-serif font-bold text-white mt-1">{activeDept.name}</h3>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 space-y-2.5 text-xs">
                <div>
                  <span className="text-slate-400 text-[11px] block">Head of Department (HOD):</span>
                  <span className="font-semibold text-white">{activeDept.hodName}</span>
                  <span className="text-blue-300 font-mono text-[11px] block">{activeDept.hodEmail}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Primary Facility &amp; Lab:</span>
                  <span className="font-medium text-slate-200">{activeDept.activeLab}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Syllabus Completion Index:</span>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div className="bg-blue-500 h-full" style={{ width: `${activeDept.syllabusProgress}%` }} />
                    </div>
                    <span className="font-mono text-blue-300 font-bold">{activeDept.syllabusProgress}%</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex gap-2">
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('hod-desk')}
                    className="w-full py-2 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer text-center"
                  >
                    Open HOD Management Console →
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-8 glass-card rounded-2xl p-6 space-y-4">
              <h4 className="text-sm font-semibold text-white flex items-center justify-between">
                <span>Accredited Programmes &amp; Subjects</span>
                <span className="text-xs text-slate-400 font-mono">{activeDept.facultyCount} Faculty Allocated</span>
              </h4>

              <div className="space-y-3">
                {activeDept.programmes.map((prog, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{prog}</span>
                      <span className="text-emerald-400 font-mono font-semibold">Semester Active</span>
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Core credits, theory lecture series, and practical laboratory evaluation scheduled under collegiate regulation.
                    </p>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-blue-950/30 border border-blue-500/20 text-xs text-slate-300 flex items-center justify-between">
                <span>Timetable &amp; faculty allocation for {activeDept.name} is synchronized with the master timetable engine.</span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('course-timetable')}
                    className="text-blue-400 hover:text-blue-300 font-semibold cursor-pointer shrink-0 ml-4"
                  >
                    View Timetable
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ADMISSIONS & STUDENTS */}
      {activeTab === 'admissions-students' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-blue-400" />
              <span>Campus Scholars &amp; Admissions Intake</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">{students.length} Scholars Enrolled</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {students.slice(0, 6).map((s) => (
              <div key={s.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{s.name}</span>
                  <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-300 font-mono text-[10px]">
                    {s.admissionNumber || 'COL-SCH-01'}
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">{s.email}</p>
                <div className="pt-2 border-t border-slate-800 flex justify-between text-[11px] text-slate-300">
                  <span>Attendance: <strong className="text-emerald-400">{s.attendancePercentage || 92}%</strong></span>
                  <span>Readiness: <strong className="text-blue-300">{s.careerReadinessScore || '88'}%</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: EXAM SIGN-OFF QUEUE */}
      {activeTab === 'exam-controllership' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold text-white">Examination Sign-Off Queue</h3>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('exam-verification')}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                Open Full Verification Engine →
              </button>
            )}
          </div>

          {pendingPapers.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#050918]/70 border border-slate-800/80 flex items-center gap-3 text-xs text-slate-300">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>All submitted descriptive question papers have been reviewed and published.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingPapers.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{p.title}</p>
                    <p className="text-slate-400">
                      {p.subjectCode} · {p.totalMarks} Marks · Prepared by {p.createdByName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApprovePaper(p.id)}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Approve Paper
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CIRCULAR BROADCAST */}
      {activeTab === 'circular-desk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-white">Issue Official Principal Circular</h3>
            <p className="text-xs text-slate-400">
              Broadcast official academic notices directly to scholars, professors, and department heads.
            </p>
            <form onSubmit={handleIssueCircular} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium block">Circular Subject *</label>
                <input
                  type="text"
                  required
                  value={circularTitle}
                  onChange={(e) => setCircularTitle(e.target.value)}
                  placeholder="e.g. End-Semester Practical & Theory Regulations"
                  className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300 font-medium block">Message Details *</label>
                <textarea
                  rows={4}
                  required
                  value={circularBody}
                  onChange={(e) => setCircularBody(e.target.value)}
                  placeholder="Enter collegiate instructions for faculty and scholars..."
                  className="w-full bg-[#050918] border border-slate-800 rounded-xl p-3 text-slate-100 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Broadcast Official Circular
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-white">Published Campus Notices</h3>
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {announcements.slice(0, 4).map((ann) => (
                <div key={ann.id} className="p-3.5 rounded-xl bg-[#050918]/80 border border-slate-800 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-white">{ann.title}</span>
                    <span className="text-[10px] font-mono text-blue-300">{ann.date}</span>
                  </div>
                  <p className="text-slate-400 text-[11px]">{ann.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: MODULE ACTIVATION & GOVERNANCE */}
      {activeTab === 'module-governance' && (
        <div className="glass-card rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-400" />
                <span>College ERP Module Activation &amp; Governance</span>
              </h3>
              <p className="text-xs text-slate-400">
                Activate or deactivate modules according to your institution's governance setup. Disabled modules are hidden from navigation without deleting any academic records.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const allIds = COLLEGE_CORE_MODULES.map((m) => m.id);
                setActivatedModules(allIds);
                if (activeTenant?.id) {
                  fetch(`/api/saas/tenants/${activeTenant.id}/modules`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ activatedModules: allIds }),
                  }).catch(() => {});
                }
              }}
              className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Enable All 16
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {COLLEGE_CORE_MODULES.map((mod) => {
              const isActive = activatedModules.includes(mod.id);
              return (
                <div
                  key={mod.id}
                  onClick={() => handleToggleModule(mod.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                    isActive
                      ? 'bg-[#0b1024]/90 border-blue-500/40 shadow-sm'
                      : 'bg-[#050918]/60 border-slate-800/80 opacity-60 hover:opacity-90'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between">
                      <span className="font-semibold text-white text-xs">{mod.name}</span>
                      <span className="text-blue-400">
                        {isActive ? (
                          <ToggleRight className="w-5 h-5 text-blue-400" />
                        ) : (
                          <ToggleLeft className="w-5 h-5 text-slate-600" />
                        )}
                      </span>
                    </div>
                    <p className="text-slate-400 text-[11px] leading-relaxed">{mod.description}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono">
                    <span className="text-slate-500 uppercase">{mod.category}</span>
                    <span className={isActive ? 'text-blue-300 font-semibold' : 'text-slate-600'}>
                      {isActive ? 'ACTIVE' : 'DISABLED'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
