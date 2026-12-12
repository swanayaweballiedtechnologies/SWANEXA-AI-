/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import type {
  AcademicBatch,
  AcademicCourse,
  AcademicProgramme,
  AcademicSemester,
  AcademicSubject,
  ClassroomRecord,
  CourseTimetableWorkspacePayload,
  DeliveryMode,
  EducationType,
  EnvironmentScope,
  FacultyAvailabilityRecord,
  FacultyRecord,
  InstitutionalHoliday,
  PeriodSlotConfig,
  RoomAvailabilityRecord,
  TimetableTemplate,
  TrainerRecord,
  WeekdayCode,
} from '../types/courseTimetable';
import { demoAuthorizedFetch } from '../utils/authSession';

interface CurriculumManagerPanelProps {
  workspace: CourseTimetableWorkspacePayload;
  educationType: EducationType;
  environment: EnvironmentScope;
  actorRole?: string;
  canEdit: boolean;
  canEditTemplates: boolean;
  activeSubSection: 'curriculum' | 'availability' | 'templates';
  onWorkspaceUpdated: () => void;
  onStatusBanner: (type: 'success' | 'error', text: string) => void;
}

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
];

const WEEKDAY_OPTIONS: WeekdayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

export default function CurriculumManagerPanel({
  workspace,
  educationType,
  environment,
  actorRole = 'PRINCIPAL',
  canEdit,
  canEditTemplates,
  activeSubSection,
  onWorkspaceUpdated,
  onStatusBanner,
}: CurriculumManagerPanelProps) {
  const isCollege = educationType === 'COLLEGE';
  const accentBtn = isCollege
    ? 'bg-blue-600 hover:bg-blue-500 text-white'
    : 'bg-violet-600 hover:bg-violet-500 text-white';
  const accentText = isCollege
    ? 'text-blue-600 dark:text-blue-400'
    : 'text-violet-600 dark:text-violet-400';

  const scopedProgrammes = workspace.academic_programmes.filter((p) => p.education_type === educationType);
  const scopedCourses = workspace.courses.filter((c) => c.education_type === educationType);
  const scopedSemesters = workspace.semesters.filter((s) => s.education_type === educationType);
  const scopedSubjects = workspace.subjects.filter((s) => s.education_type === educationType);
  const scopedBatches = workspace.batches.filter((b) => b.education_type === educationType);
  const activeTemplate: TimetableTemplate | undefined = workspace.timetable_templates.find(
    (t) => t.education_type === educationType
  );

  // Forms: Programme / Course / Subject / Batch
  const [progForm, setProgForm] = useState({
    code: '',
    name: '',
    department_name: isCollege ? 'Department of Computing' : 'Professional AI Wing',
    hod_name: '',
    duration_semesters: isCollege ? 6 : 2,
  });

  const [courseForm, setCourseForm] = useState({
    programme_id: scopedProgrammes[0]?.id || '',
    code: '',
    name: '',
    level: (isCollege ? 'UG' : 'CERTIFICATION') as AcademicCourse['level'],
    mode: (isCollege ? 'OFFLINE' : 'HYBRID') as DeliveryMode,
    fee: isCollege ? 65000 : 45000,
    credit_total: isCollege ? 24 : 12,
  });

  const [subjectForm, setSubjectForm] = useState({
    course_id: scopedCourses[0]?.id || '',
    semester_id: scopedSemesters[0]?.id || '',
    code: '',
    name: '',
    paper_type: (isCollege ? 'THEORY' : 'MODULE') as AcademicSubject['paper_type'],
    credits: 4,
    weekly_hours: 4,
    assigned_teacher_id: isCollege ? workspace.faculty[0]?.id || '' : workspace.trainers[0]?.id || '',
  });

  const [batchForm, setBatchForm] = useState({
    course_id: scopedCourses[0]?.id || '',
    semester_id: scopedSemesters[0]?.id || '',
    code: '',
    name: '',
    intake_capacity: 45,
    mode: (isCollege ? 'OFFLINE' : 'HYBRID') as DeliveryMode,
    lead_teacher_id: isCollege ? workspace.faculty[0]?.id || '' : workspace.trainers[0]?.id || '',
  });

  // Availability & Room forms
  const [roomForm, setRoomForm] = useState({
    code: '',
    name: '',
    room_type: (isCollege ? 'LECTURE_HALL' : 'STUDIO_LAB') as ClassroomRecord['room_type'],
    capacity: 50,
    building: 'Academic Block B',
    floor: '2nd Floor',
    is_virtual: false,
  });

  const [facultyAvailForm, setFacultyAvailForm] = useState({
    teacher_id: isCollege ? workspace.faculty[0]?.id || '' : workspace.trainers[0]?.id || '',
    teacher_role: (isCollege ? 'FACULTY' : 'TRAINER') as 'FACULTY' | 'TRAINER',
    weekday: 'FRI' as WeekdayCode,
    available_from: '09:00',
    available_to: '11:00',
    is_unavailable_block: true,
    reason: 'Departmental Committee Meeting',
  });

  const [roomBlockForm, setRoomBlockForm] = useState({
    room_id: workspace.classrooms[0]?.id || '',
    weekday: 'THU' as WeekdayCode,
    open_from: '14:00',
    open_to: '16:00',
    is_blocked: true,
    maintenance_note: 'Hardware Calibration Window',
  });

  // Template config local draft
  const [tplTimezone, setTplTimezone] = useState(activeTemplate?.timezone || 'Asia/Kolkata');
  const [tplWeekdays, setTplWeekdays] = useState<WeekdayCode[]>(
    activeTemplate?.active_weekdays || (isCollege ? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] : WEEKDAY_OPTIONS)
  );
  const [tplRequiresPrincipal, setTplRequiresPrincipal] = useState<boolean>(
    activeTemplate?.requires_principal_approval ?? isCollege
  );
  const [tplAllowWeekend, setTplAllowWeekend] = useState<boolean>(
    activeTemplate?.allow_weekend_sessions ?? !isCollege
  );
  const [newHoliday, setNewHoliday] = useState<InstitutionalHoliday>({
    date: '2026-12-26',
    title: 'Convocation & Campus Holiday',
    category: 'HOLIDAY',
  });
  const [newBreakSlot, setNewBreakSlot] = useState<PeriodSlotConfig>({
    period_no: 0,
    label: 'Afternoon Tea Break',
    start_time: '15:45',
    end_time: '16:00',
    is_break: true,
  });

  const [submitting, setSubmitting] = useState(false);

  const demoCtx = {
    isDemo: environment === 'DEMO',
    role: actorRole,
    tenantId: workspace.institution_id,
  };

  useEffect(() => {
    setTplTimezone(activeTemplate?.timezone || 'Asia/Kolkata');
    setTplWeekdays(
      activeTemplate?.active_weekdays ||
        (isCollege ? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] : WEEKDAY_OPTIONS)
    );
    setTplRequiresPrincipal(activeTemplate?.requires_principal_approval ?? isCollege);
    setTplAllowWeekend(activeTemplate?.allow_weekend_sessions ?? !isCollege);
  }, [activeTemplate?.id, educationType, isCollege]);

  const postEntity = async (table: string, record: Record<string, any>, successLabel: string) => {
    setSubmitting(true);
    try {
      const res = await demoAuthorizedFetch(
        `/api/course-timetable/entities/${table}`,
        {
          method: 'POST',
          body: JSON.stringify({
            institutionId: workspace.institution_id,
            environment,
            record,
          }),
        },
        demoCtx
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        onStatusBanner('error', data.error || `Unable to create record in ${table}.`);
        return false;
      }
      onStatusBanner('success', successLabel);
      onWorkspaceUpdated();
      return true;
    } catch {
      onStatusBanner('error', 'Network error while saving academic record.');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const deleteEntity = async (table: string, id: string, successLabel: string) => {
    setSubmitting(true);
    try {
      const qs = new URLSearchParams({
        institutionId: workspace.institution_id,
        environment,
      });
      const res = await demoAuthorizedFetch(
        `/api/course-timetable/entities/${table}/${id}?${qs.toString()}`,
        { method: 'DELETE' },
        demoCtx
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        onStatusBanner('error', data.error || `Unable to remove record from ${table}.`);
        return false;
      }
      onStatusBanner('success', successLabel);
      onWorkspaceUpdated();
      return true;
    } catch {
      onStatusBanner('error', 'Network error while deleting academic record.');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const patchTemplate = async (updates: Partial<TimetableTemplate>, successMsg: string) => {
    if (!activeTemplate) return;
    setSubmitting(true);
    try {
      const res = await demoAuthorizedFetch(
        `/api/course-timetable/templates/${activeTemplate.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            institutionId: workspace.institution_id,
            environment,
            updates,
          }),
        },
        demoCtx
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        onStatusBanner('error', data.error || 'Unable to update template settings.');
        return;
      }
      onStatusBanner('success', successMsg);
      onWorkspaceUpdated();
    } catch {
      onStatusBanner('error', 'Failed to update institutional bell schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  const teacherNameById = (id: string) =>
    workspace.faculty.find((f) => f.id === id)?.name ||
    workspace.trainers.find((t) => t.id === id)?.name ||
    'Unassigned';

  if (activeSubSection === 'curriculum') {
    return (
      <div className="space-y-6">
        {/* Programmes + Courses Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Programmes */}
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Building2 className={`w-4 h-4 ${accentText}`} />
                  {isCollege ? 'College Programmes & Departments' : 'Academy Tracks & Wings'} ({scopedProgrammes.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isCollege ? 'Degree programmes under department HOD governance.' : 'Career & skill certification tracks.'}
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {scopedProgrammes.map((p: AcademicProgramme) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      <span className={`font-mono mr-2 ${accentText}`}>{p.code}</span>
                      {p.name}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {p.department_name} · Lead: {p.hod_name || 'Assigned HOD'}
                    </p>
                  </div>
                  <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {p.duration_semesters} {isCollege ? 'Sem' : 'Terms'}
                  </span>
                </div>
              ))}
            </div>

            {canEdit && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!progForm.code.trim() || !progForm.name.trim()) return;
                  const ok = await postEntity(
                    'academic_programmes',
                    {
                      education_type: educationType,
                      code: progForm.code.trim().toUpperCase(),
                      name: progForm.name.trim(),
                      department_name: progForm.department_name.trim(),
                      hod_name: progForm.hod_name.trim() || 'Department HOD',
                      duration_semesters: Number(progForm.duration_semesters) || 6,
                      timezone: activeTemplate?.timezone || 'Asia/Kolkata',
                      status: 'ACTIVE',
                    },
                    `Added ${educationType} programme "${progForm.name.trim()}".`
                  );
                  if (ok) setProgForm({ ...progForm, code: '', name: '' });
                }}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. MCA-26)"
                  value={progForm.code}
                  onChange={(e) => setProgForm({ ...progForm, code: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder={isCollege ? 'Programme Name' : 'Academy Track Title'}
                  value={progForm.name}
                  onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Department Name"
                  value={progForm.department_name}
                  onChange={(e) => setProgForm({ ...progForm, department_name: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-3 py-2 rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer ${accentBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Programme
                </button>
              </form>
            )}
          </div>

          {/* Courses Directory */}
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className={`w-4 h-4 ${accentText}`} />
                  {isCollege ? 'College Courses & Semesters' : 'Academy Courses & Certifications'} ({scopedCourses.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Isolated {educationType.toLowerCase()} catalog linked with batches and timetables.
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {scopedCourses.map((c: AcademicCourse) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      <span className={`font-mono mr-2 ${accentText}`}>{c.code}</span>
                      {c.name}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {c.level} · {c.mode} · {c.credit_total} Credits
                    </p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                    INR {Number(c.fee).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            {canEdit && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!courseForm.code.trim() || !courseForm.name.trim()) return;
                  const progId = courseForm.programme_id || scopedProgrammes[0]?.id || '';
                  const ok = await postEntity(
                    'courses',
                    {
                      education_type: educationType,
                      programme_id: progId,
                      code: courseForm.code.trim().toUpperCase(),
                      name: courseForm.name.trim(),
                      level: courseForm.level,
                      mode: courseForm.mode,
                      fee: Number(courseForm.fee) || 0,
                      credit_total: Number(courseForm.credit_total) || 20,
                      status: 'ACTIVE',
                    },
                    `Added course "${courseForm.name.trim()}".`
                  );
                  if (ok) setCourseForm({ ...courseForm, code: '', name: '' });
                }}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="Code"
                  value={courseForm.code}
                  onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Course Title"
                  value={courseForm.name}
                  onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-3 py-2 rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer ${accentBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Course
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Subjects/Modules + Batches Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Subjects / Academy Modules */}
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className={`w-4 h-4 ${accentText}`} />
                  {isCollege ? 'Subjects, Papers & Faculty Assignment' : 'Modules & Trainer Allocation'} ({scopedSubjects.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isCollege
                    ? 'Theory papers and Practical lab courses mapped to faculty.'
                    : 'Module-wise syllabus units mapped to Academy trainers.'}
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {scopedSubjects.map((s: AcademicSubject) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      <span className={`font-mono mr-2 ${accentText}`}>{s.code}</span>
                      {s.name}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {s.paper_type} · Assigned: {teacherNameById(s.assigned_teacher_id)}
                    </p>
                  </div>
                  <span className="font-mono text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                    {s.weekly_hours}h/wk · {s.credits} cr
                  </span>
                </div>
              ))}
            </div>

            {canEdit && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!subjectForm.code.trim() || !subjectForm.name.trim()) return;
                  const courseId = subjectForm.course_id || scopedCourses[0]?.id || '';
                  const semId = subjectForm.semester_id || scopedSemesters[0]?.id || '';
                  const teacherId =
                    subjectForm.assigned_teacher_id ||
                    (isCollege ? workspace.faculty[0]?.id : workspace.trainers[0]?.id) ||
                    '';
                  const ok = await postEntity(
                    'subjects',
                    {
                      education_type: educationType,
                      course_id: courseId,
                      semester_id: semId,
                      code: subjectForm.code.trim().toUpperCase(),
                      name: subjectForm.name.trim(),
                      paper_type: subjectForm.paper_type,
                      credits: Number(subjectForm.credits) || 4,
                      weekly_hours: Number(subjectForm.weekly_hours) || 4,
                      assigned_teacher_id: teacherId,
                    },
                    `Added ${isCollege ? 'subject' : 'module'} "${subjectForm.name.trim()}".`
                  );
                  if (ok) setSubjectForm({ ...subjectForm, code: '', name: '' });
                }}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. CS409)"
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder={isCollege ? 'Subject / Paper Title' : 'Module Title'}
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <select
                  value={subjectForm.paper_type}
                  onChange={(e) =>
                    setSubjectForm({ ...subjectForm, paper_type: e.target.value as AcademicSubject['paper_type'] })
                  }
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  <option value="THEORY">THEORY</option>
                  <option value="PRACTICAL">PRACTICAL</option>
                  <option value="MODULE">MODULE</option>
                  <option value="PROJECT">PROJECT</option>
                </select>
                <select
                  value={subjectForm.assigned_teacher_id}
                  onChange={(e) => setSubjectForm({ ...subjectForm, assigned_teacher_id: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {(isCollege ? workspace.faculty : workspace.trainers).map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-3 py-2 rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer ${accentBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign {isCollege ? 'Paper' : 'Module'}
                </button>
              </form>
            )}
          </div>

          {/* Batches */}
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className={`w-4 h-4 ${accentText}`} />
                  {isCollege ? 'Student Batches & Sections' : 'Academy Cohort Batches'} ({scopedBatches.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tracked by the overlap guard to block simultaneous classes for the same batch.
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {scopedBatches.map((b: AcademicBatch) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      <span className={`font-mono mr-2 ${accentText}`}>{b.code}</span>
                      {b.name}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Mode: {b.mode} · Mentor: {teacherNameById(b.lead_teacher_id)}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                    {b.enrolled_count}/{b.intake_capacity} seats
                  </span>
                </div>
              ))}
            </div>

            {canEdit && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!batchForm.code.trim() || !batchForm.name.trim()) return;
                  const courseId = batchForm.course_id || scopedCourses[0]?.id || '';
                  const semId = batchForm.semester_id || scopedSemesters[0]?.id || '';
                  const leadId =
                    batchForm.lead_teacher_id ||
                    (isCollege ? workspace.faculty[0]?.id : workspace.trainers[0]?.id) ||
                    '';
                  const ok = await postEntity(
                    'batches',
                    {
                      education_type: educationType,
                      course_id: courseId,
                      semester_id: semId,
                      code: batchForm.code.trim().toUpperCase(),
                      name: batchForm.name.trim(),
                      intake_capacity: Number(batchForm.intake_capacity) || 40,
                      enrolled_count: 12,
                      lead_teacher_id: leadId,
                      mode: batchForm.mode,
                      status: 'ACTIVE',
                    },
                    `Created cohort batch "${batchForm.name.trim()}".`
                  );
                  if (ok) setBatchForm({ ...batchForm, code: '', name: '' });
                }}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="Batch Code"
                  value={batchForm.code}
                  onChange={(e) => setBatchForm({ ...batchForm, code: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Batch Name"
                  value={batchForm.name}
                  onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-3 py-2 rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer ${accentBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Batch
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeSubSection === 'availability') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Classrooms & Labs */}
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className={`w-4 h-4 ${accentText}`} />
            Classrooms, Laboratories &amp; Virtual Halls ({workspace.classrooms.length})
          </h3>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {workspace.classrooms.map((rm: ClassroomRecord) => (
              <div
                key={rm.id}
                className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className={`font-mono ${accentText}`}>{rm.code}</span>
                    <span>{rm.name}</span>
                    {rm.is_virtual && <Video className="w-3.5 h-3.5 text-violet-400" />}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {rm.room_type} · {rm.building} · {rm.equipment_summary}
                  </p>
                </div>
                <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                  Cap {rm.capacity}
                </span>
              </div>
            ))}
          </div>

          {canEdit && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!roomForm.code.trim() || !roomForm.name.trim()) return;
                const ok = await postEntity(
                  'classrooms',
                  {
                    ...roomForm,
                    code: roomForm.code.trim().toUpperCase(),
                    name: roomForm.name.trim(),
                    equipment_summary: roomForm.is_virtual ? 'Cloud Stream' : 'Projector & Fiber LAN',
                  },
                  `Registered classroom "${roomForm.name.trim()}".`
                );
                if (ok) setRoomForm({ ...roomForm, code: '', name: '' });
              }}
              className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
            >
              <input
                type="text"
                required
                placeholder="Room Code"
                value={roomForm.code}
                onChange={(e) => setRoomForm({ ...roomForm, code: e.target.value })}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                required
                placeholder="Room / Lab Name"
                value={roomForm.name}
                onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
              />
              <select
                value={roomForm.room_type}
                onChange={(e) =>
                  setRoomForm({
                    ...roomForm,
                    room_type: e.target.value as ClassroomRecord['room_type'],
                    is_virtual: e.target.value === 'ONLINE_VIRTUAL',
                  })
                }
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
              >
                <option value="LECTURE_HALL">LECTURE_HALL</option>
                <option value="COMPUTER_LAB">COMPUTER_LAB</option>
                <option value="STUDIO_LAB">STUDIO_LAB</option>
                <option value="EXAM_HALL">EXAM_HALL</option>
                <option value="ONLINE_VIRTUAL">ONLINE_VIRTUAL</option>
              </select>
              <input
                type="number"
                min={10}
                value={roomForm.capacity}
                onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
              />
              <button type="submit" disabled={submitting} className={`px-3 py-2 rounded-lg font-semibold cursor-pointer ${accentBtn}`}>
                Add Room
              </button>
            </form>
          )}

          {/* Room Maintenance Blocks */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Active Room Unavailability / Maintenance Blocks ({workspace.room_availability.length})
            </p>
            {workspace.room_availability.map((ra: RoomAvailabilityRecord) => {
              const rm = workspace.classrooms.find((r) => r.id === ra.room_id);
              return (
                <div
                  key={ra.id}
                  className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-amber-800 dark:text-amber-300"
                >
                  <span>
                    {rm?.code || ra.room_id} · {ra.weekday} {ra.open_from}–{ra.open_to}
                  </span>
                  <div className="flex items-center gap-2">
                    <span>{ra.maintenance_note}</span>
                    {canEdit && (
                      <button
                        type="button"
                        title="Remove Room Block"
                        onClick={() => deleteEntity('room_availability', ra.id, 'Removed room maintenance block.')}
                        className="text-rose-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {canEdit && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await postEntity(
                    'room_availability',
                    roomBlockForm,
                    'Added room unavailability block to server validation.'
                  );
                }}
                className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2"
              >
                <select
                  value={roomBlockForm.room_id}
                  onChange={(e) => setRoomBlockForm({ ...roomBlockForm, room_id: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 sm:col-span-2"
                >
                  {workspace.classrooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} ({r.name})
                    </option>
                  ))}
                </select>
                <select
                  value={roomBlockForm.weekday}
                  onChange={(e) => setRoomBlockForm({ ...roomBlockForm, weekday: e.target.value as WeekdayCode })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100"
                >
                  {WEEKDAY_OPTIONS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={roomBlockForm.open_from}
                  onChange={(e) => setRoomBlockForm({ ...roomBlockForm, open_from: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 font-mono"
                />
                <button type="submit" className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${accentBtn}`}>
                  Block Room
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Faculty & Trainer Load & Availability */}
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className={`w-4 h-4 ${accentText}`} />
            Faculty &amp; Trainer Workload &amp; Availability
          </h3>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {[...workspace.faculty, ...workspace.trainers].map((person: FacultyRecord | TrainerRecord) => {
              const assignedSlots = workspace.timetable_entries.filter(
                (e) =>
                  e.schedule_status !== 'ARCHIVED' &&
                  (e.substitute_teacher_id || e.assigned_teacher_id) === person.id
              ).length;
              return (
                <div
                  key={person.id}
                  className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{person.name}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {'department' in person ? person.department : person.track_specialty}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                    {assignedSlots} slots / max {person.max_weekly_hours}h
                  </span>
                </div>
              );
            })}
          </div>

          {/* Faculty Unavailable Windows */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Faculty &amp; Trainer Availability Rules ({workspace.faculty_availability.length})
            </p>
            {workspace.faculty_availability.map((fa: FacultyAvailabilityRecord) => (
              <div
                key={fa.id}
                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                  fa.is_unavailable_block
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-800 dark:text-rose-300'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                <span>
                  {teacherNameById(fa.teacher_id)} · {fa.weekday} {fa.available_from}–{fa.available_to} (
                  {fa.is_unavailable_block ? 'Unavailable Block' : 'Preferred Window'})
                </span>
                <div className="flex items-center gap-2">
                  <span>{fa.reason}</span>
                  {canEdit && (
                    <button
                      type="button"
                      title="Remove Availability Rule"
                      onClick={() => deleteEntity('faculty_availability', fa.id, 'Removed teacher availability rule.')}
                      className="text-rose-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {canEdit && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const selectedId =
                    facultyAvailForm.teacher_id || workspace.faculty[0]?.id || workspace.trainers[0]?.id || '';
                  await postEntity(
                    'faculty_availability',
                    {
                      ...facultyAvailForm,
                      teacher_id: selectedId,
                    },
                    'Saved teacher availability constraint on server.'
                  );
                }}
                className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2"
              >
                <select
                  value={facultyAvailForm.teacher_id}
                  onChange={(e) => setFacultyAvailForm({ ...facultyAvailForm, teacher_id: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 sm:col-span-2"
                >
                  {[...workspace.faculty, ...workspace.trainers].map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  value={facultyAvailForm.weekday}
                  onChange={(e) =>
                    setFacultyAvailForm({ ...facultyAvailForm, weekday: e.target.value as WeekdayCode })
                  }
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100"
                >
                  {WEEKDAY_OPTIONS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={facultyAvailForm.available_from}
                  onChange={(e) => setFacultyAvailForm({ ...facultyAvailForm, available_from: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 font-mono"
                />
                <button type="submit" className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${accentBtn}`}>
                  Save Block
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // activeSubSection === 'templates'
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-5">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className={`w-4 h-4 ${accentText}`} />
            {isCollege ? 'College ERP Bell Schedule & Break Rules' : 'Academy LMS Cohort Slots & Delivery Rules'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure institutional timezone, active weekdays, breaks, and approval governance.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Institutional Timezone
            </label>
            <select
              disabled={!canEditTemplates}
              value={tplTimezone}
              onChange={(e) => setTplTimezone(e.target.value)}
              className="w-full bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Active Scheduling Weekdays
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_OPTIONS.map((day) => {
                const active = tplWeekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={!canEditTemplates}
                    onClick={() =>
                      setTplWeekdays(
                        active ? tplWeekdays.filter((d) => d !== day) : [...tplWeekdays, day]
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-semibold border cursor-pointer transition-colors ${
                      active
                        ? accentBtn + ' border-transparent'
                        : 'bg-slate-100 dark:bg-[#050918] text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              disabled={!canEditTemplates}
              checked={tplRequiresPrincipal}
              onChange={(e) => setTplRequiresPrincipal(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
            Require Principal Approval Before Publishing ({educationType})
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              disabled={!canEditTemplates}
              checked={tplAllowWeekend}
              onChange={(e) => setTplAllowWeekend(e.target.checked)}
              className="w-4 h-4 accent-violet-600"
            />
            Allow Sunday Workshops / Special Sessions
          </label>
        </div>

        {canEditTemplates && (
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              patchTemplate(
                {
                  timezone: tplTimezone,
                  active_weekdays: tplWeekdays,
                  requires_principal_approval: tplRequiresPrincipal,
                  allow_weekend_sessions: tplAllowWeekend,
                },
                `Updated ${educationType} bell schedule rules (${tplTimezone}).`
              )
            }
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${accentBtn}`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Save Institutional Rules
          </button>
        )}

        {/* Period & Break Table */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">
            Configured Periods &amp; Break Windows
          </p>
          <div className="space-y-1.5">
            {(activeTemplate?.periods_config || []).map((slot, idx) => (
              <div
                key={`${slot.label}-${idx}`}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                  slot.is_break
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                    : 'bg-slate-100/80 dark:bg-[#050918]/75 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="font-semibold">
                  {slot.label} {slot.is_break ? '· Protected Recess (Scheduling Blocked)' : ''}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums">
                    {slot.start_time} – {slot.end_time}
                  </span>
                  {canEditTemplates && activeTemplate && (activeTemplate.periods_config.length > 1) && (
                    <button
                      type="button"
                      title="Remove Slot"
                      onClick={() =>
                        patchTemplate(
                          { periods_config: activeTemplate.periods_config.filter((_, i) => i !== idx) },
                          `Removed "${slot.label}" from bell schedule.`
                        )
                      }
                      className="text-rose-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {canEditTemplates && activeTemplate && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newBreakSlot.label.trim()) return;
                patchTemplate(
                  { periods_config: [...activeTemplate.periods_config, newBreakSlot] },
                  `Added ${newBreakSlot.is_break ? 'break window' : 'period slot'} "${newBreakSlot.label}".`
                );
              }}
              className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2"
            >
              <input
                type="text"
                placeholder="Break / Period Name"
                value={newBreakSlot.label}
                onChange={(e) => setNewBreakSlot({ ...newBreakSlot, label: e.target.value })}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 sm:col-span-2"
              />
              <input
                type="time"
                value={newBreakSlot.start_time}
                onChange={(e) => setNewBreakSlot({ ...newBreakSlot, start_time: e.target.value })}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 font-mono"
              />
              <input
                type="time"
                value={newBreakSlot.end_time}
                onChange={(e) => setNewBreakSlot({ ...newBreakSlot, end_time: e.target.value })}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 font-mono"
              />
              <button type="submit" className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${accentBtn}`}>
                Add Break
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Institutional Calendar Holidays */}
      <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className={`w-4 h-4 ${accentText}`} />
            Institutional Calendar &amp; Exam Windows
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Holidays block one-time class creation on declared dates.
          </p>
        </div>

        <div className="space-y-2 text-xs">
          {(activeTemplate?.holidays || []).map((h, i) => (
            <div
              key={`${h.date}-${i}`}
              className="p-3 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
            >
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{h.title}</p>
                <p className="font-mono text-slate-500 dark:text-slate-400">{h.date}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`font-mono font-semibold ${accentText}`}>{h.category}</span>
                {canEditTemplates && activeTemplate && (
                  <button
                    type="button"
                    title="Remove Calendar Event"
                    onClick={() =>
                      patchTemplate(
                        { holidays: activeTemplate.holidays.filter((_, idx) => idx !== i) },
                        `Removed calendar event "${h.title}".`
                      )
                    }
                    className="text-rose-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {canEditTemplates && activeTemplate && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newHoliday.title.trim()) return;
              patchTemplate(
                { holidays: [...activeTemplate.holidays, newHoliday] },
                `Added calendar event "${newHoliday.title}" on ${newHoliday.date}.`
              );
            }}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
          >
            <input
              type="date"
              value={newHoliday.date}
              onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
              className="w-full bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
            />
            <input
              type="text"
              required
              placeholder="Holiday or Exam Week Title"
              value={newHoliday.title}
              onChange={(e) => setNewHoliday({ ...newHoliday, title: e.target.value })}
              className="w-full bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
            />
            <select
              value={newHoliday.category}
              onChange={(e) =>
                setNewHoliday({ ...newHoliday, category: e.target.value as InstitutionalHoliday['category'] })
              }
              className="w-full bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
            >
              <option value="HOLIDAY">HOLIDAY (Blocks Classes)</option>
              <option value="EXAM_WEEK">EXAM_WEEK</option>
              <option value="EVENT">INSTITUTIONAL EVENT</option>
            </select>
            <button type="submit" className={`w-full py-2 rounded-xl font-semibold cursor-pointer ${accentBtn}`}>
              Add Calendar Event
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
