/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type InstitutionType =
  | 'COLLEGE'
  | 'UNIVERSITY'
  | 'SCHOOL'
  | 'POLYTECHNIC'
  | 'MEDIA_ACADEMY'
  | 'TRAINING_INSTITUTE';

export type PackageType = 'ERP' | 'LMS' | 'COMPLETE' | 'WEBSITE_ONLY';

export type TenantStatus =
  | 'TRIAL_PENDING'
  | 'TRIAL_ACTIVE'
  | 'ACTIVE_PAID'
  | 'EARLY_ACCESS_SANDBOX'
  | 'EXPIRED'
  | 'SUSPENDED';

export type TrialRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type QuoteEnquiryStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'PROPOSAL_SENT'
  | 'NEGOTIATION'
  | 'WON'
  | 'ARCHIVED';

export type EducationType = 'COLLEGE' | 'ACADEMY';

export interface ModuleSpec {
  id: string;
  name: string;
  description: string;
  iconName: string;
  category: 'CORE' | 'ACADEMIC' | 'OPERATIONS' | 'FINANCE' | 'GOVERNANCE' | 'STUDENT_SUCCESS' | 'ENGAGEMENT';
  defaultRoles: string[];
  assignedDepartments?: string[];
  enabled: boolean;
}

export const COLLEGE_CORE_MODULES: ModuleSpec[] = [
  {
    id: 'overview',
    name: 'Institution Overview',
    description: 'Executive governance KPIs, accreditation readiness, live student strength, and faculty load metrics.',
    iconName: 'Building2',
    category: 'GOVERNANCE',
    defaultRoles: ['PRINCIPAL', 'MD', 'ADMIN', 'SUPER_ADMIN'],
    enabled: true,
  },
  {
    id: 'students',
    name: 'Student Management',
    description: 'Centralized scholar registry, roll list allocation, enrollment verification, and academic transcripts.',
    iconName: 'Users',
    category: 'CORE',
    defaultRoles: ['PRINCIPAL', 'ADMIN', 'HOD', 'INSTRUCTOR'],
    enabled: true,
  },
  {
    id: 'admissions',
    name: 'Admissions Management',
    description: 'Online candidate applications, document verification pipeline, seat allotments, and MD sign-offs.',
    iconName: 'GraduationCap',
    category: 'CORE',
    defaultRoles: ['PRINCIPAL', 'ADMIN', 'COUNSELLOR', 'MD'],
    enabled: true,
  },
  {
    id: 'departments',
    name: 'Department Management',
    description: 'Independent departmental governance dashboards for HODs, subjects allocation, faculty, and academic assets.',
    iconName: 'Layers',
    category: 'GOVERNANCE',
    defaultRoles: ['PRINCIPAL', 'HOD', 'ADMIN'],
    enabled: true,
  },
  {
    id: 'academics',
    name: 'Academic Management',
    description: 'Degree programmes, curricula structures, semester progression frameworks, regulations, and credit policies.',
    iconName: 'BookOpen',
    category: 'ACADEMIC',
    defaultRoles: ['PRINCIPAL', 'HOD', 'ADMIN', 'INSTRUCTOR'],
    enabled: true,
  },
  {
    id: 'faculty',
    name: 'Faculty Management',
    description: 'Professor directory, workload distribution, subject allocations, and substitute teacher assignments.',
    iconName: 'UserCheck',
    category: 'OPERATIONS',
    defaultRoles: ['PRINCIPAL', 'HOD', 'ADMIN'],
    enabled: true,
  },
  {
    id: 'attendance',
    name: 'Attendance Management',
    description: 'Hourly lecture registers, QR/biometric sign-ins, <75% condonation alerts, and guardian notices.',
    iconName: 'ClipboardCheck',
    category: 'OPERATIONS',
    defaultRoles: ['PRINCIPAL', 'HOD', 'INSTRUCTOR', 'STUDENT', 'PARENT'],
    enabled: true,
  },
  {
    id: 'timetable',
    name: 'Timetable Management',
    description: 'Dual-engine scheduler with automatic collision prevention, classroom capacity tracking, and workflow publishing.',
    iconName: 'Calendar',
    category: 'OPERATIONS',
    defaultRoles: ['PRINCIPAL', 'HOD', 'ADMIN', 'INSTRUCTOR', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'examinations',
    name: 'Examination Management',
    description: 'Semester exams, hall tickets, paper verification, theory/practical sessions, and controller marks ledger.',
    iconName: 'FileText',
    category: 'ACADEMIC',
    defaultRoles: ['PRINCIPAL', 'MD', 'ADMIN', 'HOD', 'INSTRUCTOR', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'finance',
    name: 'Finance & Fee Management',
    description: 'Fee heads, term installments, online collections, automated invoice generation, and dues tracking.',
    iconName: 'DollarSign',
    category: 'FINANCE',
    defaultRoles: ['PRINCIPAL', 'ADMIN', 'FINANCE', 'STUDENT', 'PARENT'],
    enabled: true,
  },
  {
    id: 'hr',
    name: 'HR Management',
    description: 'Academic staff service records, leave approvals, payroll brackets, designations, and biometric compliance.',
    iconName: 'Briefcase',
    category: 'OPERATIONS',
    defaultRoles: ['PRINCIPAL', 'ADMIN'],
    enabled: true,
  },
  {
    id: 'library',
    name: 'Library Management',
    description: 'Book cataloging, digital journal repositories, textbook checkouts, return tracking, and overdue fees.',
    iconName: 'Library',
    category: 'ACADEMIC',
    defaultRoles: ['PRINCIPAL', 'ADMIN', 'INSTRUCTOR', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'circulars',
    name: 'Communication & Circulars',
    description: 'Official collegiate broadcasts, push notification alerts, emergency notices, and email circulars.',
    iconName: 'Megaphone',
    category: 'ENGAGEMENT',
    defaultRoles: ['PRINCIPAL', 'ADMIN', 'HOD', 'INSTRUCTOR', 'STUDENT', 'PARENT'],
    enabled: true,
  },
  {
    id: 'reports',
    name: 'Reports & Analytics',
    description: 'NAAC / NIRF accreditation summaries, pass percentages, institutional BI visualizations, and audit exports.',
    iconName: 'BarChart3',
    category: 'GOVERNANCE',
    defaultRoles: ['PRINCIPAL', 'MD', 'ADMIN', 'HOD', 'FINANCE'],
    enabled: true,
  },
  {
    id: 'ai-assistant',
    name: 'SWANNEXA AI Assistant',
    description: 'Multimodal academic copilot, syllabus planning, performance analysis, exam generation, and administrative drafting.',
    iconName: 'Bot',
    category: 'STUDENT_SUCCESS',
    defaultRoles: ['PRINCIPAL', 'ADMIN', 'HOD', 'INSTRUCTOR', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'website',
    name: 'Website Management',
    description: 'Collegiate CMS portal builder, admissions intake toggle, hero branding, news feeds, and prospectus publishing.',
    iconName: 'Globe',
    category: 'ENGAGEMENT',
    defaultRoles: ['PRINCIPAL', 'MD', 'ADMIN'],
    enabled: true,
  },
  {
    id: 'exam-navigation',
    name: 'Exam Control & Campus Nav',
    description: 'Exam seat allocation, multi-format PDF exports, 2D interactive wayfinding, QR navigation, and optional 3D/4D campus visualization.',
    iconName: 'MapPin',
    category: 'OPERATIONS',
    defaultRoles: ['PRINCIPAL', 'EXAM_CONTROLLER', 'ADMIN', 'HOD', 'INSTRUCTOR', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'facultyos',
    name: 'FacultyOS & QR Attendance',
    description: 'Multi-campus faculty & non-teaching staff directory, rotating QR attendance, conflict-free timetables, leaves & reports.',
    iconName: 'QrCode',
    category: 'OPERATIONS',
    defaultRoles: ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'HOD', 'INSTRUCTOR', 'TUTOR', 'OFFICE_STAFF', 'STUDENT'],
    enabled: true,
  },
];

export const ACADEMY_CORE_MODULES: ModuleSpec[] = [
  {
    id: 'academy-overview',
    name: 'Academy Overview',
    description: 'Director command desk, cohort capacity metrics, live studio utilization, and industry readiness KPIs.',
    iconName: 'Building2',
    category: 'GOVERNANCE',
    defaultRoles: ['MD', 'PRINCIPAL', 'ADMIN', 'SUPER_ADMIN'],
    enabled: true,
  },
  {
    id: 'course-management',
    name: 'Course Management',
    description: 'Diploma, Advanced Diploma, Certificate & Short-Term courses with paper creation, modules, lessons, and credits.',
    iconName: 'BookOpen',
    category: 'ACADEMIC',
    defaultRoles: ['MD', 'ADMIN', 'HOD', 'TRAINER'],
    enabled: true,
  },
  {
    id: 'student-registration',
    name: 'Student Registration',
    description: 'Professional intake registration, portfolio submission, cohort assignment, and verified scholar IDs.',
    iconName: 'UserPlus',
    category: 'CORE',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'batch-management',
    name: 'Batch Management',
    description: 'Intake batch scheduling, morning/studio cohorts, capacity caps, seat locks, and academic calendar sync.',
    iconName: 'Layers',
    category: 'OPERATIONS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER'],
    enabled: true,
  },
  {
    id: 'trainer-management',
    name: 'Trainer Management',
    description: 'Mentor directory, industry masterclass allocations, studio lab hours, and trainer competency ratings.',
    iconName: 'Wrench',
    category: 'OPERATIONS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER'],
    enabled: true,
  },
  {
    id: 'lms-classroom',
    name: 'Learning Management System',
    description: 'Interactive digital classroom, video lectures, code repository sync, studio tasks, and downloadable assets.',
    iconName: 'Video',
    category: 'ACADEMIC',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'academy-timetable',
    name: 'Timetable Management',
    description: 'Weekly cohort studio timetable, lab equipment slots, mentor availability, and double-booking prevention.',
    iconName: 'Calendar',
    category: 'OPERATIONS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'academy-attendance',
    name: 'Attendance & Lab Logs',
    description: 'Practical studio check-ins, lab seat attendance logs, minimum hour criteria, and automated progress warnings.',
    iconName: 'ClipboardCheck',
    category: 'OPERATIONS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'exam-portal',
    name: 'Examination Portal',
    description: 'Online MCQ examinations with instant scoring, practical jury rubrics, answerbook evaluations, and theory papers.',
    iconName: 'FileText',
    category: 'ACADEMIC',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'assignments-projects',
    name: 'Assignments & Projects',
    description: 'Industry project briefs, GitHub/Figma/Video portfolio uploads, mentor grading rubrics, and feedback tracking.',
    iconName: 'Sparkles',
    category: 'ACADEMIC',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'internship-management',
    name: 'Internship Management',
    description: 'Corporate studio MoUs, internship placements, student live logbooks, and industry supervisor sign-offs.',
    iconName: 'Briefcase',
    category: 'STUDENT_SUCCESS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'placement-management',
    name: 'Placement Management',
    description: 'Corporate hiring partner network, interview pipelines, resume screening, job offer letters, and salary packages.',
    iconName: 'Award',
    category: 'STUDENT_SUCCESS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'certificate-generation',
    name: 'Certificate Generation',
    description: 'Automated QR-verifiable certificate issuance, graduation eligibility validator, and PDF credential export.',
    iconName: 'ShieldCheck',
    category: 'GOVERNANCE',
    defaultRoles: ['MD', 'ADMIN', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'fee-collection',
    name: 'Fee Collection',
    description: 'Academy installment plans, fee receipts, payment gateways, overdue balances, and scholarship vouchers.',
    iconName: 'DollarSign',
    category: 'FINANCE',
    defaultRoles: ['MD', 'ADMIN', 'FINANCE', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'ai-learning-assistant',
    name: 'AI Learning Assistant',
    description: 'ChatGPT Astra 24/7 academic tutor, code debugging, design concept critiques, and study flashcards.',
    iconName: 'Bot',
    category: 'STUDENT_SUCCESS',
    defaultRoles: ['MD', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'academy-reports',
    name: 'Reports & Analytics',
    description: 'Cohort completion analytics, skill matrix distributions, trainer effectiveness reports, and revenue summaries.',
    iconName: 'BarChart3',
    category: 'GOVERNANCE',
    defaultRoles: ['MD', 'ADMIN', 'FINANCE'],
    enabled: true,
  },
  {
    id: 'exam-navigation',
    name: 'Exam Control & Campus Nav',
    description: 'Jury/exam room seat allocation, PDF exports, QR smart navigation, 2D floorplans, and optional 3D campus tours.',
    iconName: 'MapPin',
    category: 'OPERATIONS',
    defaultRoles: ['MD', 'EXAM_CONTROLLER', 'ADMIN', 'TRAINER', 'STUDENT'],
    enabled: true,
  },
  {
    id: 'facultyos',
    name: 'FacultyOS & QR Attendance',
    description: 'Trainer & staff directory, rotating QR studio attendance, conflict-free schedules, multi-step leaves & reports.',
    iconName: 'QrCode',
    category: 'OPERATIONS',
    defaultRoles: ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'HOD', 'TRAINER', 'OFFICE_STAFF', 'STUDENT'],
    enabled: true,
  },
];

export interface CampusOnboardingSummary {
  campusName?: string;
  buildingCount?: number;
  floorCount?: number;
  hallCount?: number;
  qrPrefix?: string;
  hasCustomMap?: boolean;
  has3dModel?: boolean;
  hasWalkthroughVideo?: boolean;
}

export interface Tenant {
  id: string;
  slug: string;
  institutionName: string;
  institutionCode: string;
  institutionType: InstitutionType;
  educationType?: EducationType;
  packageType: PackageType;
  status: TenantStatus;
  officialEmail: string;
  contactPerson: string;
  phone: string;
  websiteDomain?: string;
  tagline?: string;
  city?: string;
  address?: string;
  logoUrl?: string;
  adminUsername: string;
  accessCode: string;
  trialStartsAt?: string;
  trialExpiresAt?: string;
  subscriptionPlan: 'TRIAL' | 'LMS_ESSENTIAL' | 'CAMPUS_COMPLETE' | 'ENTERPRISE_CUSTOM';
  maxStudentsLimit: number;
  restrictedPermissions: boolean;
  sampleDataSeeded: boolean;
  activatedModules?: string[];
  moduleConfig?: Record<string, { enabled: boolean; assignedDepartments?: string[]; minRole?: string }>;
  addon3dNavigation?: boolean;
  addon3dModelingStatus?: 'NONE' | 'PREVIEW' | 'ACTIVE';
  addonVirtualTourVideo?: boolean;
  campusNavActivated?: boolean;
  campusNavSummary?: CampusOnboardingSummary;
  createdAt: string;
  updatedAt: string;
}

export interface TrialRequest {
  id: string;
  institutionName: string;
  officialEmail: string;
  contactPerson: string;
  phone: string;
  institutionType: InstitutionType;
  packageType: PackageType;
  city?: string;
  notes?: string;
  status: TrialRequestStatus;
  approvedTenantId?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  remarks?: string;
  captchaVerifiedAt: string;
  createdAt: string;
}

export interface QuoteEnquiry {
  id: string;
  institutionName: string;
  contactPerson: string;
  officialEmail: string;
  phone: string;
  existingWebsiteUrl?: string;
  studentCount: string;
  requiredServices: string[];
  customRequirements: string;
  preferredTimeline: string;
  status: QuoteEnquiryStatus;
  assignedNotes?: string;
  captchaVerifiedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailLog {
  id: string;
  to: string;
  subject: string;
  category:
    | 'TRIAL_RECEIVED'
    | 'TRIAL_APPROVED'
    | 'TRIAL_REJECTED'
    | 'QUOTE_RECEIVED'
    | 'QUOTE_PROPOSAL'
    | 'SUBSCRIPTION_UPDATED'
    | 'CONTACT_ACK';
  tenantId?: string;
  institutionName?: string;
  previewText: string;
  htmlBody: string;
  messageId: string;
  status: 'SENT' | 'LOGGED';
  sentAt: string;
}

export interface PublicTenantSummary {
  id: string;
  slug: string;
  institutionName: string;
  institutionCode: string;
  institutionType: InstitutionType;
  educationType?: EducationType;
  packageType: PackageType;
  status: TenantStatus;
  tagline?: string;
  city?: string;
  logoUrl?: string;
  websiteDomain?: string;
  trialExpiresAt?: string;
  restrictedPermissions: boolean;
  maxStudentsLimit: number;
  activatedModules?: string[];
  addon3dNavigation?: boolean;
  addon3dModelingStatus?: 'NONE' | 'PREVIEW' | 'ACTIVE';
  addonVirtualTourVideo?: boolean;
  campusNavActivated?: boolean;
  campusNavSummary?: CampusOnboardingSummary;
}
