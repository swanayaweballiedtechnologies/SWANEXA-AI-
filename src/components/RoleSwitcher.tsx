/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Shield, ChevronDown, Check, RefreshCw } from 'lucide-react';
import { User, UserRole } from '../db/mockDb';

interface RoleSwitcherProps {
  users: User[];
  activeUser: User;
  onSelectUser: (user: User) => void;
}

export default function RoleSwitcher({ users, activeUser, onSelectUser }: RoleSwitcherProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  const getRoleBadgeColor = (role: UserRole) => {
    switch (role) {
      case 'MD':
        return 'text-violet-300 border-violet-500/30 bg-violet-500/10';
      case 'PRINCIPAL':
        return 'text-sky-300 border-sky-500/30 bg-sky-500/10';
      case 'HOD':
        return 'text-blue-300 border-blue-500/30 bg-blue-500/10';
      case 'SUPER_ADMIN':
        return 'text-rose-300 border-rose-500/25 bg-rose-500/10';
      case 'ADMIN':
        return 'text-blue-300 border-blue-500/25 bg-blue-500/10';
      case 'ACADEMIC_ADMIN':
        return 'text-sky-300 border-sky-500/25 bg-sky-500/10';
      case 'REVIEWER':
        return 'text-cyan-300 border-cyan-500/25 bg-cyan-500/10';
      case 'ALUMNI':
        return 'text-emerald-300 border-emerald-500/25 bg-emerald-500/10';
      case 'INSTRUCTOR':
        return 'text-emerald-300 border-emerald-500/25 bg-emerald-500/10';
      case 'TRAINER':
        return 'text-violet-300 border-violet-500/25 bg-violet-500/10';
      case 'STUDENT':
        return 'text-indigo-300 border-indigo-500/25 bg-indigo-500/10';
      case 'FINANCE':
        return 'text-teal-300 border-teal-500/25 bg-teal-500/10';
      case 'COUNSELLOR':
        return 'text-purple-300 border-purple-500/25 bg-purple-500/10';
      case 'CAREER':
        return 'text-pink-300 border-pink-500/25 bg-pink-500/10';
      case 'PARENT':
        return 'text-blue-200 border-blue-500/25 bg-blue-500/10';
      case 'EXAM_CONTROLLER':
        return 'text-amber-300 border-amber-500/30 bg-amber-500/10';
      case 'COURSE_DIRECTOR':
        return 'text-indigo-300 border-indigo-500/30 bg-indigo-500/10';
      case 'TUTOR':
        return 'text-emerald-200 border-emerald-500/25 bg-emerald-500/10';
      case 'EVENT_COORDINATOR':
        return 'text-fuchsia-300 border-fuchsia-500/25 bg-fuchsia-500/10';
      case 'OFFICE_STAFF':
        return 'text-cyan-200 border-cyan-500/25 bg-cyan-500/10';
      case 'EMPLOYER':
        return 'text-amber-200 border-amber-400/30 bg-amber-500/10';
      default:
        return 'text-slate-300 border-slate-500/25 bg-slate-500/10';
    }
  };

  const getRoleExplanation = (role: UserRole) => {
    switch (role) {
      case 'MD':
        return 'Managing Director — Executive oversight, BI intelligence, full institution controls.';
      case 'PRINCIPAL':
        return 'Campus Principal — Governance KPIs, unified approval centre, circular broadcasts.';
      case 'HOD':
        return 'Head of Department — Weekly timetables, syllabus verification, marks & letter review.';
      case 'SUPER_ADMIN':
        return 'System-wide tenant administration, audit trails, backup export & infrastructure settings.';
      case 'ADMIN':
        return 'Institution Admin — Manage students, batches, admissions, courses, and operations.';
      case 'ACADEMIC_ADMIN':
        return 'Curriculum builder (subjects/semesters), timetable coordinator, and grades mapper.';
      case 'EXAM_CONTROLLER':
        return 'Controller of Examinations — Seat allocation, invigilators, marks validation & locks.';
      case 'COURSE_DIRECTOR':
        return 'Course Director — Program creator, online syllabus designer & CO-PO outcomes matrix.';
      case 'TUTOR':
        return 'Class Tutor — First-stage bonafide verification, scholar mentoring & cohort tracking.';
      case 'EVENT_COORDINATOR':
        return 'Event Coordinator — Campus events, registrations, venue bookings & certificates.';
      case 'OFFICE_STAFF':
        return 'Office Staff — Official certificate processing, dispatch & venue coordination.';
      case 'REVIEWER':
        return 'Academic Reviewer — Read-only evaluation mode for curriculum, projects, and transcripts.';
      case 'ALUMNI':
        return 'Alumni Network — View graduated course archives, verified certificates, and placements.';
      case 'INSTRUCTOR':
        return 'Faculty Dashboard — Class attendance, assignments, marks entry & student grading.';
      case 'TRAINER':
        return 'Industry Trainer — Practical lab sessions, technical skill endorsements, industry tie-ups.';
      case 'STUDENT':
        return 'Student Portal — Classroom timetable, LMS, exams, bonafide requests & intelligence passport.';
      case 'FINANCE':
        return 'Finance Desk — Receivables summary, fee ledger, invoices, and simulated receipts.';
      case 'COUNSELLOR':
        return 'Admissions CRM — Stage-by-stage prospect lead conversion pipeline.';
      case 'CAREER':
        return 'Career & Placements — Readiness scoring, employer tie-ups, and simulated public portfolios.';
      case 'EMPLOYER':
        return 'Recruiting Partner — Campus drives, Student Intelligence Passports & shortlisting.';
      case 'PARENT':
        return 'Parent/Guardian Portal — Ward academic progress, exam results, attendance & fee statements.';
      default:
        return 'Institutional Workspace Access.';
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between gap-2 bg-[#091128] border border-blue-500/25 rounded-lg px-3 py-1.5 text-xs text-slate-200 hover:border-blue-400/50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <p className="font-semibold text-slate-200 text-[11px] leading-tight truncate flex items-center gap-1.5">
            <span className="truncate">{activeUser.name}</span>
            <span
              className={`text-[9px] font-mono border px-1.5 py-0.5 rounded font-bold uppercase shrink-0 ${getRoleBadgeColor(
                activeUser.role
              )}`}
            >
              {activeUser.role.replace('_', ' ')}
            </span>
          </p>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/20" onClick={() => setIsOpen(false)} />
          <div className="absolute left-0 md:right-0 md:left-auto mt-2 w-80 bg-[#060b1d] border border-blue-500/30 rounded-xl shadow-2xl z-50 p-3 max-h-[460px] overflow-y-auto">
            <div className="pb-2 mb-2 border-b border-slate-800">
              <p className="text-[10px] font-bold tracking-widest text-blue-300 uppercase flex items-center gap-1.5">
                <RefreshCw className="w-3 h-3 text-violet-400" />
                Switch Role / User Perspective
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Preview tenant permissions across leadership, faculty, and learner portals.
              </p>
            </div>

            <div className="space-y-1">
              {users.map((usr) => (
                <button
                  type="button"
                  key={usr.id}
                  onClick={() => {
                    onSelectUser(usr);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg hover:bg-[#0b132b] transition-colors flex items-start gap-2.5 border cursor-pointer ${
                    usr.id === activeUser.id ? 'bg-[#0b132b] border-blue-500/35' : 'border-transparent'
                  }`}
                >
                  <img
                    src={usr.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(usr.name)}`}
                    alt={usr.name}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 shrink-0 object-cover"
                  />
                  <div className="flex-grow space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-100 flex items-center gap-1 truncate">
                        <span className="truncate">{usr.name}</span>
                        {usr.isVerified && (
                          <span className="inline-flex items-center text-emerald-400 shrink-0" title="Verified Account">
                            <Check className="w-3 h-3 border border-emerald-500/40 bg-emerald-500/20 rounded-full p-0.5" />
                          </span>
                        )}
                      </p>
                      {usr.id === activeUser.id && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                    </div>
                    <div>
                      <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${getRoleBadgeColor(usr.role)}`}>
                        {usr.role.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-normal pt-1 border-t border-slate-800/80">
                      {getRoleExplanation(usr.role)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
