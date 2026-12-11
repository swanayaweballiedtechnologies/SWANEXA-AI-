/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Building2,
  GraduationCap,
  Sparkles,
  CheckCircle2,
  X,
  ArrowRight,
  ArrowLeft,
  Mail,
  Phone,
  Globe,
  MapPin,
  Lock,
  User,
  ShieldCheck,
  Layers,
  Sliders,
  AlertCircle,
  BookOpen,
  Calendar,
  Briefcase,
  Users,
  DollarSign,
  FileText,
  Megaphone,
  BarChart3,
  Bot,
  Video,
  Wrench,
  Award,
} from 'lucide-react';
import type {
  Tenant,
  EducationType,
  InstitutionType,
  ModuleSpec,
} from '../types/saas';
import { COLLEGE_CORE_MODULES, ACADEMY_CORE_MODULES } from '../types/saas';
import { setAuthToken } from '../utils/authSession';
import { SwanayaDatabase } from '../db/mockDb';

interface InstitutionOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (tenant: Tenant, user: any) => void;
}

export default function InstitutionOnboardingModal({
  isOpen,
  onClose,
  onSuccess,
}: InstitutionOnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Education Type Selection
  const [educationType, setEducationType] = useState<EducationType>('COLLEGE');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('COLLEGE');

  // Step 2: Institution & Administrator Profile
  const [institutionName, setInstitutionName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [address, setAddress] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [city, setCity] = useState('');

  // Admin Account Details
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Step 3: Module Selection Interface
  const currentAvailableModules =
    educationType === 'COLLEGE' ? COLLEGE_CORE_MODULES : ACADEMY_CORE_MODULES;

  const [selectedModuleIds, setSelectedModuleIds] = useState<string[]>(() =>
    COLLEGE_CORE_MODULES.map((m) => m.id)
  );

  // Step 4: Smart Campus Navigation, QR & Optional 3D Experience Setup
  const [campusName, setCampusName] = useState('');
  const [buildingCount, setBuildingCount] = useState(2);
  const [hallCount, setHallCount] = useState(4);
  const [qrPrefix, setQrPrefix] = useState('SWX-NAV');
  const [addon3dNavigation, setAddon3dNavigation] = useState(false);
  const [addonVirtualTourVideo, setAddonVirtualTourVideo] = useState(false);
  const [preview3dOpen, setPreview3dOpen] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleEducationTypeChange = (type: EducationType) => {
    setEducationType(type);
    if (type === 'COLLEGE') {
      setInstitutionType('COLLEGE');
      setSelectedModuleIds(COLLEGE_CORE_MODULES.map((m) => m.id));
    } else {
      setInstitutionType('MEDIA_ACADEMY');
      setSelectedModuleIds(ACADEMY_CORE_MODULES.map((m) => m.id));
    }
  };

  const toggleModule = (id: string) => {
    setSelectedModuleIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const selectAllModules = () => {
    setSelectedModuleIds(currentAvailableModules.map((m) => m.id));
  };

  const selectEssentialModules = () => {
    // Select first 8 core modules
    setSelectedModuleIds(currentAvailableModules.slice(0, 8).map((m) => m.id));
  };

  const handleStep1Next = () => {
    setStep(2);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (
      !institutionName.trim() ||
      !officialEmail.trim() ||
      !contactNumber.trim() ||
      !adminName.trim() ||
      !adminEmail.trim() ||
      !adminUsername.trim() ||
      !adminPassword
    ) {
      setError('Please fill in all required institutional and administrator fields.');
      return;
    }
    if (adminPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setStep(3);
  };

  const handleFinalSubmit = async () => {
    setError(null);
    if (selectedModuleIds.length === 0) {
      setError('Please activate at least one module for your institution workspace.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/saas/institution-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          educationType,
          institutionName: institutionName.trim(),
          institutionType,
          logoUrl: logoUrl.trim() || undefined,
          address: address.trim(),
          officialEmail: officialEmail.trim().toLowerCase(),
          contactNumber: contactNumber.trim(),
          websiteUrl: websiteUrl.trim() || undefined,
          city: city.trim() || undefined,
          adminName: adminName.trim(),
          adminEmail: adminEmail.trim().toLowerCase(),
          adminUsername: adminUsername.trim().toLowerCase(),
          adminPassword,
          activatedModules: selectedModuleIds,
          addon3dNavigation,
          addonVirtualTourVideo,
          campusNavActivated: true,
          campusNavSummary: {
            campusName: campusName.trim() || `${institutionName.trim()} Main Campus`,
            buildingCount: Math.max(1, Number(buildingCount) || 2),
            hallCount: Math.max(1, Number(hallCount) || 4),
            floorplanUploaded: false,
            qrGeneratedCount: Math.max(1, Number(hallCount) || 4),
            qrPrefix: qrPrefix.trim() || 'SWX-NAV',
          },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to onboard institution.');
      }

      setAuthToken(data.token || null);
      SwanayaDatabase.setActiveTenant(data.tenant);

      onSuccess(data.tenant, data.user);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Error occurred during institution registration.');
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  const getModuleIcon = (iconName: string) => {
    switch (iconName) {
      case 'Building2': return <Building2 className="w-4 h-4 text-blue-400" />;
      case 'Users': return <Users className="w-4 h-4 text-blue-400" />;
      case 'GraduationCap': return <GraduationCap className="w-4 h-4 text-sky-400" />;
      case 'Layers': return <Layers className="w-4 h-4 text-violet-400" />;
      case 'BookOpen': return <BookOpen className="w-4 h-4 text-emerald-400" />;
      case 'UserCheck': return <User className="w-4 h-4 text-blue-400" />;
      case 'ClipboardCheck': return <CheckCircle2 className="w-4 h-4 text-amber-400" />;
      case 'Calendar': return <Calendar className="w-4 h-4 text-sky-400" />;
      case 'FileText': return <FileText className="w-4 h-4 text-violet-400" />;
      case 'DollarSign': return <DollarSign className="w-4 h-4 text-emerald-400" />;
      case 'Briefcase': return <Briefcase className="w-4 h-4 text-amber-400" />;
      case 'Library': return <BookOpen className="w-4 h-4 text-sky-400" />;
      case 'Megaphone': return <Megaphone className="w-4 h-4 text-rose-400" />;
      case 'BarChart3': return <BarChart3 className="w-4 h-4 text-blue-400" />;
      case 'Bot': return <Bot className="w-4 h-4 text-violet-400" />;
      case 'Globe': return <Globe className="w-4 h-4 text-sky-400" />;
      case 'Video': return <Video className="w-4 h-4 text-violet-400" />;
      case 'Wrench': return <Wrench className="w-4 h-4 text-amber-400" />;
      case 'Award': return <Award className="w-4 h-4 text-emerald-400" />;
      case 'ShieldCheck': return <ShieldCheck className="w-4 h-4 text-blue-400" />;
      default: return <Sparkles className="w-4 h-4 text-blue-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[#060b1d] border border-blue-500/25 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Top Accent Gradient */}
        <div
          className={`h-1.5 bg-gradient-to-r ${
            educationType === 'COLLEGE'
              ? 'from-blue-600 via-sky-400 to-indigo-600'
              : 'from-violet-600 via-purple-400 to-pink-600'
          }`}
        />

        {/* Modal Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-lg bg-[#0b132b] border border-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer z-10"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header Progress Indicators */}
        <div className="px-6 md:px-8 pt-6 pb-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-blue-400 font-bold">
              SWANNEXA AI ONBOARDING
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-xs text-slate-300">
              Step {step} of 4:{' '}
              {step === 1
                ? 'Institution Type'
                : step === 2
                ? 'Campus & Admin Profile'
                : step === 3
                ? 'Module Selection'
                : 'Campus Map & 3D Experience'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`w-7 h-1.5 rounded-full transition-all ${
                  step === s
                    ? educationType === 'COLLEGE'
                      ? 'bg-blue-400 w-10'
                      : 'bg-violet-400 w-10'
                    : step > s
                    ? 'bg-emerald-400'
                    : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="p-6 md:p-8 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="p-3 mb-5 bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 1: CHOOSE INSTITUTION TYPE (College ERP vs Academy LMS) */}
          {/* ========================================================================= */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <h2 className="text-2xl md:text-3xl font-serif font-bold text-white">
                  Select Your Institution Type
                </h2>
                <p className="text-xs text-slate-400">
                  SWANNEXA AI provides tailored, isolated workspaces for Colleges &amp; Universities or Professional Academies &amp; Training Institutes.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                {/* Option 1: College / University ERP */}
                <button
                  type="button"
                  onClick={() => handleEducationTypeChange('COLLEGE')}
                  className={`p-6 rounded-2xl border text-left transition-all cursor-pointer relative overflow-hidden group ${
                    educationType === 'COLLEGE'
                      ? 'bg-blue-500/10 border-blue-400 shadow-xl shadow-blue-500/10'
                      : 'bg-[#091128] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-blue-400">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    {educationType === 'COLLEGE' && (
                      <span className="flex items-center gap-1 text-[11px] font-mono uppercase font-bold text-blue-400 bg-blue-500/20 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Selected
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-serif font-bold text-white group-hover:text-blue-300 transition-colors">
                    College / University ERP
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Designed for higher education campuses, degree colleges, autonomous universities, and polytechnics.
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-1.5 text-[11px] text-slate-300">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Principal Executive Governance &amp; Department HOD Portals</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Curriculum Regulations, Degrees &amp; Examination Controller</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Accreditation (NAAC/NIRF) BI Analytics &amp; Condonation Lists</span>
                    </div>
                  </div>
                </button>

                {/* Option 2: Professional Academy / Training Institute LMS */}
                <button
                  type="button"
                  onClick={() => handleEducationTypeChange('ACADEMY')}
                  className={`p-6 rounded-2xl border text-left transition-all cursor-pointer relative overflow-hidden group ${
                    educationType === 'ACADEMY'
                      ? 'bg-violet-500/10 border-violet-400 shadow-xl shadow-violet-500/10'
                      : 'bg-[#091128] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-12 h-12 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-400">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    {educationType === 'ACADEMY' && (
                      <span className="flex items-center gap-1 text-[11px] font-mono uppercase font-bold text-violet-400 bg-violet-500/20 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Selected
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-serif font-bold text-white group-hover:text-violet-300 transition-colors">
                    Professional Academy / Training LMS
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Built for media science academies, coding bootcamps, design studios, and corporate vocational institutes.
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-1.5 text-[11px] text-slate-300">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>Academy Director Desk &amp; Professional Trainer Portals</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>Diploma &amp; Certificate Studio Hubs with Portfolio Grading</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>Industry MoUs, Internship Tracks &amp; Placement Pipeline</span>
                    </div>
                  </div>
                </button>
              </div>

              {/* Sub-Category Selector */}
              <div className="p-4 bg-[#091128] border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <label className="text-xs font-semibold text-slate-200">
                    Specific Institution Classification:
                  </label>
                  <p className="text-[11px] text-slate-400">
                    Tailors regulatory reporting and default grading schemes.
                  </p>
                </div>

                <select
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value as InstitutionType)}
                  className="bg-[#060b1d] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                >
                  {educationType === 'COLLEGE' ? (
                    <>
                      <option value="COLLEGE">Autonomous Degree College</option>
                      <option value="UNIVERSITY">University Campus / Faculty</option>
                      <option value="POLYTECHNIC">Polytechnic / Technical Institute</option>
                      <option value="SCHOOL">K-12 Higher Secondary School</option>
                    </>
                  ) : (
                    <>
                      <option value="MEDIA_ACADEMY">Media &amp; Arts Academy</option>
                      <option value="TRAINING_INSTITUTE">Professional Training Institute</option>
                    </>
                  )}
                </select>
              </div>

              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleStep1Next}
                  className={`px-6 py-2.5 rounded-lg text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                    educationType === 'COLLEGE'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/20'
                      : 'bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 shadow-lg shadow-violet-500/20'
                  }`}
                >
                  <span>Continue to Campus Profile</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 2: INSTITUTION & ADMINISTRATOR PROFILE */}
          {/* ========================================================================= */}
          {step === 2 && (
            <form onSubmit={handleStep2Next} className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl md:text-2xl font-serif font-bold text-white">
                  Institution &amp; Leadership Profile
                </h2>
                <p className="text-xs text-slate-400">
                  Enter official campus records and configure the primary administrator account for{' '}
                  <strong className="text-blue-300">
                    {educationType === 'COLLEGE' ? 'Principal & College Admin' : 'Academy Director'}
                  </strong>
                  .
                </p>
              </div>

              {/* Institution Details */}
              <div className="space-y-3 p-4 bg-[#091128] border border-slate-800 rounded-xl">
                <h3 className="text-xs font-mono uppercase font-bold text-blue-400 tracking-wider">
                  1. Institution Details
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Official Institution Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kaveri Institute of Technology & Media Sciences"
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Official Email *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="admissions@kavericollege.edu.in"
                      value={officialEmail}
                      onChange={(e) => setOfficialEmail(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Contact Phone / Mobile *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="+91 8289900297"
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Campus Website Domain (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="kavericollege.edu.in"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      City / State / Campus Location
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Kochi, Kerala"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Full Campus Address
                    </label>
                    <input
                      type="text"
                      placeholder="Campus Road, Tech Hub Sector 4, Kerala - 682024"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Institution Logo URL (Optional)
                    </label>
                    <input
                      type="url"
                      placeholder="https://example.com/assets/logo.png"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>
                </div>
              </div>

              {/* Administrator Account Details */}
              <div className="space-y-3 p-4 bg-[#091128] border border-slate-800 rounded-xl">
                <h3 className="text-xs font-mono uppercase font-bold text-violet-400 tracking-wider">
                  2. Primary Administrator Account ({educationType === 'COLLEGE' ? 'Principal' : 'Academy Director'})
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Administrator Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dr. K. Radhakrishnan"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Administrator Email *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="principal@kavericollege.edu.in"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Login Username *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. principal_radhakrishnan"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase font-semibold">
                      Account Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="•••••••• (Min 6 characters)"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  className={`px-6 py-2.5 rounded-lg text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                    educationType === 'COLLEGE'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/20'
                      : 'bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 shadow-lg shadow-violet-500/20'
                  }`}
                >
                  <span>Configure Modules ({currentAvailableModules.length} Available)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* ========================================================================= */}
          {/* STEP 3: MODULE SELECTION INTERFACE */}
          {/* ========================================================================= */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-mono uppercase text-blue-400 font-bold">
                    MODULE ACTIVATION &amp; GOVERNANCE
                  </span>
                  <h2 className="text-xl md:text-2xl font-serif font-bold text-white">
                    Activate Modules for {institutionName || 'Your Campus'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Activate or deactivate individual modules according to your institution&apos;s requirements. You can reconfigure module visibility anytime.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={selectAllModules}
                    className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-blue-300 rounded text-xs font-semibold cursor-pointer"
                  >
                    Select All ({currentAvailableModules.length})
                  </button>
                  <button
                    type="button"
                    onClick={selectEssentialModules}
                    className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-xs font-semibold cursor-pointer"
                  >
                    Core Minimal (8)
                  </button>
                </div>
              </div>

              {/* Module Grid (16 Cards) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[46vh] overflow-y-auto pr-1">
                {currentAvailableModules.map((mod: ModuleSpec, idx: number) => {
                  const isChecked = selectedModuleIds.includes(mod.id);
                  return (
                    <button
                      type="button"
                      key={mod.id}
                      onClick={() => toggleModule(mod.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                        isChecked
                          ? educationType === 'COLLEGE'
                            ? 'bg-blue-500/10 border-blue-400/50 shadow-sm'
                            : 'bg-violet-500/10 border-violet-400/50 shadow-sm'
                          : 'bg-[#091128] border-slate-800 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <div className="p-2 rounded-lg bg-[#060b1d] border border-slate-800 shrink-0 mt-0.5">
                        {getModuleIcon(mod.iconName)}
                      </div>

                      <div className="flex-grow space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-serif font-bold text-white flex items-center gap-1.5">
                            <span className="text-slate-500 font-mono text-[10px]">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            {mod.name}
                          </span>
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              isChecked
                                ? educationType === 'COLLEGE'
                                  ? 'bg-blue-500 border-blue-500 text-white'
                                  : 'bg-violet-500 border-violet-500 text-white'
                                : 'border-slate-600 bg-[#060b1d]'
                            }`}
                          >
                            {isChecked && <CheckCircle2 className="w-3.5 h-3.5" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-tight">
                          {mod.description}
                        </p>
                        <div className="flex items-center gap-2 pt-1 text-[9px] font-mono text-slate-500">
                          <span className="uppercase text-slate-400">{mod.category}</span>
                          <span>·</span>
                          <span>Roles: {mod.defaultRoles.join(', ')}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Status summary */}
              <div className="p-3 bg-[#091128] border border-slate-800 rounded-xl flex items-center justify-between text-xs text-slate-300">
                <span>
                  Active Selection:{' '}
                  <strong className="text-white font-mono">{selectedModuleIds.length}</strong> of{' '}
                  <strong className="text-white font-mono">{currentAvailableModules.length}</strong> modules enabled.
                </span>
                <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready to Deploy
                </span>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className={`px-6 py-2.5 rounded-lg text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                    educationType === 'COLLEGE'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/20'
                      : 'bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 shadow-lg shadow-violet-500/20'
                  }`}
                >
                  <span>Continue to Campus Map &amp; 3D</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* STEP 4: SMART CAMPUS NAVIGATION, QR & OPTIONAL 3D/4D DIGITAL TWIN SETUP */}
          {/* ========================================================================= */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-mono uppercase text-blue-400 font-bold">
                    EXAM CONTROL &amp; SMART CAMPUS NAVIGATION
                  </span>
                  <h2 className="text-xl md:text-2xl font-serif font-bold text-white">
                    Campus Wayfinding &amp; 3D Experience Setup
                  </h2>
                  <p className="text-xs text-slate-400">
                    2D Interactive Campus Maps, Exam Seat Locator &amp; QR Wayfinding are included standard. Preview the optional 3D/4D Campus Experience below before deployment.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPreview3dOpen((prev) => !prev)}
                  className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-blue-500/30 text-blue-300 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                >
                  {preview3dOpen ? 'Hide 3D Preview' : 'Preview 3D Experience'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Campus Blueprint Config */}
                <div className="p-4 bg-[#091128] border border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-mono uppercase font-bold text-emerald-400">
                      Standard Plan Included (Active)
                    </h3>
                    <span className="text-[10px] font-mono text-emerald-300">2D Map + QR + PDF</span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-mono text-slate-300 uppercase">Primary Campus Name</label>
                    <input
                      type="text"
                      value={campusName}
                      onChange={(e) => setCampusName(e.target.value)}
                      placeholder={`${institutionName || 'Academic'} Main Campus`}
                      className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-slate-400 uppercase">Buildings</label>
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={buildingCount}
                        onChange={(e) => setBuildingCount(Number(e.target.value) || 1)}
                        className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-slate-400 uppercase">Exam Halls</label>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={hallCount}
                        onChange={(e) => setHallCount(Number(e.target.value) || 1)}
                        className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-slate-400 uppercase">QR Prefix</label>
                      <input
                        type="text"
                        value={qrPrefix}
                        onChange={(e) => setQrPrefix(e.target.value.toUpperCase())}
                        placeholder="SWX-NAV"
                        className="w-full bg-[#060b1d] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono uppercase"
                      />
                    </div>
                  </div>
                </div>

                {/* Premium 3D Add-on Card */}
                <div className="p-4 bg-[#091128] border border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-mono uppercase font-bold text-amber-300">
                      Premium 3D/4D Campus Experience
                    </h3>
                    <span className="text-[10px] font-mono text-amber-300">Optional Add-On</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Activate interactive Three.js 3D campus navigation, floor slicing, 4D exam session occupancy view, and campus walkthrough video showcase.
                  </p>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAddon3dNavigation((v) => !v)}
                      className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between text-xs cursor-pointer transition-all ${
                        addon3dNavigation
                          ? 'bg-blue-500/15 border-blue-400 text-white'
                          : 'bg-[#060b1d] border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="font-semibold">3D / 4D Campus Twin &amp; Route Engine</span>
                      <span className="font-mono text-[10px] uppercase">
                        {addon3dNavigation ? 'Enabled' : 'Add'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAddonVirtualTourVideo((v) => !v)}
                      className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between text-xs cursor-pointer transition-all ${
                        addonVirtualTourVideo
                          ? 'bg-violet-500/15 border-violet-400 text-white'
                          : 'bg-[#060b1d] border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="font-semibold">Campus 3D Walkthrough Video Hosting</span>
                      <span className="font-mono text-[10px] uppercase">
                        {addonVirtualTourVideo ? 'Enabled' : 'Add'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {preview3dOpen && (
                <div className="p-4 bg-[#070d20] border border-blue-500/25 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <MapPin className="w-4 h-4 text-sky-400" />
                      <span>
                        Interactive 3D Preview Ready ({campusName.trim() || `${institutionName || 'Campus'} Blueprint`})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Initializes {buildingCount} academic block{buildingCount > 1 ? 's' : ''}, {hallCount} exam halls, QR prefix <span className="font-mono text-sky-300">{qrPrefix || 'SWX-NAV'}</span>, and step-free accessible routing on launch.
                    </p>
                  </div>
                  <div className="text-right shrink-0 text-[11px] font-mono">
                    <div className="text-emerald-400">2D Map &amp; QR: Standard</div>
                    <div className={addon3dNavigation ? 'text-blue-300' : 'text-amber-300'}>
                      3D/4D Mode: {addon3dNavigation ? 'Activated' : 'Preview Only'}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-4 py-2 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={loading}
                  className={`px-8 py-3 rounded-lg text-white text-xs font-bold font-mono uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                    educationType === 'COLLEGE'
                      ? 'bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-xl shadow-blue-500/25'
                      : 'bg-gradient-to-r from-violet-600 via-purple-500 to-pink-600 hover:from-violet-500 hover:to-pink-500 shadow-xl shadow-violet-500/25'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {loading ? 'Provisioning Workspace...' : 'Deploy & Enter Institution Workspace'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
