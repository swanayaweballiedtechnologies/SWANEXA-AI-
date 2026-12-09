/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Building2,
  ArrowRight,
  CheckCircle2,
  Mail,
  Phone,
  MapPin,
  Send,
  GraduationCap,
  Briefcase,
  Users,
  Wrench,
  Layers,
  Wallet,
  Calculator,
  Calendar,
  Bot,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import type { Tenant } from '../types/saas';
import campusHeroImg from '../assets/images/swanexa_smart_campus_hero_1794675678293.jpg';
import erpDeskImg from '../assets/images/swanexa_erp_command_desk_1794675679051.jpg';
import lmsStudioImg from '../assets/images/swanexa_lms_smart_studio_1794675679829.jpg';
import collegeWebImg from '../assets/images/swanexa_college_web_portal_1794675679631.jpg';

interface SwanexaLandingProps {
  onOpenTrialModal: () => void;
  onOpenQuoteModal: (prefillPlan?: string) => void;
  onOpenInstitutionLogin: (tenantId?: string) => void;
  onOpenSuperAdminConsole?: () => void;
  onOpenEarlyAccess?: () => void;
  onSelectTenantDemo: (tenant: Tenant) => void;
  onLaunchDemoRole?: (role: string) => void;
  onLaunchEarlyAccessWorkspace?: (track: 'COLLEGE' | 'ACADEMY', role?: string) => void;
  onPreviewCollegeWebsite: (tenantSlug?: string) => void;
  onOpenOnboardingModal?: () => void;
}

type DemoPerspectiveId = 'PRINCIPAL' | 'HOD' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT' | 'FINANCE';
type LicensingPlanId = 'MONTHLY' | 'ANNUAL' | 'COMPLETE';
type SetupTierId = 'NONE' | 'STANDARD' | 'DEDICATED';

