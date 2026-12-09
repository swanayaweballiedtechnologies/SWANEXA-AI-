/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Wrench,
  Calendar,
  Award,
  CheckCircle2,
  Plus,
  Handshake,
  Sparkles,
} from 'lucide-react';
import {
  SwanayaDatabase,
  User,
  Student,
  ClassSchedule,
  Project,
  IndustryTieUp,
  Subject,
} from '../db/mockDb';
import CourseTimetableHub from './CourseTimetableHub';

interface TrainerPortalProps {
  currentUser: User;
  onRefreshAllData: () => void;
}

export default function TrainerPortal({
  currentUser,
  onRefreshAllData,
}: TrainerPortalProps) {
  const [students, setStudents] = useState<Student[]>(() => SwanayaDatabase.get<Student[]>('students') || []);
  const [classes, setClasses] = useState<ClassSchedule[]>(() => SwanayaDatabase.get<ClassSchedule[]>('classes') || []);
  const [projects] = useState<Project[]>(() => SwanayaDatabase.get<Project[]>('projects') || []);
  const [subjects] = useState<Subject[]>(() => SwanayaDatabase.get<Subject[]>('subjects') || []);
  const [tieUps] = useState<IndustryTieUp[]>(() => SwanayaDatabase.get<IndustryTieUp[]>('industryTieUps') || []);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [newSkill, setNewSkill] = useState('');
  const [workshopTitle, setWorkshopTitle] = useState('');
  const [workshopRoom, setWorkshopRoom] = useState('Studio Production Lab B');
  const [trainerNotice, setTrainerNotice] = useState<string | null>(null);
  const [activeSubView, setActiveSubView] = useState<'workshops' | 'my-timetable'>('workshops');

  const labSessions = classes.filter((c) => c.type === 'LAB' || c.type === 'WORKSHOP' || c.type === 'HYBRID');

  const handleEndorseSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !newSkill.trim()) return;
    const updated = students.map((st) => {
      if (st.id !== selectedStudentId) return st;
      const mergedSkills = st.skills.includes(newSkill.trim()) ? st.skills : [...st.skills, newSkill.trim()];
      const nextScore = Math.min(100, (st.careerReadinessScore || 60) + 4);
      return { ...st, skills: mergedSkills, careerReadinessScore: nextScore };
    });
    SwanayaDatabase.set('students', updated);
    setStudents(updated);
    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'TRAINER_SKILL_ENDORSED',
      `Endorsed skill "${newSkill.trim()}" for student ${selectedStudentId}`
    );
    setNewSkill('');
    setTrainerNotice('Validated studio skill badge and updated student readiness score.');
    onRefreshAllData();
  };

  const handleScheduleWorkshop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workshopTitle.trim()) return;
    const batchId = SwanayaDatabase.get<any[]>('batches')?.[0]?.id || 'b-1';
    const courseId = SwanayaDatabase.get<any[]>('courses')?.[0]?.id || 'c-1';
    const subjectId = subjects[0]?.id || 'sub-1';
    const newSession: ClassSchedule = {
      id: `cls-lab-${Date.now()}`,
      courseId,
      batchId,
      subjectId,
      instructorId: currentUser.id,
      date: new Date().toISOString().split('T')[0],
      startTime: '03:00 PM',
      endTime: '05:00 PM',
      room: `${workshopRoom} (${workshopTitle.trim()})`,
      type: 'LAB',
    };
    const next = [newSession, ...classes];
    SwanayaDatabase.set('classes', next);
    setClasses(next);
    SwanayaDatabase.log(currentUser.email, currentUser.name, 'LAB_WORKSHOP_SCHEDULED', workshopTitle.trim());
    setWorkshopTitle('');
    setTrainerNotice(`Scheduled studio lab workshop "${workshopTitle.trim()}".`);
    onRefreshAllData();
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="glass-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-violet-400 font-semibold">
            <Wrench className="w-4 h-4" />
            <span>Professional Academy &amp; Studio Trainer Portal</span>
          </div>
          <h2 className="text-2xl font-serif font-bold text-white">
            Hands-On Labs, Skill Rubrics &amp; Placement Readiness
          </h2>
          <p className="text-xs text-slate-400">
            Coordinate practical workshops, validate technical &amp; production skills, and prepare scholars for industry tie-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubView('workshops')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeSubView === 'workshops'
                ? 'bg-violet-600 text-white'
                : 'bg-[#060b1d] border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Workshops &amp; Rubrics ({labSessions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('my-timetable')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeSubView === 'my-timetable'
                ? 'bg-violet-600 text-white'
                : 'bg-[#060b1d] border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>My Academy Timetable</span>
          </button>
        </div>
      </div>

      {trainerNotice && (
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs flex items-center justify-between">
          <span>{trainerNotice}</span>
          <button type="button" onClick={() => setTrainerNotice(null)} className="text-slate-400 hover:text-white cursor-pointer">
            Close
          </button>
        </div>
      )}

      {activeSubView === 'my-timetable' ? (
        <CourseTimetableHub
          currentUser={currentUser}
          institutionId={SwanayaDatabase.getActiveTenant()?.id || 'ten-swanaya-academy'}
          institutionName={SwanayaDatabase.getActiveTenant()?.institutionName}
          isDemoSandbox={
            ['ten-demo-sandbox', 'ten-early-college', 'ten-early-academy'].includes(
              SwanayaDatabase.getActiveTenant()?.id || ''
            ) || Boolean(currentUser?.isDemo)
          }
          defaultEducationType="ACADEMY"
          compactPersonalFilter="MY_TEACHING"
          onRefreshGlobalData={onRefreshAllData}
        />
      ) : (
      /* Main Split Grid */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Lab Schedule & New Workshop */}
        <div className="lg:col-span-7 space-y-6">
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span>Studio Workshops &amp; Practical Lab Roster</span>
            </h3>

            <div className="space-y-2.5">
              {labSessions.map((cls) => (
                <div
                  key={cls.id}
                  className="p-3.5 rounded-xl bg-[#050918]/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{cls.room}</p>
                    <p className="text-slate-400 font-mono tabular-nums">
                      {cls.date} · {cls.startTime} – {cls.endTime}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-violet-300 font-semibold">{cls.type}</span>
                </div>
              ))}
              {labSessions.length === 0 && (
                <p className="text-xs text-slate-400">No studio lab sessions scheduled yet.</p>
              )}
            </div>

            <form onSubmit={handleScheduleWorkshop} className="pt-4 border-t border-slate-800 space-y-3 text-xs">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-blue-400" />
                <span>Schedule Studio Workshop</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={workshopTitle}
                  onChange={(e) => setWorkshopTitle(e.target.value)}
                  placeholder="Workshop Topic (e.g. DaVinci Color Sprint)"
                  className="bg-[#050918] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  required
                  value={workshopRoom}
                  onChange={(e) => setWorkshopRoom(e.target.value)}
                  placeholder="Lab / Studio Name"
                  className="bg-[#050918] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Publish Lab Workshop
              </button>
            </form>
          </div>
        </div>

        {/* Right: Skill Rubric Endorsement & Tie-Ups */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>Endorse Practical Skill Proficiency</span>
            </h3>

            <form onSubmit={handleEndorseSkill} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-medium block">Select Cohort Scholar</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.studentId}) — Readiness {s.careerReadinessScore}%
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-300 font-medium block">Competency / Tool Verified</label>
                <input
                  type="text"
                  required
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  placeholder="e.g. FastAPI Microservices, Lighting Rigging"
                  className="w-full bg-[#050918] border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Verify Skill &amp; Update Readiness
              </button>
            </form>

            {students.length > 0 && (
              <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                <p className="text-slate-400 font-semibold">Recent Capstone &amp; Readiness Roster</p>
                {students.slice(0, 3).map((st) => (
                  <div key={st.id} className="flex items-center justify-between py-1.5">
                    <span className="text-slate-200">{st.name}</span>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      {st.skills.length} skills · {st.careerReadinessScore}%
                    </span>
                  </div>
                ))}
                <p className="text-slate-500 text-[11px]">Active Capstone Projects: {projects.length}</p>
              </div>
            )}
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-3">
            <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
              <Handshake className="w-4 h-4 text-sky-400" />
              <span>Linked Industry Tie-Ups</span>
            </h3>
            {tieUps.length === 0 ? (
              <p className="text-xs text-slate-400">No industry placement tie-ups recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {tieUps.slice(0, 3).map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-[#050918]/70 border border-slate-800 text-xs">
                    <div className="flex justify-between font-semibold text-white">
                      <span>{t.partnerName}</span>
                      <span className="text-blue-300 font-mono">{t.seatsAllocated} seats</span>
                    </div>
                    <p className="text-slate-400">{t.sector}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
