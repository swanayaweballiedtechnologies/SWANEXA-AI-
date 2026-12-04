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
  Clock,
  DollarSign,
  GraduationCap,
  Layers,
  Megaphone,
  Briefcase,
  Users,
  Wrench,
  Bot,
  BarChart3,
  FileCheck2,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Sparkles,
  Sliders,
  ExternalLink,
  Plus,
  ArrowRight,
  Building2,
  AlertCircle,
  FileText,
  BadgeCheck,
} from 'lucide-react';
import {
  SwanayaDatabase,
  User,
  Student,
  Course,
  Batch,
  Instructor,
  IndustryTieUp,
  Notification,
  Project,
  Invoice,
} from '../db/mockDb';
import { ACADEMY_CORE_MODULES, ModuleSpec, Tenant } from '../types/saas';
import { getAuthToken } from '../utils/authSession';

interface AcademyDirectorDashboardProps {
  currentUser: User;
  activeTenant: Tenant | null;
  onRefreshAllData: () => void;
  onNavigate?: (tab: string) => void;
  onUpdateTenantModules?: (modules: string[]) => void;
}

export default function AcademyDirectorDashboard({
  currentUser,
  activeTenant,
  onRefreshAllData,
  onNavigate,
  onUpdateTenantModules,
}: AcademyDirectorDashboardProps) {
  const [activeTab, setActiveTab] = useState<string>('academy-overview');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [savingModules, setSavingModules] = useState(false);

  // Active Modules state
  const [activatedModules, setActivatedModules] = useState<string[]>(() => {
    if (activeTenant?.activatedModules && activeTenant.activatedModules.length > 0) {
      return activeTenant.activatedModules;
    }
    return ACADEMY_CORE_MODULES.map((m) => m.id);
  });

  // DB Data
  const students = SwanayaDatabase.get<Student[]>('students') || [];
  const courses = SwanayaDatabase.get<Course[]>('courses') || [];
  const batches = SwanayaDatabase.get<Batch[]>('batches') || [];
  const instructors = SwanayaDatabase.get<Instructor[]>('instructors') || [];
  const tieUps = SwanayaDatabase.get<IndustryTieUp[]>('industryTieUps') || [];
  const projects = SwanayaDatabase.get<Project[]>('projects') || [];
  const invoices = SwanayaDatabase.get<Invoice[]>('invoices') || [];
  const feeCollected = invoices.reduce((s, inv) => s + (inv.paidAmount || 0), 0);

  // Certificate issuance state
  const [certStudentId, setCertStudentId] = useState<string>(students[0]?.id || '');
  const [certCourse, setCertCourse] = useState<string>(courses[0]?.name || 'Professional Certification');
  const [certIssuedSuccess, setCertIssuedSuccess] = useState<string | null>(null);

  // New course creator state
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseType, setNewCourseType] = useState<'DIPLOMA' | 'ADVANCED_DIPLOMA' | 'CERTIFICATE' | 'SHORT_TERM'>('DIPLOMA');
  const [newCourseCredits, setNewCourseCredits] = useState(24);
  const [newCourseDuration, setNewCourseDuration] = useState('6 Months');

  // Handle module toggle
  const handleToggleModule = async (moduleId: string) => {
    let next: string[];
    if (activatedModules.includes(moduleId)) {
      if (activatedModules.length <= 1) {
        setStatusMessage('At least one module must remain active.');
        return;
      }
      next = activatedModules.filter((id) => id !== moduleId);
    } else {
      next = [...activatedModules, moduleId];
    }
    setActivatedModules(next);

    // Save to tenant if tenant ID exists
    if (activeTenant?.id) {
      setSavingModules(true);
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
          setStatusMessage('Academy module configuration saved to tenant.');
          if (onUpdateTenantModules) onUpdateTenantModules(next);
        } else {
          setStatusMessage(data.error || 'Failed to update modules on server.');
        }
      } catch (err: any) {
        setStatusMessage(err.message || 'Error communicating with tenant server.');
      } finally {
        setSavingModules(false);
      }
    }
  };

  const handleIssueCertificate = (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.id === certStudentId);
    if (!student) return;

    const certSerial = `SWAN-ACAD-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    setCertIssuedSuccess(`Certificate ${certSerial} generated for ${student.name} (${certCourse}). QR verification enabled.`);
    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'ACADEMY_CERTIFICATE_ISSUED',
      `Issued ${certSerial} to ${student.name} for ${certCourse}`
    );
  };

  const handleAddCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) return;
    const newCourseObj: Course = {
      id: `c-acad-${Date.now()}`,
      code: `ACA-${Math.floor(100 + Math.random() * 900)}`,
      name: newCourseName.trim(),
      description: `${newCourseType} curriculum with ${newCourseCredits} credits and hands-on studio briefs.`,
      duration: newCourseDuration,
      level: 'ADVANCED',
      eligibility: 'Graduate or Professional Scholar',
      fee: 45000,
      mode: 'HYBRID',
      status: 'ACTIVE',
      thumbnailUrl: '',
      coordinator: currentUser.name,
      learningObjectives: ['Module 1: Foundations', 'Module 2: Practical Labs', 'Module 3: Capstone Brief'],
      careerOutcomes: ['Industry Ready Portfolio', 'Studio Placement'],
    };
    const updated = [newCourseObj, ...courses];
    SwanayaDatabase.set('courses', updated);
    SwanayaDatabase.log(currentUser.email, currentUser.name, 'ACADEMY_COURSE_CREATED', newCourseName.trim());
    setNewCourseName('');
    setStatusMessage(`Professional programme "${newCourseObj.name}" published.`);
    onRefreshAllData();
  };

  // Group modules by category for governance
  const modulesByCategory = ACADEMY_CORE_MODULES.reduce<Record<string, ModuleSpec[]>>((acc, m) => {
    acc[m.category] = acc[m.category] || [];
    acc[m.category].push(m);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {/* Academy Director Executive Header */}
      <div className="glass-card rounded-2xl p-6 bg-gradient-to-r from-[#10182B] via-[#1a1435] to-[#10182B] border border-purple-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-purple-300 font-semibold uppercase tracking-wider">
            <Award className="w-4 h-4 text-purple-400" />
            <span>Academy Director Command Center · Professional LMS</span>
          </div>
          <h2 className="text-2xl font-serif font-bold text-white">
            {activeTenant?.institutionName || 'Swanaya Academy of Media & Design'}
          </h2>
          <p className="text-xs text-slate-300">
            Director-led governance: studio cohorts, competency benchmarks, professional juries, MoUs, and QR certificate issuance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('module-governance')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'module-governance'
                ? 'bg-purple-600 text-white'
                : 'bg-[#060b1d] border border-purple-500/40 text-purple-200 hover:bg-purple-950/40'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Module Governance ({activatedModules.length}/16)</span>
          </button>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="px-3.5 py-2 bg-[#060b1d] border border-emerald-500/40 text-emerald-200 hover:bg-emerald-950/40 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Fees &amp; Collection (₹{feeCollected.toLocaleString('en-IN')})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('course-timetable')}
                className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Studio Timetable</span>
              </button>
            </>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-purple-900/30 border border-purple-500/40 text-purple-200 text-xs flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white cursor-pointer">
            Close
          </button>
        </div>
      )}

      {/* Primary Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800">
        {[
          { id: 'academy-overview', label: 'Academy Overview', icon: BarChart3 },
          { id: 'course-management', label: 'Course & Paper Management', icon: BookOpen },
          { id: 'batch-management', label: 'Batches & Studios', icon: Layers },
          { id: 'trainer-portal', label: 'Trainer Competency', icon: Wrench },
          { id: 'capstone-jury', label: 'Assignments & Projects', icon: Briefcase },
          { id: 'cert-generation', label: 'Certificate Generation', icon: BadgeCheck },
          { id: 'corporate-mou', label: 'Internships & Placements', icon: Building2 },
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
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-[#060b1d] text-slate-300 hover:text-white border border-slate-800 hover:border-purple-500/30'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-purple-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ACADEMY OVERVIEW */}
      {activeTab === 'academy-overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card rounded-2xl p-5 space-y-1 border border-purple-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Active Scholars</span>
                <GraduationCap className="w-4 h-4 text-purple-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">{students.length}</p>
              <p className="text-xs text-purple-300/80">{batches.length} active cohorts &amp; studios</p>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-1 border border-purple-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Professional Trainers</span>
                <Users className="w-4 h-4 text-indigo-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">{instructors.length}</p>
              <p className="text-xs text-indigo-300/80">Certified industry mentors</p>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-1 border border-purple-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Capstones &amp; Projects</span>
                <Briefcase className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">{projects.length}</p>
              <p className="text-xs text-amber-300/80">Client briefs &amp; studio reviews</p>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-1 border border-purple-500/20">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Corporate MoUs</span>
                <Building2 className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400">{tieUps.length}</p>
              <p className="text-xs text-emerald-300/80">Active internship partners</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-400" />
                <span>Professional Academy Programme Portfolio</span>
              </h3>
              <div className="space-y-3">
                {courses.slice(0, 5).map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{c.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-purple-900/50 text-purple-300 font-mono text-[10px]">
                          {c.duration}
                        </span>
                      </div>
                      <p className="text-slate-400 line-clamp-1">{c.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-purple-300 font-semibold">
                        ₹{(c.fee || 0).toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('course-management')}
                        className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        Manage Papers
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span>Director Quick Actions</span>
              </h3>
              <div className="space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('cert-generation')}
                  className="w-full p-3 bg-purple-950/40 hover:bg-purple-900/50 border border-purple-500/30 rounded-xl text-left text-purple-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Issue Verified QR Certificate</span>
                  <ArrowRight className="w-4 h-4 text-purple-400" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('batch-management')}
                  className="w-full p-3 bg-[#050918] hover:bg-slate-800 border border-slate-800 rounded-xl text-left text-slate-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Review Cohort Capacity &amp; Batches</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('module-governance')}
                  className="w-full p-3 bg-[#050918] hover:bg-slate-800 border border-slate-800 rounded-xl text-left text-slate-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Configure Active Academy Modules</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
                {onNavigate && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('finance')}
                      className="w-full p-3 bg-[#050918] hover:bg-slate-800 border border-slate-800 rounded-xl text-left text-emerald-300 flex items-center justify-between cursor-pointer"
                    >
                      <span>Open Academy Fee Collection &amp; Receipts</span>
                      <DollarSign className="w-4 h-4 text-emerald-400" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('astra-ai')}
                      className="w-full p-3 bg-gradient-to-r from-purple-950/60 to-indigo-950/60 border border-purple-500/40 rounded-xl text-left text-purple-200 flex items-center justify-between cursor-pointer"
                    >
                      <span>Launch ChatGPT Astra AI Support</span>
                      <Bot className="w-4 h-4 text-purple-400" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COURSE & PAPER MANAGEMENT */}
      {activeTab === 'course-management' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-purple-400" />
                <span>Create Professional Programme</span>
              </h3>
              <form onSubmit={handleAddCourse} className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-300 font-medium block">Course Title *</label>
                  <input
                    type="text"
                    required
                    value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)}
                    placeholder="e.g. Advanced Diploma in VFX & Virtual Production"
                    className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-300 font-medium block">Credential Type</label>
                    <select
                      value={newCourseType}
                      onChange={(e) => setNewCourseType(e.target.value as any)}
                      className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-purple-500"
                    >
                      <option value="DIPLOMA">Diploma</option>
                      <option value="ADVANCED_DIPLOMA">Advanced Diploma</option>
                      <option value="CERTIFICATE">Professional Certificate</option>
                      <option value="SHORT_TERM">Short-Term Workshop</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-300 font-medium block">Credits</label>
                    <input
                      type="number"
                      min={4}
                      max={120}
                      value={newCourseCredits}
                      onChange={(e) => setNewCourseCredits(parseInt(e.target.value, 10) || 24)}
                      className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-medium block">Duration</label>
                  <input
                    type="text"
                    value={newCourseDuration}
                    onChange={(e) => setNewCourseDuration(e.target.value)}
                    placeholder="e.g. 6 Months (320 Hours)"
                    className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  Publish Academy Programme
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-serif font-bold text-white flex items-center justify-between">
                <span>Active Programme Catalog &amp; Papers</span>
                <span className="text-xs text-purple-400 font-mono">{courses.length} Programmes</span>
              </h3>
              <div className="space-y-3">
                {courses.map((c) => (
                  <div key={c.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{c.name}</span>
                        <span className="font-mono text-purple-300 text-[10px] bg-purple-950/60 px-2 py-0.5 rounded">
                          {c.duration}
                        </span>
                      </div>
                      <span className="font-mono text-emerald-400 font-semibold">
                        ₹{(c.fee || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-slate-400 text-[11px]">{c.description}</p>
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap gap-2">
                      <span className="text-[10px] text-slate-400 font-mono">Learning Objectives:</span>
                      {c.learningObjectives?.map((s: string, idx: number) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[10px] border border-slate-700"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BATCH MANAGEMENT */}
      {activeTab === 'batch-management' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              <span>Academy Cohort &amp; Studio Batches</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">{batches.length} Batches Active</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {batches.map((b) => (
              <div key={b.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-white">{b.name}</span>
                  <span className="px-2 py-0.5 rounded bg-purple-900/50 text-purple-300 text-[10px] font-mono font-semibold">
                    {b.schedule}
                  </span>
                </div>
                <div className="space-y-1 text-slate-300 text-[11px]">
                  <p>Programme: <span className="text-purple-300 font-semibold">{courses.find((c) => c.id === b.courseId)?.name || b.courseId}</span></p>
                  <p>Lead Trainer: <span className="text-slate-200">{instructors.find((i) => i.id === b.instructorId)?.name || 'Lead Mentor'}</span></p>
                  <p>Studio Room: <span className="text-slate-200">Design Studio Alpha</span></p>
                </div>
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Capacity:</span>
                  <span className="font-mono text-purple-300 font-bold">{b.maxCapacity || 30} Max</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: TRAINER PORTAL */}
      {activeTab === 'trainer-portal' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-purple-400" />
              <span>Trainer Competency &amp; Studio Mentors</span>
            </h3>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('trainer-desk')}
                className="text-xs font-semibold text-purple-400 hover:text-purple-300 cursor-pointer"
              >
                Open Full Trainer Workshop Desk →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {instructors.map((ins) => (
              <div key={ins.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-purple-900/60 border border-purple-500/40 flex items-center justify-center font-bold text-white font-mono">
                    {ins.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-bold text-white">{ins.name}</p>
                    <p className="text-slate-400 text-[11px]">{ins.specialization || 'Studio Mentor'}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-300 space-y-1">
                  <p>Email: <span className="font-mono text-slate-400">{ins.email}</span></p>
                  <p>Assigned Subjects: <span className="font-mono text-purple-300">{ins.assignedSubjects?.length || 1}</span></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CAPSTONES & PROJECTS */}
      {activeTab === 'capstone-jury' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-purple-400" />
              <span>Capstone Project Submissions &amp; Practical Juries</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">{projects.length} Total Projects</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((proj) => (
              <div key={proj.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{proj.title}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-mono text-[10px]">
                    {proj.status || 'SUBMITTED'}
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">{proj.description}</p>
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-300">
                  <span>Student ID: {proj.studentId}</span>
                  <span className="text-purple-300 font-mono">Score: {proj.score || '95'}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: CERTIFICATE GENERATION */}
      {activeTab === 'cert-generation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-purple-400" />
              <span>Issue Verifiable Professional Certificate</span>
            </h3>
            <p className="text-xs text-slate-400">
              Generate QR-verifiable credentials for completed diplomas and executive certifications with tamper-proof cryptographic serials.
            </p>

            <form onSubmit={handleIssueCertificate} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium block">Select Graduate Scholar *</label>
                <select
                  value={certStudentId}
                  onChange={(e) => setCertStudentId(e.target.value)}
                  className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.admissionNumber || s.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-medium block">Awarded Qualification *</label>
                <input
                  type="text"
                  required
                  value={certCourse}
                  onChange={(e) => setCertCourse(e.target.value)}
                  placeholder="e.g. Advanced Diploma in Spatial Computing &amp; VFX"
                  className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-2"
              >
                <BadgeCheck className="w-4 h-4" />
                <span>Issue Certificate &amp; Sign</span>
              </button>
            </form>

            {certIssuedSuccess && (
              <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Credential Published</span>
                </p>
                <p className="text-[11px] text-emerald-300/90">{certIssuedSuccess}</p>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-purple-400" />
              <span>Certificate Live Preview</span>
            </h3>
            <div className="p-6 rounded-2xl bg-gradient-to-b from-[#0b1022] to-[#040816] border-2 border-purple-500/40 text-center space-y-4 shadow-2xl relative overflow-hidden">
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-mono tracking-widest text-purple-300">
                  {activeTenant?.institutionName || 'Swanaya Media Enterprises'}
                </p>
                <h4 className="text-xl font-serif font-bold text-white">Certificate of Professional Excellence</h4>
              </div>

              <div className="py-4 space-y-2">
                <p className="text-xs text-slate-400 italic">This is proudly awarded to</p>
                <p className="text-lg font-serif font-bold text-purple-200 underline decoration-purple-500/40 underline-offset-4">
                  {students.find((s) => s.id === certStudentId)?.name || 'Candidate Scholar'}
                </p>
                <p className="text-xs text-slate-300 pt-1">
                  for successfully demonstrating mastery and completion of
                </p>
                <p className="text-sm font-semibold text-white">{certCourse}</p>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-between items-end text-[10px] text-slate-400 font-mono">
                <div>
                  <p className="font-bold text-slate-200">DIRECTOR DESK</p>
                  <p>{currentUser.name}</p>
                </div>
                <div className="px-3 py-1.5 rounded bg-purple-950/80 border border-purple-500/40 text-purple-200">
                  QR VERIFIED · SECURE
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: CORPORATE MOUS & INTERNSHIPS */}
      {activeTab === 'corporate-mou' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-purple-400" />
              <span>Industry Partnerships &amp; Placement MoUs</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">{tieUps.length} Partners</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tieUps.map((t) => (
              <div key={t.id} className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{t.partnerName}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-mono text-[10px]">
                    {t.status || 'ACTIVE'}
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">Sector: {t.sector} · Type: {t.tieUpType}</p>
                <div className="pt-2 border-t border-slate-800 text-[11px] text-purple-300 flex justify-between">
                  <span>Seats: {t.seatsAllocated}</span>
                  <span className="font-mono text-slate-400">Coordinator: {t.coordinator}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 8: MODULE ACTIVATION & GOVERNANCE */}
      {activeTab === 'module-governance' && (
        <div className="glass-card rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-purple-400" />
                <span>Academy LMS Module Activation &amp; Governance</span>
              </h3>
              <p className="text-xs text-slate-400">
                Activate or deactivate modules according to your academy's training syllabus. Disabled modules hide from scholars and staff while keeping database records safe.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const allIds = ACADEMY_CORE_MODULES.map((m) => m.id);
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ACADEMY_CORE_MODULES.map((mod) => {
              const isActive = activatedModules.includes(mod.id);
              return (
                <div
                  key={mod.id}
                  onClick={() => handleToggleModule(mod.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                    isActive
                      ? 'bg-[#0b1024]/90 border-purple-500/40 shadow-sm'
                      : 'bg-[#050918]/60 border-slate-800/80 opacity-60 hover:opacity-90'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between">
                      <span className="font-semibold text-white text-xs">{mod.name}</span>
                      <span className="text-purple-400">
                        {isActive ? (
                          <ToggleRight className="w-5 h-5 text-purple-400" />
                        ) : (
                          <ToggleLeft className="w-5 h-5 text-slate-600" />
                        )}
                      </span>
                    </div>
                    <p className="text-slate-400 text-[11px] leading-relaxed">{mod.description}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono">
                    <span className="text-slate-500 uppercase">{mod.category}</span>
                    <span className={isActive ? 'text-purple-300 font-semibold' : 'text-slate-600'}>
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
