/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Tenant } from '../types/saas';
import type {
  AcademySettings,
  FrontPageConfig,
  User,
  Course,
  Semester,
  Subject,
  Lesson,
  Batch,
  Instructor,
  Student,
  ClassSchedule,
  Invoice,
  Lead,
  Notification,
  AuditLog,
  ExamAnnouncement,
  ExamSession,
  IndustryTieUp,
  Assignment,
  Project,
} from './mockDb';
import { INITIAL_FRONT_PAGE_CONFIG } from './mockDb';

export const SYNTHETIC_DEMO_TENANT: Tenant = {
  id: 'ten-demo-sandbox',
  slug: 'swanexa-demo-university',
  institutionName: 'SWANNEXA Demo University (Synthetic Sandbox)',
  institutionCode: 'DEMO-2026',
  institutionType: 'UNIVERSITY',
  educationType: 'COLLEGE',
  packageType: 'COMPLETE',
  status: 'TRIAL_ACTIVE',
  officialEmail: 'demo@swanexa.edu',
  contactPerson: 'Dr. Kavitha Nair (Demo Principal)',
  phone: '+91 94460 99000',
  websiteDomain: 'demo.swanexa.ai',
  tagline: 'Isolated Synthetic Product Demonstration Environment',
  city: 'Bengaluru, Karnataka',
  adminUsername: 'demo.admin',
  accessCode: 'DEMO-2026',
  subscriptionPlan: 'CAMPUS_COMPLETE',
  maxStudentsLimit: 500,
  restrictedPermissions: false,
  sampleDataSeeded: true,
  createdAt: '2026-01-15T00:00:00.000Z',
  updatedAt: new Date().toISOString(),
};

export const EARLY_ACCESS_COLLEGE_TENANT: Tenant = {
  id: 'ten-early-college',
  slug: 'swannexa-early-college',
  institutionName: 'SWANNEXA Early Access College (Sandbox)',
  institutionCode: 'EA-COL-2026',
  institutionType: 'COLLEGE',
  educationType: 'COLLEGE',
  packageType: 'COMPLETE',
  status: 'EARLY_ACCESS_SANDBOX',
  officialEmail: 'early-college@swanexa.edu',
  contactPerson: 'Dr. Kavitha Nair (Principal Desk)',
  phone: '+91 8289900297',
  websiteDomain: 'early-college.swanexa.ai',
  tagline: 'Early Access College ERP · Isolated Preview Workspace',
  city: 'Kochi, Kerala',
  adminUsername: 'ea.college.admin',
  accessCode: 'EA-COLLEGE-2026',
  subscriptionPlan: 'CAMPUS_COMPLETE',
  maxStudentsLimit: 1200,
  restrictedPermissions: false,
  sampleDataSeeded: true,
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: new Date().toISOString(),
};

export const EARLY_ACCESS_ACADEMY_TENANT: Tenant = {
  id: 'ten-early-academy',
  slug: 'swannexa-early-academy',
  institutionName: 'SWANNEXA Early Access Academy (Sandbox)',
  institutionCode: 'EA-ACA-2026',
  institutionType: 'MEDIA_ACADEMY',
  educationType: 'ACADEMY',
  packageType: 'COMPLETE',
  status: 'EARLY_ACCESS_SANDBOX',
  officialEmail: 'early-academy@swanexa.edu',
  contactPerson: 'Rohan Varma (Academy Director)',
  phone: '+91 8289900297',
  websiteDomain: 'early-academy.swanexa.ai',
  tagline: 'Early Access Academy ERP & LMS · Isolated Preview Workspace',
  city: 'Thiruvananthapuram, Kerala',
  adminUsername: 'ea.academy.admin',
  accessCode: 'EA-ACADEMY-2026',
  subscriptionPlan: 'CAMPUS_COMPLETE',
  maxStudentsLimit: 600,
  restrictedPermissions: false,
  sampleDataSeeded: true,
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: new Date().toISOString(),
};