export default function SwanexaLanding({
  onOpenTrialModal,
  onOpenQuoteModal,
  onOpenInstitutionLogin,
  onOpenSuperAdminConsole,
  onOpenEarlyAccess,
  onLaunchDemoRole,
  onLaunchEarlyAccessWorkspace,
  onPreviewCollegeWebsite,
  onOpenOnboardingModal,
}: SwanexaLandingProps) {
  const [activeDemoRole, setActiveDemoRole] = useState<DemoPerspectiveId>('PRINCIPAL');
  const [architectureTab, setArchitectureTab] = useState<'COLLEGE' | 'ACADEMY'>('COLLEGE');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [contactForm, setContactForm] = useState({ name: '', email: '', institution: '', message: '' });
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactLoading, setContactLoading] = useState(false);

  // Interactive Institutional Fee & Infrastructure Estimator State
  const [estTrack, setEstTrack] = useState<'COLLEGE' | 'ACADEMY'>('COLLEGE');
  const [estPlan, setEstPlan] = useState<LicensingPlanId>('ANNUAL');
  const [estSetup, setEstSetup] = useState<SetupTierId>('STANDARD');

  const estimateSummary = useMemo(() => {
    const planCost = estPlan === 'MONTHLY' ? 2000 : estPlan === 'ANNUAL' ? 24000 : 250000;
    const planLabel =
      estPlan === 'MONTHLY'
        ? 'Monthly Subscription (₹2,000/month)'
        : estPlan === 'ANNUAL'
        ? 'Annual Subscription (₹24,000/year)'
        : 'Complete Software Purchase / Licensing (₹2,50,000)';
    const setupCost = estSetup === 'NONE' ? 0 : estSetup === 'STANDARD' ? 5000 : 10000;
    const setupLabel =
      estSetup === 'NONE'
        ? 'Self-Managed Cloud (₹0)'
        : estSetup === 'STANDARD'
        ? 'Standard Domain + DB + Website Setup (₹5,000)'
        : 'Dedicated Custom Setup & Migration (₹10,000)';
    const totalDueNow = planCost + setupCost;
    const trackLabel = estTrack === 'COLLEGE' ? 'College / University ERP' : 'Professional Academy LMS';
    return {
      planCost,
      planLabel,
      setupCost,
      setupLabel,
      totalDueNow,
      trackLabel,
      quoteText: `${trackLabel} | ${planLabel} + ${setupLabel} | Estimated Initial Package: ₹${totalDueNow.toLocaleString('en-IN')}`,
    };
  }, [estTrack, estPlan, estSetup]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name || !contactForm.email || !contactForm.message) return;
    setContactLoading(true);
    try {
      const res = await fetch('/api/saas/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      if (res.ok) {
        setContactSubmitted(true);
        setContactForm({ name: '', email: '', institution: '', message: '' });
        setTimeout(() => setContactSubmitted(false), 5000);
      }
    } catch (err) {
      console.warn('Contact submit error:', err);
    } finally {
      setContactLoading(false);
    }
  };

  const handleDemoAction = (role: string) => {
    if (onLaunchDemoRole) {
      onLaunchDemoRole(role);
    } else {
      onOpenInstitutionLogin();
    }
  };

  const renderShowcaseImage = (id: string, src: string, alt: string, fallbackTitle: string, aspectClass: string) => (
    <div className={`relative rounded-2xl overflow-hidden border border-blue-500/20 bg-[#091128] ${aspectClass} shadow-2xl`}>
      {brokenImages[id] ? (
        <div className="w-full h-full bg-gradient-to-br from-[#0b132b] via-[#131f47] to-[#050918] flex flex-col items-center justify-center p-6 text-center">
          <Building2 className="w-8 h-8 text-blue-400 mb-2" />
          <p className="text-sm font-serif font-semibold text-white">{fallbackTitle}</p>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setBrokenImages((prev) => ({ ...prev, [id]: true }))}
          className="w-full h-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#050918]/80 via-transparent to-transparent pointer-events-none" />
    </div>
  );

  const demoRoleMeta: Record<
    DemoPerspectiveId,
    {
      label: string;
      icon: any;
      title: string;
      summary: string;
      highlights: string[];
      launchRole: string;
    }
  > = {
    PRINCIPAL: {
      label: 'Principal / Director',
      icon: Briefcase,
      title: 'Principal & Director Governance Desk',
      summary: 'Approve department timetables, sign off verified examination papers, monitor campus fees, and toggle active ERP/LMS modules.',
      highlights: ['Department & Syllabus Governance', 'Timetable Approval & Publication', 'Fee Collection & Circulars'],
      launchRole: 'PRINCIPAL',
    },
    HOD: {
      label: 'HOD',
      icon: Layers,
      title: 'Head of Department Operations',
      summary: 'Allocate subjects and faculty across semesters, run conflict-free Mon–Sat timetables, and track student attendance compliance.',
      highlights: ['Conflict-Free Timetable Grid', 'Faculty & Lab Allocation', 'Attendance Condonation Desk'],
      launchRole: 'HOD',
    },
    ADMIN: {
      label: 'Inst Admin',
      icon: Building2,
      title: 'Institution Admin & Admissions CRM',
      summary: 'Manage student records, batch seat capacities, admissions pipelines, and tenant module settings in one workspace.',
      highlights: ['Admissions Intake & Enrollment', 'Batch & Classroom Registry', 'Multi-Role Access Controls'],
      launchRole: 'ADMIN',
    },
    INSTRUCTOR: {
      label: 'Faculty & Trainer',
      icon: Wrench,
      title: 'Faculty Attendance & Trainer Hub',
      summary: 'Conduct theory and practical sessions, mark hourly QR attendance, evaluate descriptive/MCQ exams, and mentor project batches.',
      highlights: ['Hourly Attendance & QR', 'Answerbook & Rubric Grading', 'Personal Weekly Schedule'],
      launchRole: 'INSTRUCTOR',
    },
    STUDENT: {
      label: 'Student + Astra AI',
      icon: GraduationCap,
      title: 'Student Portal & ChatGPT Astra Support',
      summary: 'Access syllabus lessons, check batch timetables, pay term fees with receipts, and get 24/7 multimodal tutoring from ChatGPT Astra.',
      highlights: ['Fees, Invoices & Receipts', 'Timetable & Hall Tickets', 'ChatGPT Astra Diagram Tutor'],
      launchRole: 'STUDENT',
    },
    FINANCE: {
      label: 'Fees & Finance',
      icon: Wallet,
      title: 'Role-Based Fees, Billing & Receipts Console',
      summary: 'Configure fee structures, issue batch or individual invoices, apply concessions, collect UPI/NEFT payments, and notify defaulters.',
      highlights: ['Fee Heads & Batch Billing', 'Printable Official Receipts', 'Defaulter Alerts & Ledger'],
      launchRole: 'FINANCE',
    },
  };

  const trackHighlights =
    architectureTab === 'COLLEGE'
      ? [
          {
            title: 'Principal-Led Department Governance',
            desc: 'Isolated dashboards per department for HODs, subject allocation, faculty workload, and executive circulars.',
          },
          {
            title: 'Conflict-Free Mon–Sat Timetable Engine',
            desc: 'Day/week/month views, drag-and-drop periods, substitute faculty assignment, and Principal publication workflow.',
          },
          {
            title: 'Full Operational Fees & Billing',
            desc: 'Semester fee heads, single & batch invoicing, scholarship concessions, printable receipts, and defaulter follow-ups.',
          },
          {
            title: 'Examination & Hall Ticket Control',
            desc: 'Question paper verification, seating & center allocation, hourly attendance gating, and result transcripts.',
          },
          {
            title: 'ChatGPT Astra Academic Copilot',
            desc: 'Multimodal AI support for diagram tutoring, syllabus revision, exam prep, and administrative drafting.',
          },
        ]
      : [
          {
            title: 'Director-Led Academy LMS',
            desc: 'Support diploma, advanced diploma, certificate, and short-term courses with credits, modules, and lesson delivery.',
          },
          {
            title: 'Batch & Trainer Studio Scheduling',
            desc: 'Separate Academy scheduling rules for hybrid/online cohorts, studio lab rooms, and trainer availability.',
          },
          {
            title: 'Installment Fee Collection & Receipts',
            desc: 'Track course fees, online/UPI installment receipts, pending dues alerts, and Student/Parent portal payments.',
          },
          {
            title: 'Projects, Internships & QR Certificates',
            desc: 'Practical portfolio grading, corporate MoU placements, and tamper-evident QR-verifiable certificate issuance.',
          },
          {
            title: 'ChatGPT Astra Studio Mentor',
            desc: '24/7 code review, circuit/design diagram explanations, and assignment guidance directly in the learner workspace.',
          },
        ];

  const activeDemo = demoRoleMeta[activeDemoRole];
  const DemoIcon = activeDemo.icon;

  return (
    <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col font-sans selection:bg-blue-500/30 selection:text-blue-200">
      {/* ========================================================================= */}
      {/* 1. TOP BAR CONTRACT (1 Row, 3 Zones, 1 Primary CTA) */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-50 bg-[#050918]/90 backdrop-blur-md border-b border-blue-500/15 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
          <a href="#hero" className="text-lg font-bold font-serif tracking-widest text-white whitespace-nowrap shrink-0">
            SWANNEXA AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <a href="#capabilities" className="hover:text-blue-300 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#demo" className="hover:text-blue-300 transition-colors whitespace-nowrap shrink-0">
              Live Demo
            </a>
            <a href="#fees" className="hover:text-blue-300 transition-colors whitespace-nowrap shrink-0">
              Fees &amp; Packages
            </a>
            {onOpenEarlyAccess && (
              <button
                type="button"
                onClick={onOpenEarlyAccess}
                className="text-amber-300 hover:text-amber-200 transition-colors uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                Early Access
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenInstitutionLogin()}
              className="hover:text-blue-300 transition-colors uppercase cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </nav>

          <button
            type="button"
            onClick={onOpenEarlyAccess || onOpenTrialModal}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white rounded-lg transition-all cursor-pointer shadow-lg shadow-blue-900/30 whitespace-nowrap shrink-0"
          >
            {onOpenEarlyAccess ? 'Enter Early Access' : 'Start Free Trial'}
          </button>
        </div>
      </header>

      <main className="flex-grow">
        {/* ========================================================================= */}
        {/* 2. HERO SECTION */}
        {/* ========================================================================= */}
        <section
          id="hero"
          className="relative overflow-hidden py-14 lg:py-20 border-b border-blue-500/15 bg-radial-[at_top_right] from-blue-600/12 via-violet-600/5 to-transparent"
        >
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-mono uppercase tracking-widest text-blue-300">
                SWANNEXA AI · BY SWANAYA MEDIA ENTERPRISES
              </p>

              <h1 className="text-4xl sm:text-5xl font-bold font-serif tracking-tight text-white leading-[1.12]">
                One Platform for Multi-Campus ERP, Academy LMS &amp; Fees.
              </h1>

              <p className="text-slate-300 text-base leading-relaxed max-w-xl">
                Built for colleges, universities, and training academies. Unify role-based dashboards, conflict-free
                timetables, operational fee billing, examination workflows, and ChatGPT Astra student support.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {onOpenEarlyAccess && (
                  <button
                    type="button"
                    onClick={onOpenEarlyAccess}
                    className="px-5 py-3 text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white rounded-xl cursor-pointer transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <span>Enter Early Access (No Login)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenOnboardingModal || onOpenTrialModal}
                  className="px-5 py-3 text-xs font-bold uppercase tracking-wider bg-[#0b132b] hover:bg-[#121c3d] border border-slate-700 text-slate-100 rounded-xl cursor-pointer transition-all whitespace-nowrap shrink-0"
                >
                  Onboard Campus
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQuoteModal(estimateSummary.quoteText)}
                  className="px-4 py-3 text-xs font-bold uppercase tracking-wider bg-[#0b132b] hover:bg-[#121c3d] border border-slate-700 text-slate-200 rounded-xl cursor-pointer transition-all whitespace-nowrap shrink-0"
                >
                  Request Quotation
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInstitutionLogin()}
                  className="px-3 py-2 text-xs font-semibold text-blue-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  Institution Login →
                </button>
              </div>

              <div className="pt-4 border-t border-slate-800/80 grid grid-cols-3 gap-6 text-xs">
                <div>
                  <span className="font-mono text-lg font-bold text-white tabular-nums block">2 Engines</span>
                  <span className="text-slate-400">College ERP &amp; Academy LMS</span>
                </div>
                <div>
                  <span className="font-mono text-lg font-bold text-blue-300 tabular-nums block">6+ Roles</span>
                  <span className="text-slate-400">Strict RBAC &amp; Tenant Isolation</span>
                </div>
                <div>
                  <span className="font-mono text-lg font-bold text-violet-300 tabular-nums block">₹2,000/mo</span>
                  <span className="text-slate-400">Starting Campus Plan</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              {renderShowcaseImage(
                'hero',
                campusHeroImg,
                'SWANNEXA AI Unified Institutional Platform',
                'SWANNEXA AI Campus Control Center',
                'aspect-[16/10]'
              )}
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>Includes customizable institutional web portal &amp; live admissions intake</span>
                <button
                  type="button"
                  onClick={() => onPreviewCollegeWebsite()}
                  className="text-blue-300 hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span>Preview Sample Site</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 3. STREAMLINED DUAL-ENGINE ARCHITECTURE */}
        {/* ========================================================================= */}
        <section id="capabilities" className="py-16 lg:py-20 border-b border-blue-500/15 bg-[#060b1d]">
          <div className="max-w-7xl mx-auto px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-blue-400 block">
                  MODULAR MULTI-TENANT WORKSPACE
                </span>
                <h2 className="text-3xl font-bold font-serif text-white">
                  Focused Operations Without Interface Clutter
                </h2>
                <p className="text-sm text-slate-400">
                  Switch between College ERP and Academy LMS workflows. Institutions activate only the modules their staff and students need.
                </p>
              </div>

              <div className="inline-flex bg-[#050918] border border-slate-800 p-1 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setArchitectureTab('COLLEGE')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase cursor-pointer transition-colors whitespace-nowrap ${
                    architectureTab === 'COLLEGE'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  College / University ERP
                </button>
                <button
                  type="button"
                  onClick={() => setArchitectureTab('ACADEMY')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase cursor-pointer transition-colors whitespace-nowrap ${
                    architectureTab === 'ACADEMY'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Academy / Training LMS
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-3">
                <p className="text-xs font-mono text-slate-400 pb-2 border-b border-slate-800">
                  Governance Chain:{' '}
                  <strong className="text-slate-200">
                    {architectureTab === 'COLLEGE'
                      ? 'Super Admin -> Principal -> College Admin -> HOD -> Faculty -> Students & Parents'
                      : 'Super Admin -> Academy Director -> Coordinator -> Trainer -> Learners'}
                  </strong>
                </p>

                <div className="divide-y divide-slate-800/80">
                  {trackHighlights.map((item, idx) => (
                    <div key={idx} className="py-3.5 space-y-1">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            architectureTab === 'COLLEGE' ? 'text-blue-400' : 'text-violet-400'
                          }`}
                        />
                        <span>{item.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400 pl-6 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                {renderShowcaseImage(
                  architectureTab === 'COLLEGE' ? 'erp-desk' : 'lms-studio',
                  architectureTab === 'COLLEGE' ? erpDeskImg : lmsStudioImg,
                  architectureTab === 'COLLEGE' ? 'SWANNEXA College ERP Command' : 'SWANNEXA Academy LMS Studio',
                  architectureTab === 'COLLEGE' ? 'College ERP & Fees Suite' : 'Academy LMS & Timetable Suite',
                  'aspect-[16/10]'
                )}
                <div className="glass-card p-4 rounded-xl border border-slate-800 flex items-center justify-between gap-4">
                  <div className="text-xs">
                    <p className="font-semibold text-white">Custom Module Activation</p>
                    <p className="text-slate-400">Enable Admissions, Fees, Exams, Timetables, HR, or AI Astra per campus.</p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenOnboardingModal || onOpenTrialModal}
                    className="px-3.5 py-2 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-blue-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Configure Modules →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 4. INTERACTIVE ROLE-BASED SANDBOX PREVIEW */}
        {/* ========================================================================= */}
        <section id="demo" className="py-16 lg:py-20 border-b border-blue-500/15 bg-[#050918]">
          <div className="max-w-7xl mx-auto px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-violet-300 block">
                  ROLE-BASED INTERACTIVE SANDBOX
                </span>
                <h2 className="text-3xl font-bold font-serif text-white">
                  Inspect Every Portal Role Before You Deploy
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-400">Synthetic demo workspace · Isolated from production</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(demoRoleMeta) as DemoPerspectiveId[]).map((roleKey) => {
                const meta = demoRoleMeta[roleKey];
                const Icon = meta.icon;
                const isSelected = activeDemoRole === roleKey;
                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => setActiveDemoRole(roleKey)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'bg-[#0b132b] border border-slate-800 text-slate-300 hover:border-blue-500/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="glass-card rounded-2xl p-6 lg:p-8 border border-blue-500/20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center gap-2.5 text-blue-300 text-xs font-mono uppercase">
                  <DemoIcon className="w-4 h-4" />
                  <span>{activeDemo.label} Perspective</span>
                </div>
                <h3 className="text-2xl font-serif font-bold text-white">{activeDemo.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{activeDemo.summary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  {activeDemo.highlights.map((h, i) => (
                    <div key={i} className="p-3 rounded-lg bg-[#0b132b]/80 border border-slate-800 text-xs text-slate-200">
                      {h}
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                {renderShowcaseImage(
                  'portal-preview',
                  collegeWebImg,
                  'Role Portal Live Preview',
                  activeDemo.title,
                  'aspect-[16/9]'
                )}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchEarlyAccessWorkspace
                        ? onLaunchEarlyAccessWorkspace('COLLEGE', activeDemo.launchRole)
                        : handleDemoAction(activeDemo.launchRole)
                    }
                    className="flex-1 py-3 px-4 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer flex items-center justify-center gap-2 transition-all"
                  >
                    <span>College Demo ({activeDemo.label})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {onLaunchEarlyAccessWorkspace && (
                    <button
                      type="button"
                      onClick={() => onLaunchEarlyAccessWorkspace('ACADEMY', activeDemo.launchRole === 'PRINCIPAL' ? 'MD' : activeDemo.launchRole)}
                      className="py-3 px-4 bg-[#0b132b] hover:bg-violet-600/20 border border-violet-500/40 text-violet-200 text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer flex items-center justify-center gap-2 transition-all"
                    >
                      <span>Academy Demo</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 5. PRICING, FEES & INTERACTIVE INSTITUTIONAL ESTIMATOR */}
        {/* ========================================================================= */}
        <section id="fees" className="py-16 lg:py-20 border-b border-blue-500/15 bg-[#060b1d]">
          <div className="max-w-7xl mx-auto px-6 space-y-10">
            <div className="space-y-1.5 max-w-2xl">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-blue-400 block">
                TRANSPARENT INSTITUTIONAL PRICING
              </span>
              <h2 className="text-3xl font-bold font-serif text-white">
                Licensing, Subscriptions &amp; Infrastructure Packages
              </h2>
              <p className="text-sm text-slate-400">
                Choose monthly SaaS, annual campus licensing, or complete software ownership with optional managed setup.
              </p>
            </div>

            {/* Official 4 Tiers */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="glass-card p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-5">
                <div className="space-y-2">
                  <span className="text-[10px] font-mono uppercase text-blue-300 font-bold">Monthly Plan</span>
                  <h3 className="text-lg font-bold text-white font-serif">Monthly Subscription</h3>
                  <div className="pt-1 font-mono tabular-nums">
                    <span className="text-2xl font-bold text-white">₹2,000</span>
                    <span className="text-xs text-slate-400"> / month</span>
                  </div>
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-800">
                    Cloud College ERP or Academy LMS, Role-Based Portals, Fee Ledger &amp; Astra AI.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenQuoteModal('Monthly Software Subscription (₹2,000/month)')}
                  className="w-full py-2.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-white text-xs font-bold uppercase rounded-lg cursor-pointer"
                >
                  Select Monthly
                </button>
              </div>

              <div className="glass-card p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-5">
                <div className="space-y-2">
                  <span className="text-[10px] font-mono uppercase text-violet-300 font-bold">Annual Plan</span>
                  <h3 className="text-lg font-bold text-white font-serif">Annual Subscription</h3>
                  <div className="pt-1 font-mono tabular-nums">
                    <span className="text-2xl font-bold text-white">₹24,000</span>
                    <span className="text-xs text-slate-400"> / year</span>
                  </div>
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-800">
                    Full annual institutional license, priority support, backups &amp; QR certificates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenQuoteModal('Annual Software Subscription (₹24,000/year)')}
                  className="w-full py-2.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-white text-xs font-bold uppercase rounded-lg cursor-pointer"
                >
                  Select Annual
                </button>
              </div>

              <div className="p-6 bg-gradient-to-b from-blue-600/20 via-violet-600/10 to-[#060b1d] border-2 border-blue-400/50 rounded-2xl flex flex-col justify-between space-y-5 shadow-xl">
                <div className="space-y-2">
                  <span className="text-[10px] font-mono uppercase text-blue-200 font-bold">Complete Purchase</span>
                  <h3 className="text-lg font-bold text-white font-serif">Full Software License</h3>
                  <div className="pt-1 font-mono tabular-nums">
                    <span className="text-2xl font-bold text-blue-300">₹2,50,000</span>
                    <span className="text-xs text-slate-300"> / one-time</span>
                  </div>
                  <p className="text-xs text-slate-200 pt-2 border-t border-slate-700/70">
                    Complete software licensing, white-label branding &amp; custom modules (quote-based).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenQuoteModal('Complete Software Purchase / Licensing (₹2,50,000)')}
                  className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold uppercase rounded-lg cursor-pointer"
                >
                  Acquire Full License
                </button>
              </div>

              <div className="glass-card p-6 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-5">
                <div className="space-y-2">
                  <span className="text-[10px] font-mono uppercase text-emerald-300 font-bold">Infrastructure Package</span>
                  <h3 className="text-lg font-bold text-white font-serif">Domain, DB &amp; Setup</h3>
                  <div className="pt-1 font-mono tabular-nums">
                    <span className="text-xl font-bold text-emerald-400">₹5,000 – ₹10,000</span>
                    <span className="text-xs text-slate-400 block">one-time deployment</span>
                  </div>
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-800">
                    Domain config, website deployment, database setup, initial system configuration &amp; support.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenQuoteModal('Domain + Database + Website Setup (₹5,000–₹10,000)')}
                  className="w-full py-2.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-white text-xs font-bold uppercase rounded-lg cursor-pointer"
                >
                  Request Setup
                </button>
              </div>
            </div>

            {/* Interactive Fee & Setup Calculator */}
            <div className="glass-card rounded-2xl p-6 lg:p-8 border border-blue-500/25 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center gap-2 text-xs font-mono uppercase text-blue-300">
                  <Calculator className="w-4 h-4" />
                  <span>Interactive Institutional Fee &amp; Setup Estimator</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-semibold block">1. Institution Workspace</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEstTrack('COLLEGE')}
                        className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                          estTrack === 'COLLEGE'
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#050918] border-slate-700 text-slate-300'
                        }`}
                      >
                        College ERP
                      </button>
                      <button
                        type="button"
                        onClick={() => setEstTrack('ACADEMY')}
                        className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                          estTrack === 'ACADEMY'
                            ? 'bg-violet-600 border-violet-500 text-white'
                            : 'bg-[#050918] border-slate-700 text-slate-300'
                        }`}
                      >
                        Academy LMS
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-semibold block">2. Software Licensing Model</label>
                    <select
                      value={estPlan}
                      onChange={(e) => setEstPlan(e.target.value as LicensingPlanId)}
                      className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                    >
                      <option value="MONTHLY">Monthly Subscription (₹2,000/mo)</option>
                      <option value="ANNUAL">Annual Subscription (₹24,000/yr)</option>
                      <option value="COMPLETE">Complete Purchase / License (₹2,50,000)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-slate-400 font-semibold block">3. Infrastructure &amp; Website Setup</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        { id: 'NONE' as SetupTierId, label: 'Self-Managed (₹0)' },
                        { id: 'STANDARD' as SetupTierId, label: 'Standard Setup (₹5,000)' },
                        { id: 'DEDICATED' as SetupTierId, label: 'Custom Setup (₹10,000)' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEstSetup(opt.id)}
                          className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                            estSetup === opt.id
                              ? 'bg-blue-500/20 border-blue-400 text-blue-200'
                              : 'bg-[#050918] border-slate-700 text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Prices are proposed. Final domain renewal, hosting, and database usage charges depend on the provider and plan. Customisation &amp; additional modules are quote-based.
                </p>
              </div>

              <div className="lg:col-span-5 bg-[#050918] border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-slate-300">
                    <span>Software Plan</span>
                    <strong className="tabular-nums text-white">₹{estimateSummary.planCost.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Infrastructure &amp; Setup</span>
                    <strong className="tabular-nums text-white">₹{estimateSummary.setupCost.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="pt-3 border-t border-slate-800 flex justify-between items-baseline">
                    <span className="text-slate-300 font-semibold">Estimated Initial Fee</span>
                    <span className="text-2xl font-bold text-emerald-400 tabular-nums">
                      ₹{estimateSummary.totalDueNow.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenQuoteModal(estimateSummary.quoteText)}
                    className="flex-1 py-2.5 px-4 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold uppercase rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Request Quote
                  </button>
                  <button
                    type="button"
                    onClick={onOpenOnboardingModal || onOpenTrialModal}
                    className="py-2.5 px-4 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold uppercase rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Onboard Now
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 6. CONTACT & SOLUTIONS DESK */}
        {/* ========================================================================= */}
        <section id="contact" className="py-16 lg:py-20 border-b border-blue-500/15 bg-[#050918]">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-1">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-blue-400 block">
                  SWANAYA MEDIA ENTERPRISES
                </span>
                <h2 className="text-3xl font-bold font-serif text-white">Book a Demo or Request Quotation</h2>
              </div>
              <p className="text-slate-300 text-sm leading-relaxed">
                Speak directly with our institutional engineering desk for campus rollouts, data onboarding, or custom fee/module packages.
              </p>

              <div className="space-y-3 text-xs text-slate-300">
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>
                    Phone / WhatsApp: <strong className="text-white font-mono">+91 8289900297</strong>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>
                    Email: <strong className="text-white">Swanayamediaenterprisesoffical@gmail.com</strong>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>
                    Location: <strong className="text-white">Kerala, India</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <h3 className="text-base font-serif font-bold text-white">Send an Institutional Inquiry</h3>
                {contactSubmitted ? (
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-lg text-center space-y-1">
                    <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-400" />
                    <p className="font-bold text-xs">Inquiry Received</p>
                    <p className="text-[11px] text-slate-300">Our institutional team will contact you shortly.</p>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Your Name *</label>
                        <input
                          type="text"
                          required
                          value={contactForm.name}
                          onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                          placeholder="Dr. Anand S."
                          className="w-full bg-[#091128] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-400"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Official Email *</label>
                        <input
                          type="email"
                          required
                          value={contactForm.email}
                          onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                          placeholder="principal@institution.edu.in"
                          className="w-full bg-[#091128] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-blue-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Institution Name</label>
                      <input
                        type="text"
                        value={contactForm.institution}
                        onChange={(e) => setContactForm({ ...contactForm, institution: e.target.value })}
                        placeholder="College or Academy Name"
                        className="w-full bg-[#091128] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-400"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Requirements *</label>
                      <textarea
                        rows={3}
                        required
                        value={contactForm.message}
                        onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                        placeholder="Campus strength, modules required (ERP, LMS, Fees, Timetables), or rollout timeline..."
                        className="w-full bg-[#091128] border border-slate-700 rounded-lg p-2.5 text-slate-100 focus:outline-none focus:border-blue-400 resize-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={contactLoading}
                      className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold uppercase rounded-lg cursor-pointer transition-all flex items-center gap-1.5"
                    >
                      {contactLoading ? 'Sending...' : 'Send Inquiry'}
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ========================================================================= */}
      {/* FOOTER */}
      {/* ========================================================================= */}
      <footer className="border-t border-blue-500/15 bg-[#060b1d] py-10 px-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-2">
            <span className="text-base font-serif font-bold text-white tracking-wider">SWANNEXA AI</span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              One Platform. Multiple Institutions. Smarter Management.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] font-mono uppercase text-slate-300 block mb-2">Platform</span>
            <p><a href="#capabilities" className="hover:text-blue-300">College ERP &amp; Academy LMS</a></p>
            <p><a href="#demo" className="hover:text-blue-300">Role Sandbox Demo</a></p>
            <p><a href="#fees" className="hover:text-blue-300">Pricing &amp; Fee Estimator</a></p>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] font-mono uppercase text-slate-300 block mb-2">Portals</span>
            <p>
              <button type="button" onClick={onOpenTrialModal} className="hover:text-blue-300 cursor-pointer">
                Start 14-Day Trial
              </button>
            </p>
            <p>
              <button type="button" onClick={() => onOpenInstitutionLogin()} className="hover:text-blue-300 cursor-pointer">
                Institution Login
              </button>
            </p>
            {onOpenSuperAdminConsole && (
              <p>
                <button type="button" onClick={onOpenSuperAdminConsole} className="text-blue-300 hover:underline cursor-pointer">
                  Super Admin Console
                </button>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] font-mono uppercase text-slate-300 block mb-2">Swanaya Media Enterprises</span>
            <p className="text-[11px]">+91 8289900297 · Kerala, India</p>
            <p className="text-[10px] font-mono text-slate-500">© 2026 Swanaya Media Enterprises.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
