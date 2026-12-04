/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Briefcase, ArrowRight, RefreshCw, Handshake, Plus } from 'lucide-react';
import { SwanayaDatabase, Student, Course, IndustryTieUp } from '../db/mockDb';

interface CareerPortalProps {
  onSelectPortfolio: (student: Student) => void;
  onRefreshAllData: () => void;
}

export default function CareerPortal({ onSelectPortfolio, onRefreshAllData }: CareerPortalProps) {
  const [students, setStudents] = useState<Student[]>(() => SwanayaDatabase.get<Student[]>('students'));
  const [courses] = useState<Course[]>(() => SwanayaDatabase.get<Course[]>('courses'));
  const [tieUps, setTieUps] = useState<IndustryTieUp[]>(
    () => SwanayaDatabase.get<IndustryTieUp[]>('industryTieUps') || []
  );

  const [partnerName, setPartnerName] = useState('');
  const [sector, setSector] = useState('AI & Software Engineering');
  const [tieUpType, setTieUpType] = useState<IndustryTieUp['tieUpType']>('PLACEMENT_MOUS');
  const [seatsAllocated, setSeatsAllocated] = useState(4);

  const handleRecalculateScores = () => {
    const updated = students.map((st) => {
      const skillsWeight = Math.min(st.skills.length * 8, 40);
      const projectWeight = Math.min(st.projectsCount * 20, 40);
      const attendanceFactor = st.attendancePercentage >= 90 ? 20 : st.attendancePercentage >= 75 ? 10 : 0;
      const score = Math.min(skillsWeight + projectWeight + attendanceFactor, 100);
      return {
        ...st,
        careerReadinessScore: score,
      };
    });

    SwanayaDatabase.set('students', updated);
    setStudents(updated);
    onRefreshAllData();
  };

  const handleAddTieUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim()) return;

    const newPartner: IndustryTieUp = {
      id: `tie-${Date.now()}`,
      partnerName: partnerName.trim(),
      sector: sector.trim() || 'Technology & Media',
      tieUpType,
      seatsAllocated: Math.max(1, Number(seatsAllocated) || 1),
      activeSince: new Date().toISOString().split('T')[0],
      coordinator: 'Career & Industry Cell',
      status: 'ACTIVE',
    };

    const next = [newPartner, ...tieUps];
    SwanayaDatabase.set('industryTieUps', next);
    setTieUps(next);
    setPartnerName('');
    onRefreshAllData();
  };

  const getScoreRatingColor = (score: number) => {
    if (score >= 80) return 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10';
    if (score >= 60) return 'text-blue-300 border-blue-500/25 bg-blue-500/10';
    return 'text-rose-400 border-rose-500/25 bg-rose-500/10';
  };

  return (
    <div className="space-y-6">
      {/* Overview Block */}
      <div className="glass-card p-5 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-white font-serif flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-blue-400" />
            Career Placements &amp; Industry Tie-Ups Hub
          </h3>
          <p className="text-xs text-slate-400">
            Track campus employer MoUs, recalculate student readiness scores, and preview public portfolios.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRecalculateScores}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#0b132b] hover:bg-blue-500/15 border border-blue-500/30 text-blue-200 text-xs font-bold uppercase rounded-lg cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
          Recalculate Readiness Scores
        </button>
      </div>

      {/* Campus Industry Tie-Ups & MoUs */}
      <div className="glass-card rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h4 className="text-sm font-serif font-bold text-white flex items-center gap-2">
              <Handshake className="w-4 h-4 text-violet-400" />
              Campus Industry Tie-Ups &amp; Employer MoUs ({tieUps.length})
            </h4>
            <p className="text-xs text-slate-400">
              Corporate placements, apprenticeship labs, and certification partnerships active in this tenant.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddTieUp} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Partner Organization</label>
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="e.g. Vertex Cloud Labs"
              className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Sector</label>
            <input
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Track</label>
              <select
                value={tieUpType}
                onChange={(e) => setTieUpType(e.target.value as IndustryTieUp['tieUpType'])}
                className="w-full bg-[#050918] border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-100"
              >
                <option value="PLACEMENT_MOUS">Placement MoU</option>
                <option value="INTERNSHIP_TRACK">Internship</option>
                <option value="JOINT_CERTIFICATION">Joint Cert</option>
                <option value="LAB_SPONSOR">Lab Sponsor</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Seats</label>
              <input
                type="number"
                min={1}
                value={seatsAllocated}
                onChange={(e) => setSeatsAllocated(Number(e.target.value))}
                className="w-full bg-[#050918] border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-100 font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold uppercase rounded-lg cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Tie-Up
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {tieUps.map((t) => (
            <div key={t.id} className="p-3.5 bg-[#050918]/80 border border-slate-800 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-violet-300 font-bold">{t.tieUpType}</span>
                <span className="text-emerald-400">{t.status}</span>
              </div>
              <p className="text-sm font-semibold text-white">{t.partnerName}</p>
              <p className="text-xs text-slate-400">{t.sector}</p>
              <p className="text-[11px] font-mono tabular-nums text-blue-300 pt-1">
                {t.seatsAllocated} allocated seats · Since {t.activeSince}
              </p>
            </div>
          ))}
          {tieUps.length === 0 && (
            <p className="text-xs text-slate-500 italic col-span-3">
              No industry tie-ups added for this campus yet.
            </p>
          )}
        </div>
      </div>

      {/* Student Readiness Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {students.map((student) => {
          const courseCode = courses.find((c) => c.id === student.courseId)?.code || 'CAMPUS';
          return (
            <div
              key={student.id}
              className="glass-card rounded-xl p-6 space-y-4 hover:border-blue-400/40 transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex justify-between items-start border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={student.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(student.name)}`}
                      alt={student.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 shrink-0 object-cover"
                    />
                    <div>
                      <h4 className="text-sm font-bold text-white font-serif">{student.name}</h4>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {student.studentId} · {courseCode}
                      </p>
                    </div>
                  </div>

                  <div className={`text-center px-2.5 py-1 rounded-lg border font-mono ${getScoreRatingColor(student.careerReadinessScore)}`}>
                    <span className="text-[9px] block text-slate-400 uppercase font-bold">Readiness</span>
                    <strong className="text-xs font-bold tabular-nums">{student.careerReadinessScore}%</strong>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-slate-400 uppercase font-bold font-mono">Endorsed Skills</p>
                  <div className="text-xs text-slate-300 font-mono">
                    {student.skills.length > 0 ? student.skills.join(' · ') : 'No skills endorsed yet'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400 bg-[#050918]/70 p-3 rounded-lg border border-slate-800">
                  <p>
                    Attendance: <span className="text-slate-200 font-bold tabular-nums">{student.attendancePercentage}%</span>
                  </p>
                  <p>
                    Projects: <span className="text-slate-200 font-bold tabular-nums">{student.projectsCount}</span>
                  </p>
                  <p className="col-span-2 truncate">
                    Background: <span className="text-slate-300">{student.academicBackground}</span>
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
                <span className="text-[10px] text-slate-500 font-mono">Verified readiness index</span>
                <button
                  type="button"
                  onClick={() => onSelectPortfolio(student)}
                  className="px-3 py-1.5 bg-[#0b132b] border border-blue-500/30 hover:border-blue-400 hover:text-white rounded-lg text-blue-200 text-[10px] font-bold uppercase transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span>Preview Simulated Public Portfolio</span>
                  <ArrowRight className="w-3.5 h-3.5 text-blue-400" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