function buildAcronym(name: string): string {
  const words = name
    .replace(/[^a-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CAMPUS';
  return words
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function getCourseCatalogForInstitution(tenant: Tenant): Course[] {
  const codePrefix = tenant.institutionCode.split('-')[0] || buildAcronym(tenant.institutionName);
  switch (tenant.institutionType) {
    case 'MEDIA_ACADEMY':
    case 'TRAINING_INSTITUTE':
      return [
        {
          id: `${tenant.id}-c1`,
          code: `${codePrefix}-AISTUDIO`,
          name: 'Advanced Diploma in AI Software & Vibe Engineering',
          description: `Cohort-driven studio diploma covering React, TypeScript, AI workflows, and live capstone deployment at ${tenant.institutionName}.`,
          duration: '6 Months',
          level: 'DIPLOMA',
          eligibility: 'Open to Aspiring Engineers & Creators',
          fee: 58000,
          mode: 'HYBRID',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `Studio Director · ${tenant.institutionName}`,
          learningObjectives: ['Full-Stack SaaS Shipping', 'LLM Copilot Workflows', 'Production Deployment'],
          careerOutcomes: ['Full-Stack Developer', 'AI Product Builder'],
        },
        {
          id: `${tenant.id}-c2`,
          code: `${codePrefix}-MEDIA`,
          name: 'Digital Cinema, Design Systems & Post-Production',
          description: `Practical studio certification blending visual storytelling, UI design engineering, and commercial editing pipelines.`,
          duration: '4 Months',
          level: 'INTERMEDIATE',
          eligibility: 'Creative Portfolio or Basic Computer Literacy',
          fee: 44000,
          mode: 'PHYSICAL',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `Lead Studio Trainer · ${tenant.institutionName}`,
          learningObjectives: ['Design Systems', 'Cinema Post-Production', 'Client Brand Delivery'],
          careerOutcomes: ['UI/UX Product Designer', 'Media Studio Lead'],
        },
      ];
    case 'SCHOOL':
      return [
        {
          id: `${tenant.id}-c1`,
          code: `${codePrefix}-STEM12`,
          name: 'Higher Secondary Computer Science & AI Track',
          description: `Integrated senior secondary STEM curriculum with coding labs and digital assessment tracking for ${tenant.institutionName}.`,
          duration: '12 Months',
          level: 'INTERMEDIATE',
          eligibility: 'Grade 10 Pass',
          fee: 48000,
          mode: 'HYBRID',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `Principal Desk · ${tenant.institutionName}`,
          learningObjectives: ['Applied Python & Logic', 'Mathematics Foundations', 'Digital Portfolio'],
          careerOutcomes: ['Engineering Readiness', 'Olympiad & Entrance Prep'],
        },
        {
          id: `${tenant.id}-c2`,
          code: `${codePrefix}-COM11`,
          name: 'Commerce, FinTech & Digital Business Studies',
          description: `Modern accounting, data literacy, and business communication program hosted on SWANEXA LMS.`,
          duration: '12 Months',
          level: 'BEGINNER',
          eligibility: 'Grade 10 Pass',
          fee: 42000,
          mode: 'PHYSICAL',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `Academic HOD · ${tenant.institutionName}`,
          learningObjectives: ['Financial Accounting', 'Spreadsheet Modeling', 'Business Writing'],
          careerOutcomes: ['B.Com & CA Foundation Readiness'],
        },
      ];
    case 'POLYTECHNIC':
      return [
        {
          id: `${tenant.id}-c1`,
          code: `${codePrefix}-CSE`,
          name: 'Diploma in Computer Engineering & Cloud Systems',
          description: `Hands-on polytechnic engineering diploma covering networking, Linux systems, and full-stack software labs.`,
          duration: '36 Months',
          level: 'DIPLOMA',
          eligibility: 'SSLC / Grade 10',
          fee: 65000,
          mode: 'HYBRID',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `HOD Computer Engineering`,
          learningObjectives: ['System Administration', 'Web Engineering', 'Database Management'],
          careerOutcomes: ['Junior Systems Engineer', 'Cloud Technician'],
        },
      ];
    default:
      return [
        {
          id: `${tenant.id}-c1`,
          code: `${codePrefix}-BCA`,
          name: 'B.Sc / BCA in Applied AI & Cloud Engineering',
          description: `Flagship undergraduate degree program at ${tenant.institutionName} powered by SWANEXA AI Campus LMS and automated lab evaluations.`,
          duration: '36 Months',
          level: 'ADVANCED',
          eligibility: '10+2 with Mathematics / CS',
          fee: 95000,
          mode: 'HYBRID',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `Dr. Academic Dean · ${tenant.institutionName}`,
          learningObjectives: ['Full-Stack Architecture', 'Applied Machine Learning', 'Database Systems'],
          careerOutcomes: ['Software Engineer', 'AI Solutions Associate', 'Data Analyst'],
        },
        {
          id: `${tenant.id}-c2`,
          code: `${codePrefix}-MBA`,
          name: 'Digital Business Analytics & Media Management',
          description: `Postgraduate & honors management track integrating institutional ERP case studies and strategic leadership.`,
          duration: '24 Months',
          level: 'DIPLOMA',
          eligibility: 'Any Bachelor Degree',
          fee: 110000,
          mode: 'HYBRID',
          status: 'ACTIVE',
          thumbnailUrl: '',
          coordinator: `Dept. of Management Studies`,
          learningObjectives: ['Business Intelligence', 'Digital Marketing Strategy', 'Financial Governance'],
          careerOutcomes: ['Product Analyst', 'Operations Lead'],
        },
      ];
  }
}

export function buildIsolatedTenantSeed(tenant: Tenant): Record<string, any> {
  const acronym = buildAcronym(tenant.institutionName);
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const isSyntheticDemo =
    tenant.id === 'ten-demo-sandbox' ||
    tenant.id === 'ten-early-college' ||
    tenant.id === 'ten-early-academy';
  const courses = getCourseCatalogForInstitution(tenant);
  const primaryCourse = courses[0];
  const secondaryCourse = courses[1] || courses[0];

  const adminUser: User = {
    id: isSyntheticDemo ? 'demo-admin' : `${tenant.id}-usr-admin`,
    username: isSyntheticDemo ? 'demo.admin' : (tenant.adminUsername || `${tenant.slug}_admin`),
    email: isSyntheticDemo ? 'admin@demo.swanexa.edu' : tenant.officialEmail,
    name: isSyntheticDemo ? 'Naveen Menon (Demo Institution Admin)' : `${tenant.contactPerson} (Institution Admin)`,
    role: 'ADMIN',
    department: 'Campus Administration',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(tenant.contactPerson)}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const principalUser: User = {
    id: isSyntheticDemo ? 'demo-principal' : `${tenant.id}-usr-principal`,
    username: isSyntheticDemo ? 'demo.principal' : `${tenant.slug.split('-')[0]}_principal`,
    email: isSyntheticDemo ? 'principal@demo.swanexa.edu' : `principal@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Dr. Kavitha Nair (Demo Principal)' : `Principal · ${tenant.institutionName}`,
    role: 'PRINCIPAL',
    department: 'Institutional Governance',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Principal')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const hodUser: User = {
    id: isSyntheticDemo ? 'demo-hod' : `${tenant.id}-usr-hod`,
    username: isSyntheticDemo ? 'demo.hod' : `${tenant.slug.split('-')[0]}_hod`,
    email: isSyntheticDemo ? 'hod.cs@demo.swanexa.edu' : `hod@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Prof. Arvind Krishnan (Demo HOD)' : `Head of Department · ${tenant.institutionName}`,
    role: 'HOD',
    department: 'Computer Science & Media Engineering',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'HOD')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const facultyUser: User = {
    id: isSyntheticDemo ? 'demo-faculty' : `${tenant.id}-usr-faculty`,
    username: isSyntheticDemo ? 'demo.faculty' : `${tenant.slug.split('-')[0]}_faculty`,
    email: isSyntheticDemo ? 'faculty@demo.swanexa.edu' : `faculty@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Prof. Ananya Deshmukh (Demo Faculty)' : `Prof. Ananya Menon (${acronym} Faculty)`,
    role: 'INSTRUCTOR',
    department: 'AI & Full-Stack Engineering',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Faculty')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const trainerUser: User = {
    id: isSyntheticDemo ? 'demo-trainer' : `${tenant.id}-usr-trainer`,
    username: isSyntheticDemo ? 'demo.trainer' : `${tenant.slug.split('-')[0]}_trainer`,
    email: isSyntheticDemo ? 'trainer@demo.swanexa.edu' : `trainer@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Rohan Varma (Demo Academy Trainer)' : `Rohan Varma (${acronym} Studio Trainer)`,
    role: 'TRAINER',
    department: 'Production Studio & Labs',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Trainer')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const studentUser1: User = {
    id: isSyntheticDemo ? 'demo-student' : `${tenant.id}-usr-stud-1`,
    username: isSyntheticDemo ? 'demo.student' : `${tenant.slug.split('-')[0]}_student`,
    email: isSyntheticDemo ? 'student@demo.swanexa.edu' : `scholar1@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Aisha Thomas (Demo Student)' : `Karthik S. (${acronym} Scholar)`,
    role: 'STUDENT',
    department: primaryCourse.name,
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Student1')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
    preferredCourseId: primaryCourse.id,
  };

  const studentUser2: User = {
    id: `${tenant.id}-usr-stud-2`,
    username: `${tenant.slug.split('-')[0]}_scholar2`,
    email: `scholar2@${tenant.slug}.edu`,
    name: `Nandini R. (${acronym} Scholar)`,
    role: 'STUDENT',
    department: secondaryCourse.name,
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Student2')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
    preferredCourseId: secondaryCourse.id,
  };

  const firstStudentRecordId = `${tenant.id}-stud-1`;

  const parentUser: User = {
    id: isSyntheticDemo ? 'demo-parent' : `${tenant.id}-usr-parent`,
    username: isSyntheticDemo ? 'demo.parent' : `${tenant.slug.split('-')[0]}_parent`,
    email: isSyntheticDemo ? 'parent@demo.swanexa.edu' : `parent@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Rajesh Thomas (Demo Parent)' : `Suresh Kumar (Parent)`,
    role: 'PARENT',
    department: 'Guardian Oversight',
    isDemo: isSyntheticDemo,
    studentIds: [firstStudentRecordId],
    guardianPin: '2026',
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Parent')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const financeUser: User = {
    id: isSyntheticDemo ? 'demo-finance' : `${tenant.id}-usr-finance`,
    username: isSyntheticDemo ? 'demo.finance' : `${tenant.slug.split('-')[0]}_finance`,
    email: isSyntheticDemo ? 'finance@demo.swanexa.edu' : `accounts@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Meera Iyer (Demo Finance Officer)' : `Meera Iyer (${acronym} Finance)`,
    role: 'FINANCE',
    department: 'Accounts & Fee Ledger',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Finance')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const semesterId = `${tenant.id}-sem-1`;
  const subjectId = `${tenant.id}-sub-1`;
  const subjectId2 = `${tenant.id}-sub-2`;
  const batchId = `${tenant.id}-batch-1`;
  const instructorId = `${tenant.id}-inst-1`;
  const trainerId = `${tenant.id}-inst-2`;

  const semesters: Semester[] = [
    {
      id: semesterId,
      courseId: primaryCourse.id,
      name: 'Semester 1 — Core Foundations',
      code: `${acronym}-SEM1`,
    },
  ];

  const subjects: Subject[] = [
    {
      id: subjectId,
      semesterId,
      code: `${acronym}-101`,
      name: `${primaryCourse.name.split('&')[0].trim()} Fundamentals`,
      credits: 4,
      hours: 60,
      description: `Core academic module provisioned in the isolated ${tenant.institutionName} sandbox.`,
      learningOutcomes: ['Conceptual Mastery', 'Continuous Assessment', 'Applied Lab Work'],
      instructorId,
      assessmentMethod: '70% End-Term Exam + 30% Continuous Lab',
    },
    {
      id: subjectId2,
      semesterId,
      code: `${acronym}-102`,
      name: 'Applied Studio Labs & Cloud Systems',
      credits: 3,
      hours: 45,
      description: `Practical engineering workshop and cloud architecture studio module.`,
      learningOutcomes: ['System Design', 'Live Debugging', 'Team Capstone Delivery'],
      instructorId: trainerId,
      assessmentMethod: '50% Studio Jury + 50% Practical Lab',
    },
  ];

  const lessons: Lesson[] = [
    {
      id: `${tenant.id}-les-1`,
      subjectId,
      title: 'Module 01 · Architecture Foundations & Clean Logic',
      description: 'Foundational lecture covering system design principles, modular workflows, and semester evaluation rubrics.',
      duration: '50 mins',
    },
    {
      id: `${tenant.id}-les-2`,
      subjectId: subjectId2,
      title: 'Module 02 · Hands-On Production Studio Lab',
      description: 'Interactive studio drill with live pair programming, API verification, and visual problem solving.',
      duration: '75 mins',
    },
  ];

  const assignments: Assignment[] = [
    {
      id: `${tenant.id}-asg-1`,
      title: 'Architecture Blueprint & Schema Design Brief',
      description: 'Submit an entity-relationship diagram and API contract for a campus digital module.',
      subjectId,
      deadline: '2026-12-20',
      maxMarks: 100,
      submissionType: 'LINK',
    },
  ];

  const batches: Batch[] = [
    {
      id: batchId,
      name: `${acronym} 2026 Cohort A`,
      code: `${acronym}-2026-A`,
      courseId: primaryCourse.id,
      startDate: today,
      endDate: '2027-05-30',
      schedule: 'Mon – Fri (09:30 AM – 01:30 PM)',
      instructorId,
      status: 'ACTIVE',
      maxCapacity: tenant.restrictedPermissions ? 50 : 120,
    },
  ];

  const instructors: Instructor[] = [
    {
      id: instructorId,
      userId: facultyUser.id,
      name: facultyUser.name,
      email: facultyUser.email,
      phone: tenant.phone,
      qualification: 'Ph.D. / M.Tech',
      specialization: primaryCourse.name,
      experience: '8 Years Academic Teaching',
      bio: `Senior department faculty at ${tenant.institutionName}.`,
      avatarUrl: facultyUser.avatarUrl,
      status: 'ACTIVE',
      assignedSubjects: [subjectId],
    },
    {
      id: trainerId,
      userId: trainerUser.id,
      name: trainerUser.name,
      email: trainerUser.email,
      phone: tenant.phone,
      qualification: 'Industry Principal Lead',
      specialization: 'Production Studio & Cloud Labs',
      experience: '10 Years Industry Mentorship',
      bio: `Studio workshop trainer leading practical cohorts at ${tenant.institutionName}.`,
      avatarUrl: trainerUser.avatarUrl,
      status: 'ACTIVE',
      assignedSubjects: [subjectId2],
    },
  ];

  const students: Student[] = [
    {
      id: firstStudentRecordId,
      studentId: `${acronym}-2026-001`,
      admissionNumber: `ADM-${acronym}-101`,
      userId: studentUser1.id,
      name: isSyntheticDemo ? 'Aisha Thomas' : 'Karthik S.',
      email: studentUser1.email,
      phone: '+91 98000 11001',
      guardianName: isSyntheticDemo ? 'Rajesh Thomas' : 'Suresh Kumar',
      guardianPhone: '+91 98000 11000',
      academicBackground: `Enrolled at ${tenant.institutionName}`,
      avatarUrl: studentUser1.avatarUrl,
      status: 'ACTIVE',
      courseId: primaryCourse.id,
      batchId,
      semesterId,
      enrollmentDate: today,
      skills: ['Python', 'Academic Research', 'Data Literacy', 'React Systems'],
      projectsCount: 2,
      certificatesCount: 1,
      attendancePercentage: 94,
      outstandingBalance: 12000,
      careerReadinessScore: 82,
    },
    {
      id: `${tenant.id}-stud-2`,
      studentId: `${acronym}-2026-002`,
      admissionNumber: `ADM-${acronym}-102`,
      userId: studentUser2.id,
      name: 'Nandini R.',
      email: studentUser2.email,
      phone: '+91 98000 22002',
      guardianName: 'Radha Nair',
      guardianPhone: '+91 98000 22000',
      academicBackground: `Enrolled at ${tenant.institutionName}`,
      avatarUrl: studentUser2.avatarUrl,
      status: 'ACTIVE',
      courseId: secondaryCourse.id,
      batchId,
      semesterId,
      enrollmentDate: today,
      skills: ['Analytics', 'Presentation', 'Cloud Basics'],
      projectsCount: 3,
      certificatesCount: 2,
      attendancePercentage: 98,
      outstandingBalance: 0,
      careerReadinessScore: 88,
    },
  ];

  const classes: ClassSchedule[] = [
    {
      id: `${tenant.id}-cls-1`,
      courseId: primaryCourse.id,
      batchId,
      subjectId,
      instructorId,
      date: today,
      startTime: '09:30 AM',
      endTime: '11:00 AM',
      room: `${acronym} Smart Hall 101`,
      meetingLink: `https://meet.swanexa.ai/${tenant.slug}`,
      type: 'HYBRID',
    },
    {
      id: `${tenant.id}-cls-2`,
      courseId: primaryCourse.id,
      batchId,
      subjectId: subjectId2,
      instructorId: trainerId,
      date: today,
      startTime: '11:30 AM',
      endTime: '01:00 PM',
      room: 'Studio Innovation Lab B',
      type: 'LAB',
    },
    {
      id: `${tenant.id}-cls-3`,
      courseId: primaryCourse.id,
      batchId,
      subjectId,
      instructorId,
      date: tomorrow,
      startTime: '10:00 AM',
      endTime: '11:30 AM',
      room: `${acronym} Smart Hall 102`,
      meetingLink: `https://meet.swanexa.ai/${tenant.slug}-seminar`,
      type: 'WORKSHOP',
    },
  ];

  const examAnnouncements: ExamAnnouncement[] = [
    {
      id: `${tenant.id}-ann-1`,
      title: 'Semester I Continuous Evaluation & MCQ Assessment Window',
      message: 'All Batch A scholars must complete hall-ticket registration 48 hours before the online MCQ session.',
      urgent: true,
      date: today,
      examDate: '2026-12-22',
      startTime: '10:00 AM',
      endTime: '12:00 PM',
      examType: 'MCQ_ASSESSMENT',
      subjectCode: `${acronym}-101`,
      subjectName: subjects[0].name,
      courseId: primaryCourse.id,
      courseName: primaryCourse.name,
      batchId,
      venue: 'Online Portal & Main Exam Hall',
      deliveryMode: 'HYBRID',
      active: true,
      approvalStatus: 'OFFICIAL',
      verifiedBy: principalUser.name,
      verifiedAt: today,
    },
  ];

  const examSessions: ExamSession[] = [
    {
      id: `${tenant.id}-exsess-1`,
      title: `${acronym}-101 Semester Mid-Term Assessment`,
      subjectCode: `${acronym}-101`,
      subjectName: subjects[0].name,
      courseId: primaryCourse.id,
      batchId,
      scheduledDate: '2026-12-22',
      startTime: '10:00 AM',
      endTime: '12:00 PM',
      durationMinutes: 120,
      totalMarks: 100,
      passMarks: 40,
      status: 'SCHEDULED',
      registrationOpen: true,
      registrationDeadline: '2026-12-20',
      examFee: 500,
      venue: 'Smart Exam Hall A',
      instructions: ['Carry institutional ID card', 'Calculators not permitted for MCQ round'],
    },
  ];

  const industryTieUps: IndustryTieUp[] = [
    {
      id: `${tenant.id}-tie-1`,
      partnerName: 'Technopark Cloud Labs Consortium',
      sector: 'Cloud Engineering & AI Systems',
      tieUpType: 'PLACEMENT_MOUS',
      seatsAllocated: 45,
      activeSince: '2026-02-01',
      coordinator: 'Career & Industry Cell',
      status: 'ACTIVE',
    },
    {
      id: `${tenant.id}-tie-2`,
      partnerName: 'Swanaya Media Production Studios',
      sector: 'Digital Cinema & Post-Production',
      tieUpType: 'INTERNSHIP_TRACK',
      seatsAllocated: 30,
      activeSince: '2026-04-15',
      coordinator: 'Training & Studio Lab Wing',
      status: 'ACTIVE',
    },
    {
      id: `${tenant.id}-tie-3`,
      partnerName: 'Southern FinTech Alliance',
      sector: 'Enterprise Software & Analytics',
      tieUpType: 'JOINT_CERTIFICATION',
      seatsAllocated: 25,
      activeSince: '2026-06-10',
      coordinator: 'Department HOD Desk',
      status: 'ACTIVE',
    },
  ];

  const invoices: Invoice[] = [
    {
      id: `${tenant.id}-inv-1`,
      studentId: students[0].id,
      courseId: primaryCourse.id,
      amount: 45000,
      dueDate: '2026-12-15',
      status: 'PARTIAL',
      paidAmount: 33000,
      payments: [
        {
          id: `${tenant.id}-pay-1`,
          amount: 33000,
          date: today,
          method: 'ONLINE',
          receiptNo: `REC-${acronym}-001`,
        },
      ],
    },
    {
      id: `${tenant.id}-inv-2`,
      studentId: students[1].id,
      courseId: secondaryCourse.id,
      amount: 45000,
      dueDate: '2026-12-15',
      status: 'PAID',
      paidAmount: 45000,
      payments: [
        {
          id: `${tenant.id}-pay-2`,
          amount: 45000,
          date: today,
          method: 'UPI',
          receiptNo: `REC-${acronym}-002`,
        },
      ],
    },
  ];

  const leads: Lead[] = [
    {
      id: `${tenant.id}-lead-1`,
      name: 'Siddharth Varma',
      email: `applicant@${tenant.slug}.example`,
      phone: '+91 94460 77889',
      courseId: primaryCourse.id,
      source: 'College Website Admission Form',
      status: 'NEW',
      notes: `Prospective applicant inquiring for ${primaryCourse.name} at ${tenant.institutionName}.`,
      assignedTo: adminUser.id,
      createdAt: today,
    },
    {
      id: `${tenant.id}-lead-2`,
      name: 'Meghna Pillai',
      email: `meghna.applicant@${tenant.slug}.example`,
      phone: '+91 94460 88112',
      courseId: secondaryCourse.id,
      source: 'Campus Counseling Desk',
      status: 'COUNSELLING',
      notes: 'Requested scholarship & hostel transport breakdown.',
      assignedTo: adminUser.id,
      createdAt: today,
    },
  ];

  const notifications: Notification[] = [
    {
      id: `${tenant.id}-notif-1`,
      userId: adminUser.id,
      title: isSyntheticDemo ? 'Synthetic Product Demo Environment Active' : `Isolated ${tenant.status === 'TRIAL_ACTIVE' ? 'Trial' : 'Campus'} Workspace Ready`,
      message: `${tenant.institutionName} (${tenant.institutionCode}) is running in an isolated SWANNEXA AI environment.`,
      type: 'SUCCESS',
      read: false,
      createdAt: today,
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: `${tenant.id}-log-1`,
      userEmail: tenant.officialEmail,
      userName: tenant.contactPerson,
      action: isSyntheticDemo ? 'SYNTHETIC_DEMO_INITIALIZED' : 'TENANT_SANDBOX_PROVISIONED',
      entity: `${tenant.institutionName} (${tenant.institutionCode}) · Package: ${tenant.packageType}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      ipAddress: 'SWANNEXA Cloud Tenant Provisioner',
    },
  ];

  const settings: AcademySettings = {
    academyName: tenant.institutionName,
    logoText: acronym,
    address: tenant.city || 'Campus Headquarters',
    phone: tenant.phone,
    adminWhatsAppPhone: tenant.phone,
    email: tenant.officialEmail,
    website: tenant.websiteDomain || `https://${tenant.slug}.swanexa.ai`,
    currency: 'INR (₹)',
    timezone: 'Asia/Kolkata',
    language: 'English',
  };

  const frontPageConfig: FrontPageConfig = {
    ...INITIAL_FRONT_PAGE_CONFIG,
    id: 'front_page',
    brandWordmark: tenant.institutionName.toUpperCase(),
    brandSubtitle: `${tenant.institutionType.replace('_', ' ')} PORTAL`,
    portalButtonLabel: 'Campus Login',
    heroEyebrow: `OFFICIAL INSTITUTION PORTAL · POWERED BY SWANNEXA AI`,
    heroHeadlinePrefix: tenant.institutionName,
    heroHeadlineHighlight: 'Connected Campus',
    heroHeadlineSuffix: '& Academic Excellence',
    heroDescription: `Welcome to the official digital campus of ${tenant.institutionName}. Explore accredited programs, apply online, and access your unified ERP, LMS, and student portal.`,
    heroPrimaryCta: 'Apply for Admission',
    heroSecondaryCta: 'Explore Programs',
    cohortCardTitle: 'Upcoming Academic Intake',
    cohortLocationLabel: `${tenant.city || 'Main Campus'} · Hybrid & On-Campus`,
    cohortItems: courses.slice(0, 3).map((c) => ({
      title: c.name,
      subtitle: `${c.duration} · ${c.mode}`,
      badgeText: c.level,
    })),
    programsEyebrow: 'ACADEMIC PROGRAMS',
    programsTitle: `Programs at ${tenant.institutionName}`,
    programsSubtitle: 'Structured academic syllabi integrated directly with live attendance, assignments, and online examinations.',
    philosophyEyebrow: 'INSTITUTIONAL VISION',
    philosophyTitle: 'From Classroom to Career Readiness',
    philosophyDescription: `${tenant.institutionName} combines experienced faculty mentorship with SWANNEXA AI digital infrastructure for transparent academic progress.`,
    testimonialQuote: `Moving ${tenant.institutionName} onto SWANNEXA AI unified our admissions, academic scheduling, and student LMS under one clean institution portal.`,
    testimonialAuthor: tenant.contactPerson,
    testimonialRole: `Leadership Desk · ${tenant.institutionName}`,
    testimonialAvatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${tenant.slug}-director`,
    reviewsEyebrow: 'CAMPUS FEEDBACK',
    reviewsTitle: 'Student & Faculty Voices',
    reviewsSubtitle: `Verified reviews from scholars and educators at ${tenant.institutionName}.`,
    blogEyebrow: 'CAMPUS DISPATCH',
    blogTitle: 'News & Academic Circulars',
    blogSubtitle: 'Latest institutional announcements, symposiums, and department highlights.',
    admissionsEyebrow: 'ONLINE ADMISSIONS',
    admissionsTitle: `Apply to ${tenant.institutionName}`,
    admissionsSubtitle: 'Submit your academic enquiry below to connect directly with our campus admissions office.',
    footerBrandTitle: tenant.institutionName.toUpperCase(),
    footerDescription: `Official institutional website and ERP/LMS portal for ${tenant.institutionName}, powered by SWANNEXA AI (Swanaya Media Enterprises).`,
    contactEmail: tenant.officialEmail,
    contactPhone: tenant.phone,
    contactLocation: tenant.city || 'Campus Address',
    copyrightText: `© ${new Date().getFullYear()} ${tenant.institutionName}. Powered by SWANNEXA AI · Swanaya Media Enterprises.`,
    featuredVideoTitle: `${tenant.institutionName} Overview`,
    featuredVideoCaption: 'Academic life and campus facilities.',
    featuredVideoUrl: '',
    featuredVideoPosterUrl: '',
    updatedAt: new Date().toISOString(),
    updatedBy: tenant.contactPerson,
  };

  const mdUser: User = {
    id: isSyntheticDemo ? 'demo-director' : `${tenant.id}-usr-director`,
    username: isSyntheticDemo ? 'demo.director' : `${tenant.slug.split('-')[0]}_director`,
    email: isSyntheticDemo ? 'director@demo.swanexa.edu' : `director@${tenant.slug}.edu`,
    name: isSyntheticDemo ? 'Rohan Varma (Academy Director)' : `Director · ${tenant.institutionName}`,
    role: 'MD',
    department: 'Academy Leadership & Studio Operations',
    isDemo: isSyntheticDemo,
    avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(acronym + 'Director')}`,
    status: 'ACTIVE',
    createdAt: today,
    isVerified: true,
  };

  const projects: Project[] = [
    {
      id: `${tenant.id}-proj-1`,
      title:
        tenant.educationType === 'ACADEMY'
          ? 'Smart Studio Render & Live Audio Telemetry App'
          : 'Campus Attendance & Library Inventory Analytics',
      description: `Isolated sample project seeded for hands-on testing in ${tenant.institutionName}. Includes review milestones, repo preview, and rubric score.`,
      studentId: students[0].id,
      instructorId,
      semesterId,
      startDate: today,
      deadline: '2026-12-28',
      repoUrl: 'https://github.com/swannexa-sandbox/sample-project-alpha',
      liveUrl: 'https://demo.swanexa.ai/projects/alpha',
      status: 'DEVELOPMENT',
      score: 92,
      feedback: 'Clean architecture and thorough API test coverage.',
    },
    {
      id: `${tenant.id}-proj-2`,
      title:
        tenant.educationType === 'ACADEMY'
          ? 'Modular Design System & Brand Prototype Kit'
          : 'Predictive Exam Readiness & Timetable Optimizer',
      description: `Secondary capstone sample project showcasing trainer evaluation, student collaboration, and exportable deliverables.`,
      studentId: students[1].id,
      instructorId: trainerId,
      semesterId,
      startDate: today,
      deadline: '2027-01-15',
      repoUrl: 'https://github.com/swannexa-sandbox/sample-project-beta',
      status: 'REVIEW',
      score: 88,
      feedback: 'Ready for final jury walkthrough.',
    },
  ];

  return {
    settings,
    frontPageConfig,
    courses,
    semesters,
    subjects,
    lessons,
    batches,
    users: [
      adminUser,
      principalUser,
      mdUser,
      hodUser,
      facultyUser,
      trainerUser,
      studentUser1,
      studentUser2,
      parentUser,
      financeUser,
    ],
    instructors,
    students,
    classes,
    attendance: [],
    assignments,
    submissions: [],
    exams: [],
    results: [],
    projects,
    hackathons: [],
    hackathonRegistrations: [],
    certificates: [],
    invoices,
    leads,
    applications: [],
    courseRegistrations: [],
    notifications,
    auditLogs,
    examAnnouncements,
    examSessions,
    examRegistrations: [],
    reviews: [],
    questionPapers: [],
    mcqExams: [],
    examSubmissions: [],
    industryTieUps,
  };
}
