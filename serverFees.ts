/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type PaymentCategory =
  | 'TUITION'
  | 'EXAMINATION'
  | 'LAB_STUDIO'
  | 'ADMISSION'
  | 'HOSTEL_TRANSPORT'
  | 'CONDONATION_FEE'
  | 'ATTENDANCE_FINE'
  | 'LIBRARY_FINE'
  | 'LATE_FEE'
  | 'MISCELLANEOUS';

export type TransactionStatus = 'PAID' | 'PARTIAL' | 'PENDING';

export type FineCategory =
  | 'ATTENDANCE_FINE'
  | 'LATE_FEE'
  | 'LIBRARY_FINE'
  | 'LAB_DAMAGE'
  | 'CONDONATION_FEE'
  | 'DISCIPLINARY';

export type FeeDocumentCategory =
  | 'EDUCATIONAL_PDF'
  | 'CONDONATION_POLICY_PDF'
  | 'FINE_NOTICE_PDF'
  | 'SYLLABUS_HANDBOOK'
  | 'CONDONATION_PROOF_PDF';

export type CondonationRequestStatus =
  | 'PENDING_HOD'
  | 'HOD_RECOMMENDED'
  | 'APPROVED_WITH_FINE'
  | 'APPROVED_WAIVED'
  | 'REJECTED';

export interface FeeStructureRecord {
  id: string;
  tenantId: string;
  title: string;
  category: 'TUITION' | 'EXAMINATION' | 'LAB_STUDIO' | 'ADMISSION' | 'HOSTEL_TRANSPORT' | 'OTHER';
  amount: number;
  frequency: 'ONE_TIME' | 'SEMESTER' | 'ANNUAL' | 'MONTHLY';
  dueDate: string;
  courseId?: string;
  active: boolean;
  createdAt: string;
}

export interface FeePaymentRecord {
  id: string;
  invoiceId?: string;
  studentId?: string;
  studentName?: string;
  courseId?: string;
  feeHeadTitle?: string;
  category: PaymentCategory;
  status: TransactionStatus;
  amount: number;
  date: string;
  method: string;
  receiptNo: string;
  referenceNo?: string;
  recordedBy?: string;
  notes?: string;
  updatedAt?: string;
}

export interface FeeInvoiceRecord {
  id: string;
  tenantId: string;
  invoiceNo: string;
  studentId: string;
  studentName?: string;
  courseId: string;
  category?: PaymentCategory;
  feeHeadTitle: string;
  amount: number;
  discountAmount: number;
  dueDate: string;
  status: 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE' | 'REFUNDED';
  paidAmount: number;
  notes?: string;
  createdAt: string;
  payments: FeePaymentRecord[];
}

export interface CondonationPolicyRecord {
  id: string;
  tenantId: string;
  title: string;
  minRequiredAttendance: number;
  condonableMinAttendance: number;
  baseCondonationFee: number;
  perPercentShortageFine: number;
  lateFeePerDay: number;
  policySummary: string;
  policyDocumentId?: string;
  policyDocumentTitle?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface FineRecord {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  courseId: string;
  category: FineCategory;
  reason: string;
  amount: number;
  dueDate: string;
  status: 'PENDING' | 'PAID' | 'WAIVED';
  linkedInvoiceId?: string;
  issuedBy: string;
  issuedByRole: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CondonationRequestRecord {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  courseId: string;
  currentAttendance: number;
  reason: string;
  supportingDocId?: string;
  supportingDocName?: string;
  status: CondonationRequestStatus;
  hodRemarks?: string;
  hodReviewedBy?: string;
  hodReviewedAt?: string;
  finalRemarks?: string;
  finalReviewedBy?: string;
  finalReviewedAt?: string;
  assessedFineAmount?: number;
  linkedInvoiceId?: string;
  linkedFineId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeeDocumentRecord {
  id: string;
  tenantId: string;
  title: string;
  category: FeeDocumentCategory;
  courseId?: string;
  courseName?: string;
  department?: string;
  description?: string;
  fileName: string;
  storedFileName: string;
  fileSizeBytes: number;
  mimeType: 'application/pdf';
  uploadedBy: string;
  uploadedByRole: string;
  uploadedByUserId?: string;
  createdAt: string;
}

interface FeesStore {
  feeStructures: FeeStructureRecord[];
  invoices: FeeInvoiceRecord[];
  condonationPolicies: CondonationPolicyRecord[];
  fines: FineRecord[];
  condonationRequests: CondonationRequestRecord[];
  documents: FeeDocumentRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.swanexa-data');
const FEES_STORE_PATH = path.join(DATA_DIR, 'fees_store.json');
export const DOCS_DIR = path.resolve(DATA_DIR, 'documents');
const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB strict ceiling

function ensureStorageDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }
}

function readFeesStore(): FeesStore {
  ensureStorageDirs();
  if (!fs.existsSync(FEES_STORE_PATH)) {
    const initial: FeesStore = {
      feeStructures: [],
      invoices: [],
      condonationPolicies: [],
      fines: [],
      condonationRequests: [],
      documents: [],
    };
    fs.writeFileSync(FEES_STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(FEES_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FeesStore>;
    return {
      feeStructures: Array.isArray(parsed.feeStructures) ? parsed.feeStructures : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      condonationPolicies: Array.isArray(parsed.condonationPolicies) ? parsed.condonationPolicies : [],
      fines: Array.isArray(parsed.fines) ? parsed.fines : [],
      condonationRequests: Array.isArray(parsed.condonationRequests) ? parsed.condonationRequests : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
    };
  } catch {
    return {
      feeStructures: [],
      invoices: [],
      condonationPolicies: [],
      fines: [],
      condonationRequests: [],
      documents: [],
    };
  }
}

function writeFeesStore(store: FeesStore): void {
  ensureStorageDirs();
  fs.writeFileSync(FEES_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function recalculateInvoiceTotals(invoice: FeeInvoiceRecord): FeeInvoiceRecord {
  const settledAmount = (invoice.payments || []).reduce((sum, p) => {
    const st: TransactionStatus = p.status || 'PAID';
    return st === 'PAID' || st === 'PARTIAL' ? sum + Number(p.amount || 0) : sum;
  }, 0);

  let nextStatus: FeeInvoiceRecord['status'] = invoice.status;
  if (settledAmount >= invoice.amount && invoice.amount > 0) {
    nextStatus = 'PAID';
  } else if (settledAmount > 0) {
    nextStatus = 'PARTIAL';
  } else if (invoice.status === 'PAID' || invoice.status === 'PARTIAL') {
    nextStatus = 'PENDING';
  }

  return {
    ...invoice,
    paidAmount: settledAmount,
    status: nextStatus,
  };
}

function defaultPolicyForTenant(tenantId: string): CondonationPolicyRecord {
  return {
    id: `pol-${tenantId}-default`,
    tenantId,
    title: 'Institutional Attendance Condonation & Fine Policy',
    minRequiredAttendance: 75,
    condonableMinAttendance: 65,
    baseCondonationFee: 1500,
    perPercentShortageFine: 250,
    lateFeePerDay: 50,
    policySummary:
      'Scholars with 75%+ attendance are eligible without fine. Scholars between 65% and 74.9% may apply for HOD-recommended Condonation with Medical/Duty PDF proof and pay the assessed condonation fee. Below 65% requires Principal/Director special board review.',
    updatedBy: 'Academic Finance Committee',
    updatedAt: new Date().toISOString().split('T')[0],
  };
}

export function getTenantFeesOverview(tenantId: string): {
  feeStructures: FeeStructureRecord[];
  invoices: FeeInvoiceRecord[];
  condonationPolicy: CondonationPolicyRecord;
  fines: FineRecord[];
  condonationRequests: CondonationRequestRecord[];
  documents: FeeDocumentRecord[];
} {
  const safeTenantId = tenantId || 'ten-swanaya-academy';
  const store = readFeesStore();
  let mutated = false;
  let structures = store.feeStructures.filter((s) => s.tenantId === safeTenantId);

  if (structures.length === 0) {
    const today = new Date();
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 15).toISOString().split('T')[0];
    const defaults: FeeStructureRecord[] = [
      {
        id: `fh-${safeTenantId}-tuition`,
        tenantId: safeTenantId,
        title: 'Academic Semester Tuition Fee',
        category: 'TUITION',
        amount: 45000,
        frequency: 'SEMESTER',
        dueDate: nextMonth,
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: `fh-${safeTenantId}-exam`,
        tenantId: safeTenantId,
        title: 'University / Academy Examination Fee',
        category: 'EXAMINATION',
        amount: 3500,
        frequency: 'SEMESTER',
        dueDate: nextMonth,
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: `fh-${safeTenantId}-lab`,
        tenantId: safeTenantId,
        title: 'Practical Studio & Laboratory Access',
        category: 'LAB_STUDIO',
        amount: 8500,
        frequency: 'SEMESTER',
        dueDate: nextMonth,
        active: true,
        createdAt: new Date().toISOString(),
      },
    ];
    store.feeStructures.push(...defaults);
    structures = defaults;
    mutated = true;
  }

  let policy = store.condonationPolicies.find((p) => p.tenantId === safeTenantId);
  if (!policy) {
    policy = defaultPolicyForTenant(safeTenantId);
    store.condonationPolicies.push(policy);
    mutated = true;
  }

  const isSandboxTenant =
    safeTenantId === 'ten-early-college' ||
    safeTenantId === 'ten-early-academy' ||
    safeTenantId === 'ten-demo-sandbox';

  if (isSandboxTenant && !store.invoices.some((i) => i.tenantId === safeTenantId)) {
    const today = new Date().toISOString().split('T')[0];
    const nextMonth = new Date(Date.now() + 25 * 86400000).toISOString().split('T')[0];
    const seedInvoices: FeeInvoiceRecord[] = [
      {
        id: `inv-${safeTenantId}-1`,
        tenantId: safeTenantId,
        invoiceNo: `SWAN-INV-EA-101`,
        studentId: `${safeTenantId}-stu1`,
        studentName: safeTenantId === 'ten-early-academy' ? 'Meera Menon (Sandbox)' : 'Aarav Menon (Sandbox)',
        courseId: `${safeTenantId}-c1`,
        category: 'TUITION',
        feeHeadTitle: safeTenantId === 'ten-early-academy' ? 'Diploma Tuition Installment 1' : 'Academic Semester Tuition Fee',
        amount: 45000,
        discountAmount: 0,
        dueDate: nextMonth,
        status: 'PARTIAL',
        paidAmount: 25000,
        createdAt: today,
        payments: [
          {
            id: `pay-${safeTenantId}-1`,
            invoiceId: `inv-${safeTenantId}-1`,
            studentId: `${safeTenantId}-stu1`,
            studentName: safeTenantId === 'ten-early-academy' ? 'Meera Menon (Sandbox)' : 'Aarav Menon (Sandbox)',
            courseId: `${safeTenantId}-c1`,
            feeHeadTitle: safeTenantId === 'ten-early-academy' ? 'Diploma Tuition Installment 1' : 'Academic Semester Tuition Fee',
            category: 'TUITION',
            status: 'PARTIAL',
            amount: 25000,
            date: today,
            method: 'UPI / Online Transfer',
            receiptNo: 'SWAN-REC-2026-88101',
            referenceNo: 'UTR-EA-55219',
            recordedBy: 'Early Access Finance Desk',
            notes: 'Sandbox sample partial installment',
          },
        ],
      },
      {
        id: `inv-${safeTenantId}-2`,
        tenantId: safeTenantId,
        invoiceNo: `SWAN-INV-EA-102`,
        studentId: `${safeTenantId}-stu2`,
        studentName: safeTenantId === 'ten-early-academy' ? 'Karthik Nair (Sandbox)' : 'Nandini Nair (Sandbox)',
        courseId: `${safeTenantId}-c2`,
        category: 'EXAMINATION',
        feeHeadTitle: 'Semester Examination & Lab Fee',
        amount: 3500,
        discountAmount: 0,
        dueDate: nextMonth,
        status: 'PAID',
        paidAmount: 3500,
        createdAt: today,
        payments: [
          {
            id: `pay-${safeTenantId}-2`,
            invoiceId: `inv-${safeTenantId}-2`,
            studentId: `${safeTenantId}-stu2`,
            studentName: safeTenantId === 'ten-early-academy' ? 'Karthik Nair (Sandbox)' : 'Nandini Nair (Sandbox)',
            courseId: `${safeTenantId}-c2`,
            feeHeadTitle: 'Semester Examination & Lab Fee',
            category: 'EXAMINATION',
            status: 'PAID',
            amount: 3500,
            date: today,
            method: 'Bank NEFT / IMPS',
            receiptNo: 'SWAN-REC-2026-88102',
            referenceNo: 'NEFT-EA-10934',
            recordedBy: 'Early Access Finance Desk',
          },
        ],
      },
    ];
    store.invoices.unshift(...seedInvoices);
    mutated = true;
  }

  if (mutated) {
    writeFeesStore(store);
  }

  const invoices = store.invoices
    .filter((inv) => inv.tenantId === safeTenantId)
    .map((inv) => ({
      ...inv,
      payments: (inv.payments || []).map((p) => ({
        ...p,
        invoiceId: p.invoiceId || inv.id,
        studentId: p.studentId || inv.studentId,
        studentName: p.studentName || inv.studentName,
        courseId: p.courseId || inv.courseId,
        feeHeadTitle: p.feeHeadTitle || inv.feeHeadTitle,
        category: p.category || inv.category || 'TUITION',
        status: p.status || 'PAID',
      })),
    }));

  return {
    feeStructures: structures,
    invoices,
    condonationPolicy: policy,
    fines: store.fines.filter((f) => f.tenantId === safeTenantId),
    condonationRequests: store.condonationRequests.filter((r) => r.tenantId === safeTenantId),
    documents: store.documents.filter((d) => d.tenantId === safeTenantId),
  };
}

export function upsertFeeStructure(payload: {
  id?: string;
  tenantId: string;
  title: string;
  category?: FeeStructureRecord['category'];
  amount: number;
  frequency?: FeeStructureRecord['frequency'];
  dueDate?: string;
  courseId?: string;
  active?: boolean;
}): FeeStructureRecord {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const title = (payload.title || '').trim();
  const amount = Number(payload.amount);

  if (!title) throw new Error('Fee head title is required.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Fee amount must be greater than zero.');

  const dueDate = payload.dueDate || new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0];

  if (payload.id) {
    const idx = store.feeStructures.findIndex((s) => s.id === payload.id && s.tenantId === safeTenantId);
    if (idx !== -1) {
      store.feeStructures[idx] = {
        ...store.feeStructures[idx],
        title,
        category: payload.category || store.feeStructures[idx].category,
        amount,
        frequency: payload.frequency || store.feeStructures[idx].frequency,
        dueDate,
        courseId: payload.courseId,
        active: payload.active !== undefined ? payload.active : store.feeStructures[idx].active,
      };
      writeFeesStore(store);
      return store.feeStructures[idx];
    }
  }

  const created: FeeStructureRecord = {
    id: `fh-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    tenantId: safeTenantId,
    title,
    category: payload.category || 'TUITION',
    amount,
    frequency: payload.frequency || 'SEMESTER',
    dueDate,
    courseId: payload.courseId,
    active: payload.active !== undefined ? payload.active : true,
    createdAt: new Date().toISOString(),
  };

  store.feeStructures.unshift(created);
  writeFeesStore(store);
  return created;
}

export function deleteFeeStructure(tenantId: string, id: string): boolean {
  const store = readFeesStore();
  const safeTenantId = tenantId || 'ten-swanaya-academy';
  const before = store.feeStructures.length;
  store.feeStructures = store.feeStructures.filter((s) => !(s.id === id && s.tenantId === safeTenantId));
  if (store.feeStructures.length !== before) {
    writeFeesStore(store);
    return true;
  }
  return false;
}

export function createFeeInvoices(payload: {
  tenantId: string;
  students: Array<{ id: string; name?: string; courseId?: string }>;
  courseId?: string;
  category?: PaymentCategory;
  feeHeadTitle: string;
  amount: number;
  discountAmount?: number;
  dueDate?: string;
  notes?: string;
}): FeeInvoiceRecord[] {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const grossAmount = Number(payload.amount);
  const discount = Math.max(0, Number(payload.discountAmount || 0));

  if (!Array.isArray(payload.students) || payload.students.length === 0) {
    throw new Error('At least one student must be selected to generate an invoice.');
  }
  if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
    throw new Error('Invoice amount must be greater than zero.');
  }
  const netAmount = Math.max(1, grossAmount - discount);
  const dueDate = payload.dueDate || new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0];

  const created: FeeInvoiceRecord[] = payload.students.map((st, index) => {
    const seq = `${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}-${index + 1}`;
    const inv: FeeInvoiceRecord = {
      id: `inv-${Date.now()}-${index}-${Math.floor(10 + Math.random() * 90)}`,
      tenantId: safeTenantId,
      invoiceNo: `SWAN-INV-${seq}`,
      studentId: st.id,
      studentName: st.name,
      courseId: st.courseId || payload.courseId || 'CAMPUS',
      category: payload.category || 'TUITION',
      feeHeadTitle: (payload.feeHeadTitle || 'Academic Fee').trim(),
      amount: netAmount,
      discountAmount: discount,
      dueDate,
      status: 'PENDING',
      paidAmount: 0,
      notes: payload.notes?.trim() || undefined,
      createdAt: new Date().toISOString().split('T')[0],
      payments: [],
    };
    return inv;
  });

  store.invoices = [...created, ...store.invoices];
  writeFeesStore(store);
  return created;
}

export function recordFeePayment(payload: {
  tenantId: string;
  invoiceId: string;
  amount: number;
  category?: PaymentCategory;
  status?: TransactionStatus;
  method: string;
  referenceNo?: string;
  recordedBy?: string;
  notes?: string;
  date?: string;
}): { invoice: FeeInvoiceRecord; payment: FeePaymentRecord } {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const idx = store.invoices.findIndex((inv) => inv.id === payload.invoiceId && inv.tenantId === safeTenantId);

  if (idx === -1) {
    throw new Error('Invoice not found in this institution workspace.');
  }

  const target = store.invoices[idx];
  const remaining = Math.max(0, target.amount - target.paidAmount);
  const payAmt = Number(payload.amount);

  if (!Number.isFinite(payAmt) || payAmt <= 0) {
    throw new Error('Payment amount must be positive.');
  }
  const txStatus: TransactionStatus =
    payload.status === 'PENDING' || payload.status === 'PARTIAL' || payload.status === 'PAID'
      ? payload.status
      : remaining > 0 && payAmt < remaining
      ? 'PARTIAL'
      : 'PAID';

  if (txStatus !== 'PENDING' && remaining > 0 && payAmt > remaining) {
    throw new Error(
      `Payment amount (₹${payAmt.toLocaleString('en-IN')}) exceeds remaining balance (₹${remaining.toLocaleString('en-IN')}).`
    );
  }

  const receiptNo = `SWAN-REC-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
  const payment: FeePaymentRecord = {
    id: `pay-${Date.now()}-${Math.floor(10 + Math.random() * 90)}`,
    invoiceId: target.id,
    studentId: target.studentId,
    studentName: target.studentName,
    courseId: target.courseId,
    feeHeadTitle: target.feeHeadTitle,
    category: payload.category || target.category || 'TUITION',
    status: txStatus,
    amount: payAmt,
    date: payload.date || new Date().toISOString().split('T')[0],
    method: payload.method || 'UPI / Online Transfer',
    receiptNo,
    referenceNo: payload.referenceNo?.trim() || undefined,
    recordedBy: payload.recordedBy || 'Finance Desk',
    notes: payload.notes?.trim() || undefined,
    updatedAt: new Date().toISOString().split('T')[0],
  };

  const withPayment: FeeInvoiceRecord = {
    ...target,
    payments: [...(target.payments || []), payment],
  };
  const recalculated = recalculateInvoiceTotals(withPayment);

  // Sync linked fine if invoice cleared
  if (recalculated.status === 'PAID') {
    store.fines = store.fines.map((f) =>
      f.linkedInvoiceId === recalculated.id && f.tenantId === safeTenantId
        ? { ...f, status: 'PAID', updatedAt: new Date().toISOString().split('T')[0] }
        : f
    );
  }

  store.invoices[idx] = recalculated;
  writeFeesStore(store);
  return { invoice: recalculated, payment };
}

export function recordLedgerTransaction(payload: {
  tenantId: string;
  invoiceId?: string;
  studentId: string;
  studentName?: string;
  courseId?: string;
  feeHeadTitle?: string;
  category: PaymentCategory;
  status: TransactionStatus;
  amount: number;
  totalBilledAmount?: number;
  method: string;
  referenceNo?: string;
  date?: string;
  recordedBy?: string;
  notes?: string;
}): { invoice: FeeInvoiceRecord; payment: FeePaymentRecord; createdNewInvoice: boolean } {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const amount = Number(payload.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Transaction amount must be greater than zero.');
  }

  if (payload.invoiceId) {
    const res = recordFeePayment({
      tenantId: safeTenantId,
      invoiceId: payload.invoiceId,
      amount,
      category: payload.category,
      status: payload.status,
      method: payload.method,
      referenceNo: payload.referenceNo,
      recordedBy: payload.recordedBy,
      notes: payload.notes,
      date: payload.date,
    });
    return { ...res, createdNewInvoice: false };
  }

  if (!payload.studentId) {
    throw new Error('A student must be selected to log a ledger transaction.');
  }

  const billedAmount = Math.max(amount, Number(payload.totalBilledAmount || amount));
  const title = (payload.feeHeadTitle || `${payload.category.replace(/_/g, ' ')} Entry`).trim();
  const dueDate = payload.date || new Date().toISOString().split('T')[0];

  const [newInv] = createFeeInvoices({
    tenantId: safeTenantId,
    students: [{ id: payload.studentId, name: payload.studentName, courseId: payload.courseId }],
    courseId: payload.courseId,
    category: payload.category,
    feeHeadTitle: title,
    amount: billedAmount,
    dueDate,
    notes: payload.notes,
  });

  const paidRes = recordFeePayment({
    tenantId: safeTenantId,
    invoiceId: newInv.id,
    amount,
    category: payload.category,
    status: payload.status,
    method: payload.method,
    referenceNo: payload.referenceNo,
    recordedBy: payload.recordedBy,
    notes: payload.notes,
    date: payload.date,
  });

  return { ...paidRes, createdNewInvoice: true };
}

export function updateLedgerTransaction(payload: {
  tenantId: string;
  paymentId: string;
  category?: PaymentCategory;
  status?: TransactionStatus;
  amount?: number;
  method?: string;
  referenceNo?: string;
  date?: string;
  notes?: string;
  feeHeadTitle?: string;
}): { invoice: FeeInvoiceRecord; payment: FeePaymentRecord } {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';

  const invIndex = store.invoices.findIndex(
    (inv) => inv.tenantId === safeTenantId && (inv.payments || []).some((p) => p.id === payload.paymentId)
  );
  if (invIndex === -1) {
    throw new Error('Transaction record not found in this institution workspace.');
  }

  const inv = store.invoices[invIndex];
  const payIdx = inv.payments.findIndex((p) => p.id === payload.paymentId);
  const existingPay = inv.payments[payIdx];

  const nextAmount = payload.amount !== undefined ? Number(payload.amount) : existingPay.amount;
  if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
    throw new Error('Transaction amount must be positive.');
  }

  const nextStatus: TransactionStatus =
    payload.status === 'PAID' || payload.status === 'PARTIAL' || payload.status === 'PENDING'
      ? payload.status
      : existingPay.status || 'PAID';

  const updatedPayment: FeePaymentRecord = {
    ...existingPay,
    category: payload.category || existingPay.category || inv.category || 'TUITION',
    status: nextStatus,
    amount: nextAmount,
    method: payload.method || existingPay.method,
    referenceNo: payload.referenceNo !== undefined ? payload.referenceNo.trim() || undefined : existingPay.referenceNo,
    date: payload.date || existingPay.date,
    notes: payload.notes !== undefined ? payload.notes.trim() || undefined : existingPay.notes,
    feeHeadTitle: payload.feeHeadTitle ? payload.feeHeadTitle.trim() : existingPay.feeHeadTitle || inv.feeHeadTitle,
    updatedAt: new Date().toISOString().split('T')[0],
  };

  const nextPayments = inv.payments.map((p, i) => (i === payIdx ? updatedPayment : p));
  const nextInvoiceBase: FeeInvoiceRecord = {
    ...inv,
    category: payload.category || inv.category,
    feeHeadTitle: payload.feeHeadTitle ? payload.feeHeadTitle.trim() : inv.feeHeadTitle,
    amount: Math.max(inv.amount, nextAmount),
    payments: nextPayments,
  };
  const recalculated = recalculateInvoiceTotals(nextInvoiceBase);

  store.fines = store.fines.map((f) => {
    if (f.linkedInvoiceId !== recalculated.id || f.tenantId !== safeTenantId) return f;
    if (recalculated.status === 'PAID') return { ...f, status: 'PAID', updatedAt: new Date().toISOString().split('T')[0] };
    if (f.status === 'PAID') return { ...f, status: 'PENDING', updatedAt: new Date().toISOString().split('T')[0] };
    return f;
  });

  store.invoices[invIndex] = recalculated;
  writeFeesStore(store);
  return { invoice: recalculated, payment: updatedPayment };
}

export function updateFeeInvoice(payload: {
  tenantId: string;
  invoiceId: string;
  status?: FeeInvoiceRecord['status'];
  discountAmount?: number;
  dueDate?: string;
  notes?: string;
}): FeeInvoiceRecord {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const idx = store.invoices.findIndex((inv) => inv.id === payload.invoiceId && inv.tenantId === safeTenantId);
  if (idx === -1) {
    throw new Error('Invoice not found in this institution workspace.');
  }

  const current = store.invoices[idx];
  let nextAmount = current.amount;
  let nextDiscount = current.discountAmount || 0;

  if (payload.discountAmount !== undefined) {
    const newDiscount = Math.max(0, Number(payload.discountAmount));
    const delta = newDiscount - nextDiscount;
    nextAmount = Math.max(current.paidAmount, current.amount - delta);
    nextDiscount = newDiscount;
  }

  let nextStatus = payload.status || current.status;
  if (current.paidAmount >= nextAmount && nextAmount > 0) {
    nextStatus = 'PAID';
  }

  const updated: FeeInvoiceRecord = {
    ...current,
    amount: nextAmount,
    discountAmount: nextDiscount,
    dueDate: payload.dueDate || current.dueDate,
    status: nextStatus,
    notes: payload.notes !== undefined ? payload.notes : current.notes,
  };

  store.invoices[idx] = updated;
  writeFeesStore(store);
  return updated;
}

// =========================================================================
// CONDONATION POLICY & FINES WORKFLOWS
// =========================================================================

export function upsertCondonationPolicy(payload: {
  tenantId: string;
  title?: string;
  minRequiredAttendance: number;
  condonableMinAttendance: number;
  baseCondonationFee: number;
  perPercentShortageFine: number;
  lateFeePerDay: number;
  policySummary: string;
  policyDocumentId?: string;
  policyDocumentTitle?: string;
  updatedBy: string;
}): CondonationPolicyRecord {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const minReq = Math.min(100, Math.max(50, Number(payload.minRequiredAttendance || 75)));
  const condonMin = Math.min(minReq, Math.max(0, Number(payload.condonableMinAttendance ?? 65)));
  const baseFee = Math.max(0, Number(payload.baseCondonationFee || 0));
  const perPct = Math.max(0, Number(payload.perPercentShortageFine || 0));
  const lateDay = Math.max(0, Number(payload.lateFeePerDay || 0));

  const idx = store.condonationPolicies.findIndex((p) => p.tenantId === safeTenantId);
  const existing = idx !== -1 ? store.condonationPolicies[idx] : defaultPolicyForTenant(safeTenantId);

  const next: CondonationPolicyRecord = {
    ...existing,
    title: (payload.title || existing.title).trim(),
    minRequiredAttendance: minReq,
    condonableMinAttendance: condonMin,
    baseCondonationFee: baseFee,
    perPercentShortageFine: perPct,
    lateFeePerDay: lateDay,
    policySummary: (payload.policySummary || existing.policySummary).trim(),
    policyDocumentId: payload.policyDocumentId !== undefined ? payload.policyDocumentId : existing.policyDocumentId,
    policyDocumentTitle:
      payload.policyDocumentTitle !== undefined ? payload.policyDocumentTitle : existing.policyDocumentTitle,
    updatedBy: payload.updatedBy,
    updatedAt: new Date().toISOString().split('T')[0],
  };

  if (idx !== -1) {
    store.condonationPolicies[idx] = next;
  } else {
    store.condonationPolicies.unshift(next);
  }
  writeFeesStore(store);
  return next;
}

export function createFineRecord(payload: {
  tenantId: string;
  studentId: string;
  studentName: string;
  courseId?: string;
  category: FineCategory;
  reason: string;
  amount: number;
  dueDate?: string;
  issuedBy: string;
  issuedByRole: string;
}): { fine: FineRecord; invoice: FeeInvoiceRecord } {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const amount = Number(payload.amount);
  if (!payload.studentId || !payload.reason?.trim()) {
    throw new Error('Student and fine reason are required.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Fine amount must be greater than zero.');
  }

  const dueDate = payload.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
  const invoiceCategory: PaymentCategory =
    payload.category === 'LAB_DAMAGE'
      ? 'LAB_STUDIO'
      : payload.category === 'DISCIPLINARY'
      ? 'MISCELLANEOUS'
      : payload.category;

  const [linkedInvoice] = createFeeInvoices({
    tenantId: safeTenantId,
    students: [{ id: payload.studentId, name: payload.studentName, courseId: payload.courseId }],
    courseId: payload.courseId,
    category: invoiceCategory,
    feeHeadTitle: `${payload.category.replace(/_/g, ' ')}: ${payload.reason.trim()}`,
    amount,
    dueDate,
    notes: `Fine assessed by ${payload.issuedBy} (${payload.issuedByRole})`,
  });

  // Refresh store since createFeeInvoices wrote to disk
  const freshStore = readFeesStore();
  const fine: FineRecord = {
    id: `fine-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    tenantId: safeTenantId,
    studentId: payload.studentId,
    studentName: payload.studentName,
    courseId: payload.courseId || 'CAMPUS',
    category: payload.category,
    reason: payload.reason.trim(),
    amount,
    dueDate,
    status: 'PENDING',
    linkedInvoiceId: linkedInvoice.id,
    issuedBy: payload.issuedBy,
    issuedByRole: payload.issuedByRole,
    createdAt: new Date().toISOString().split('T')[0],
  };

  freshStore.fines.unshift(fine);
  writeFeesStore(freshStore);
  return { fine, invoice: linkedInvoice };
}

export function updateFineStatus(payload: {
  tenantId: string;
  fineId: string;
  status: 'PENDING' | 'PAID' | 'WAIVED';
  actorName: string;
}): { fine: FineRecord; invoice?: FeeInvoiceRecord } {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const idx = store.fines.findIndex((f) => f.id === payload.fineId && f.tenantId === safeTenantId);
  if (idx === -1) throw new Error('Fine record not found.');

  const current = store.fines[idx];
  const updatedFine: FineRecord = {
    ...current,
    status: payload.status,
    updatedAt: new Date().toISOString().split('T')[0],
  };
  store.fines[idx] = updatedFine;

  let updatedInvoice: FeeInvoiceRecord | undefined;
  if (current.linkedInvoiceId) {
    const invIdx = store.invoices.findIndex((i) => i.id === current.linkedInvoiceId && i.tenantId === safeTenantId);
    if (invIdx !== -1) {
      if (payload.status === 'WAIVED') {
        const inv = store.invoices[invIdx];
        updatedInvoice = {
          ...inv,
          discountAmount: inv.amount,
          amount: inv.paidAmount,
          status: 'PAID',
          notes: `${inv.notes ? `${inv.notes} · ` : ''}Waived by ${payload.actorName}`,
        };
        store.invoices[invIdx] = updatedInvoice;
      }
    }
  }

  writeFeesStore(store);
  return { fine: updatedFine, invoice: updatedInvoice };
}

export function submitCondonationRequest(payload: {
  tenantId: string;
  studentId: string;
  studentName: string;
  courseId?: string;
  currentAttendance: number;
  reason: string;
  supportingDocId?: string;
  supportingDocName?: string;
}): CondonationRequestRecord {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  if (!payload.studentId || !payload.reason?.trim()) {
    throw new Error('Student and explanation are required for a condonation petition.');
  }

  const today = new Date().toISOString().split('T')[0];
  const created: CondonationRequestRecord = {
    id: `cond-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    tenantId: safeTenantId,
    studentId: payload.studentId,
    studentName: payload.studentName,
    courseId: payload.courseId || 'CAMPUS',
    currentAttendance: Math.min(100, Math.max(0, Number(payload.currentAttendance || 0))),
    reason: payload.reason.trim(),
    supportingDocId: payload.supportingDocId,
    supportingDocName: payload.supportingDocName,
    status: 'PENDING_HOD',
    createdAt: today,
    updatedAt: today,
  };

  store.condonationRequests.unshift(created);
  writeFeesStore(store);
  return created;
}

export function reviewCondonationRequest(payload: {
  tenantId: string;
  requestId: string;
  reviewerName: string;
  reviewerRole: string;
  decision: 'HOD_RECOMMENDED' | 'APPROVED_WITH_FINE' | 'APPROVED_WAIVED' | 'REJECTED';
  remarks?: string;
  customFineAmount?: number;
}): { request: CondonationRequestRecord; fine?: FineRecord; invoice?: FeeInvoiceRecord } {
  const store = readFeesStore();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const idx = store.condonationRequests.findIndex((r) => r.id === payload.requestId && r.tenantId === safeTenantId);
  if (idx === -1) throw new Error('Condonation request not found.');

  const current = store.condonationRequests[idx];
  const today = new Date().toISOString().split('T')[0];
  const role = payload.reviewerRole.toUpperCase();

  if (role === 'HOD' && (payload.decision === 'APPROVED_WITH_FINE' || payload.decision === 'APPROVED_WAIVED')) {
    throw new Error('HOD can recommend or reject condonation; final fine assessment or waiver requires Principal / Admin / Finance approval.');
  }

  if (payload.decision === 'HOD_RECOMMENDED') {
    const next: CondonationRequestRecord = {
      ...current,
      status: 'HOD_RECOMMENDED',
      hodRemarks: payload.remarks?.trim() || 'Verified & Recommended by Department HOD',
      hodReviewedBy: payload.reviewerName,
      hodReviewedAt: today,
      updatedAt: today,
    };
    store.condonationRequests[idx] = next;
    writeFeesStore(store);
    return { request: next };
  }

  if (payload.decision === 'REJECTED') {
    const isHod = role === 'HOD';
    const next: CondonationRequestRecord = {
      ...current,
      status: 'REJECTED',
      ...(isHod
        ? {
            hodRemarks: payload.remarks?.trim() || 'Not recommended by HOD',
            hodReviewedBy: payload.reviewerName,
            hodReviewedAt: today,
          }
        : {
            finalRemarks: payload.remarks?.trim() || 'Condonation petition rejected',
            finalReviewedBy: payload.reviewerName,
            finalReviewedAt: today,
          }),
      updatedAt: today,
    };
    store.condonationRequests[idx] = next;
    writeFeesStore(store);
    return { request: next };
  }

  if (payload.decision === 'APPROVED_WAIVED') {
    const next: CondonationRequestRecord = {
      ...current,
      status: 'APPROVED_WAIVED',
      finalRemarks: payload.remarks?.trim() || 'Condonation Approved (Fee Waived on Medical/Academic Grounds)',
      finalReviewedBy: payload.reviewerName,
      finalReviewedAt: today,
      assessedFineAmount: 0,
      updatedAt: today,
    };
    store.condonationRequests[idx] = next;
    writeFeesStore(store);
    return { request: next };
  }

  // APPROVED_WITH_FINE -> Compute fine based on policy or custom override and spawn invoice
  const policy = store.condonationPolicies.find((p) => p.tenantId === safeTenantId) || defaultPolicyForTenant(safeTenantId);
  const shortagePct = Math.max(0, policy.minRequiredAttendance - current.currentAttendance);
  const computedFine = Math.max(
    100,
    Math.round(
      payload.customFineAmount !== undefined && payload.customFineAmount > 0
        ? payload.customFineAmount
        : policy.baseCondonationFee + shortagePct * policy.perPercentShortageFine
    )
  );

  const fineRes = createFineRecord({
    tenantId: safeTenantId,
    studentId: current.studentId,
    studentName: current.studentName,
    courseId: current.courseId,
    category: 'CONDONATION_FEE',
    reason: `Attendance Condonation (${current.currentAttendance}% attendance vs ${policy.minRequiredAttendance}% required)`,
    amount: computedFine,
    issuedBy: payload.reviewerName,
    issuedByRole: role,
  });

  const refreshed = readFeesStore();
  const updatedIdx = refreshed.condonationRequests.findIndex(
    (r) => r.id === payload.requestId && r.tenantId === safeTenantId
  );
  const finalReq: CondonationRequestRecord = {
    ...current,
    status: 'APPROVED_WITH_FINE',
    finalRemarks:
      payload.remarks?.trim() ||
      `Approved with Condonation Fee of ₹${computedFine.toLocaleString('en-IN')}. Invoice issued.`,
    finalReviewedBy: payload.reviewerName,
    finalReviewedAt: today,
    assessedFineAmount: computedFine,
    linkedInvoiceId: fineRes.invoice.id,
    linkedFineId: fineRes.fine.id,
    updatedAt: today,
  };
  if (updatedIdx !== -1) {
    refreshed.condonationRequests[updatedIdx] = finalReq;
    writeFeesStore(refreshed);
  }
  return { request: finalReq, fine: fineRes.fine, invoice: fineRes.invoice };
}

// =========================================================================
// SECURE EDUCATIONAL & POLICY PDF DOCUMENT UPLOAD / DOWNLOAD
// =========================================================================

export function savePdfDocument(payload: {
  tenantId: string;
  title: string;
  category: FeeDocumentCategory;
  courseId?: string;
  courseName?: string;
  department?: string;
  description?: string;
  fileName: string;
  dataUrl: string;
  uploadedBy: string;
  uploadedByRole: string;
  uploadedByUserId?: string;
}): FeeDocumentRecord {
  ensureStorageDirs();
  const safeTenantId = payload.tenantId || 'ten-swanaya-academy';
  const title = (payload.title || '').trim();
  if (!title) {
    throw new Error('Document title is required.');
  }

  const rawData = (payload.dataUrl || '').trim();
  if (!rawData) {
    throw new Error('Please attach a valid PDF document.');
  }

  let base64Part = rawData;
  if (rawData.startsWith('data:')) {
    const match = /^data:application\/pdf(?:;[^,]*)?;base64,(.+)$/i.exec(rawData);
    if (!match) {
      throw new Error('Security validation failed: Only genuine application/pdf files are allowed.');
    }
    base64Part = match[1];
  }

  const buffer = Buffer.from(base64Part, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_PDF_BYTES) {
    throw new Error(`PDF file size must be between 1 byte and 5 MB.`);
  }

  // Strict %PDF- magic header verification to prevent XSS / executable spoofing
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new Error('Security validation failed: Uploaded file does not have a valid %PDF- signature.');
  }

  const safeId = `doc-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const storedFileName = `${safeId}.pdf`;
  const targetPath = path.resolve(DOCS_DIR, storedFileName);

  // Path traversal defense check
  if (!targetPath.startsWith(DOCS_DIR + path.sep)) {
    throw new Error('Invalid document storage path.');
  }

  fs.writeFileSync(targetPath, buffer);

  const sanitizedDisplayName =
    (payload.fileName || `${title}.pdf`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.+$/, '')
      .slice(0, 80) + (payload.fileName?.toLowerCase().endsWith('.pdf') ? '' : '.pdf');

  const store = readFeesStore();
  const record: FeeDocumentRecord = {
    id: safeId,
    tenantId: safeTenantId,
    title,
    category: payload.category,
    courseId: payload.courseId || undefined,
    courseName: payload.courseName || undefined,
    department: payload.department || undefined,
    description: payload.description?.trim() || undefined,
    fileName: sanitizedDisplayName,
    storedFileName,
    fileSizeBytes: buffer.length,
    mimeType: 'application/pdf',
    uploadedBy: payload.uploadedBy,
    uploadedByRole: payload.uploadedByRole,
    uploadedByUserId: payload.uploadedByUserId,
    createdAt: new Date().toISOString().split('T')[0],
  };

  store.documents.unshift(record);

  // Auto-link latest Condonation Policy PDF to active policy
  if (payload.category === 'CONDONATION_POLICY_PDF') {
    const polIdx = store.condonationPolicies.findIndex((p) => p.tenantId === safeTenantId);
    if (polIdx !== -1) {
      store.condonationPolicies[polIdx] = {
        ...store.condonationPolicies[polIdx],
        policyDocumentId: record.id,
        policyDocumentTitle: record.title,
        updatedBy: payload.uploadedBy,
        updatedAt: record.createdAt,
      };
    }
  }

  writeFeesStore(store);
  return record;
}

export function getPdfDocumentForDownload(
  tenantId: string,
  docId: string
): { record: FeeDocumentRecord; absolutePath: string } | null {
  const store = readFeesStore();
  const safeTenantId = tenantId || 'ten-swanaya-academy';
  const record = store.documents.find((d) => d.id === docId && d.tenantId === safeTenantId);
  if (!record) return null;

  const resolved = path.resolve(DOCS_DIR, record.storedFileName);
  if (!resolved.startsWith(DOCS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return null;
  }
  return { record, absolutePath: resolved };
}

export function deletePdfDocument(tenantId: string, docId: string): boolean {
  const store = readFeesStore();
  const safeTenantId = tenantId || 'ten-swanaya-academy';
  const idx = store.documents.findIndex((d) => d.id === docId && d.tenantId === safeTenantId);
  if (idx === -1) return false;

  const [removed] = store.documents.splice(idx, 1);
  const resolved = path.resolve(DOCS_DIR, removed.storedFileName);
  if (resolved.startsWith(DOCS_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore disk cleanup hiccup
    }
  }
  writeFeesStore(store);
  return true;
}

const FEE_SANDBOX_TENANTS = new Set(['ten-early-college', 'ten-early-academy', 'ten-demo-sandbox']);

export function resetSandboxFeesWorkspace(tenantId?: string): void {
  const targetIds = tenantId
    ? FEE_SANDBOX_TENANTS.has(tenantId)
      ? [tenantId]
      : []
    : Array.from(FEE_SANDBOX_TENANTS);

  if (tenantId && targetIds.length === 0) {
    throw new Error('Forbidden: Fees workspace reset is strictly limited to isolated demo/early-access sandboxes.');
  }

  const store = readFeesStore();
  const removeSet = new Set(targetIds);

  // Remove any sandbox PDFs on disk safely
  store.documents
    .filter((d) => removeSet.has(d.tenantId))
    .forEach((doc) => {
      const resolved = path.resolve(DOCS_DIR, doc.storedFileName);
      if (resolved.startsWith(DOCS_DIR + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          // ignore cleanup hiccup
        }
      }
    });

  store.feeStructures = store.feeStructures.filter((s) => !removeSet.has(s.tenantId));
  store.invoices = store.invoices.filter((i) => !removeSet.has(i.tenantId));
  store.condonationPolicies = store.condonationPolicies.filter((p) => !removeSet.has(p.tenantId));
  store.fines = store.fines.filter((f) => !removeSet.has(f.tenantId));
  store.condonationRequests = store.condonationRequests.filter((r) => !removeSet.has(r.tenantId));
  store.documents = store.documents.filter((d) => !removeSet.has(d.tenantId));

  writeFeesStore(store);

  // Re-seed default structures & sample ledger entries cleanly for each reset sandbox
  targetIds.forEach((id) => {
    getTenantFeesOverview(id);
  });
}

