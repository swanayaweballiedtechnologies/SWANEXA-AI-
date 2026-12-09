/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Calendar,
  Receipt,
  Printer,
  Bell,
  Trash2,
  AlertTriangle,
  Wallet,
  CreditCard,
  Layers,
  X,
  Copy,
  Check,
  Edit3,
  FileText,
  UploadCloud,
  Download,
  Scale,
  Gavel,
  Eye,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import {
  SwanayaDatabase,
  Student,
  Invoice,
  Course,
  Batch,
  FeeStructure,
  Notification,
  CondonationPolicy,
  FineRecord,
  CondonationRequest,
  FeeDocument,
  PaymentCategory,
  TransactionStatus,
  FineCategory,
  FeeDocumentCategory,
} from '../db/mockDb';
import type { Tenant } from '../types/saas';
import { getAuthToken } from '../utils/authSession';
import {
  PAYMENT_CATEGORY_OPTIONS,
  FINE_CATEGORY_OPTIONS,
  DOCUMENT_CATEGORY_LABELS,
  formatCategoryLabel,
  getTransactionStatusBadgeClass,
  readPdfFileAsDataUrl,
  fetchAuthenticatedPdfPreview,
  type PdfPreviewState,
} from '../utils/feeDocuments';

interface FinancePortalProps {
  currentUser: any;
  activeTenant?: Tenant | null;
  institutionName?: string;
  onRefreshAllData: () => void;
}

type FinanceTab =
  | 'invoices'
  | 'transactions'
  | 'structures'
  | 'defaulters'
  | 'condonation'
  | 'documents';

interface LedgerTransactionRow {
  paymentId: string;
  invoiceId: string;
  studentId: string;
  receiptNo: string;
  date: string;
  amount: number;
  method: string;
  category: PaymentCategory;
  status: TransactionStatus;
  referenceNo?: string;
  notes?: string;
  recordedBy: string;
  invoiceNo: string;
  feeHeadTitle: string;
  studentName: string;
  studentRegNo: string;
  courseName: string;
  invoiceTotal: number;
  totalPaidAfter: number;
  balanceRemaining: number;
}

const FEE_MANAGER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'FINANCE']);
const EDU_PDF_UPLOADER_ROLES = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'ADMIN',
  'FINANCE',
  'HOD',
  'INSTRUCTOR',
  'TRAINER',
  'ACADEMIC_ADMIN',
]);

function buildDefaultPolicy(tenantId: string): CondonationPolicy {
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

export default function FinancePortal({
  currentUser,
  activeTenant,
  institutionName,
  onRefreshAllData,
}: FinancePortalProps) {
  const tenantId = activeTenant?.id || SwanayaDatabase.getActiveTenant()?.id || 'ten-swanaya-academy';
  const campusLabel = institutionName || activeTenant?.institutionName || 'Swanaya Media Academy';
  const userRole = String(currentUser?.role || 'FINANCE').toUpperCase();
  const canManageFees = FEE_MANAGER_ROLES.has(userRole);
  const canUploadEduPdf = EDU_PDF_UPLOADER_ROLES.has(userRole);
  const isHod = userRole === 'HOD';

  const [activeTab, setActiveTab] = useState<FinanceTab>('transactions');
  const [students, setStudents] = useState<Student[]>(() => SwanayaDatabase.get<Student[]>('students') || []);
  const [invoices, setInvoices] = useState<Invoice[]>(() => SwanayaDatabase.get<Invoice[]>('invoices') || []);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>(
    () => SwanayaDatabase.get<FeeStructure[]>('feeStructures') || []
  );
  const [condonationPolicy, setCondonationPolicy] = useState<CondonationPolicy>(() => {
    const stored = SwanayaDatabase.get<CondonationPolicy[]>('condonationPolicies') || [];
    return stored.find((p) => p.tenantId === tenantId) || buildDefaultPolicy(tenantId);
  });
  const [fines, setFines] = useState<FineRecord[]>(() => SwanayaDatabase.get<FineRecord[]>('fines') || []);
  const [condonationRequests, setCondonationRequests] = useState<CondonationRequest[]>(
    () => SwanayaDatabase.get<CondonationRequest[]>('condonationRequests') || []
  );
  const [documents, setDocuments] = useState<FeeDocument[]>(
    () => SwanayaDatabase.get<FeeDocument[]>('feeDocuments') || []
  );

  const [courses] = useState<Course[]>(() => SwanayaDatabase.get<Course[]>('courses') || []);
  const [batches] = useState<Batch[]>(() => SwanayaDatabase.get<Batch[]>('batches') || []);

  // Filters & Feedback
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerCategoryFilter, setLedgerCategoryFilter] = useState<string>('ALL');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<string>('ALL');
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('ALL');
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loadingSync, setLoadingSync] = useState(false);

  // Modals
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [isStructureModalOpen, setIsStructureModalOpen] = useState(false);
  const [isRecordTxModalOpen, setIsRecordTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<LedgerTransactionRow | null>(null);
  const [receiptModalData, setReceiptModalData] = useState<LedgerTransactionRow | null>(null);
  const [copiedReceiptNo, setCopiedReceiptNo] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewState | null>(null);

  // Condonation & Fine Modals
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [isFineModalOpen, setIsFineModalOpen] = useState(false);
  const [reviewingPetition, setReviewingPetition] = useState<CondonationRequest | null>(null);

  // Generate Invoice Form
  const [billingMode, setBillingMode] = useState<'SINGLE' | 'BATCH'>('SINGLE');
  const [targetStudentId, setTargetStudentId] = useState<string>(students[0]?.id || '');
  const [targetBatchId, setTargetBatchId] = useState<string>(batches[0]?.id || '');
  const [selectedFeeHeadId, setSelectedFeeHeadId] = useState<string>('CUSTOM');
  const [invoiceHeadTitle, setInvoiceHeadTitle] = useState('Semester Tuition Installment');
  const [invoiceCategory, setInvoiceCategory] = useState<PaymentCategory>('TUITION');
  const [invoiceGrossAmount, setInvoiceGrossAmount] = useState<number>(45000);
  const [invoiceDiscount, setInvoiceDiscount] = useState<number>(0);
  const [invoiceDueDate, setInvoiceDueDate] = useState<string>(() =>
    new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0]
  );
  const [invoiceNotes, setInvoiceNotes] = useState('');

  // Collect Payment Form (Quick Invoice Collection)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState('UPI / GPay / PhonePe');
  const [paymentRefNo, setPaymentRefNo] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Record / Categorize Ledger Transaction Form
  const [txStudentId, setTxStudentId] = useState<string>(students[0]?.id || '');
  const [txLinkInvoiceId, setTxLinkInvoiceId] = useState<string>('NEW_ENTRY');
  const [txCategory, setTxCategory] = useState<PaymentCategory>('TUITION');
  const [txStatus, setTxStatus] = useState<TransactionStatus>('PAID');
  const [txFeeTitle, setTxFeeTitle] = useState('Semester Tuition Payment');
  const [txAmount, setTxAmount] = useState<number>(15000);
  const [txTotalBilled, setTxTotalBilled] = useState<number>(15000);
  const [txMethod, setTxMethod] = useState('UPI / GPay / PhonePe');
  const [txRefNo, setTxRefNo] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [txNotes, setTxNotes] = useState('');

  // Edit Transaction Form
  const [editTxCategory, setEditTxCategory] = useState<PaymentCategory>('TUITION');
  const [editTxStatus, setEditTxStatus] = useState<TransactionStatus>('PAID');
  const [editTxAmount, setEditTxAmount] = useState<number>(0);
  const [editTxMethod, setEditTxMethod] = useState('UPI / GPay / PhonePe');
  const [editTxRefNo, setEditTxRefNo] = useState('');
  const [editTxDate, setEditTxDate] = useState('');
  const [editTxTitle, setEditTxTitle] = useState('');
  const [editTxNotes, setEditTxNotes] = useState('');

  // Discount / Status Adjustment Form
  const [adjustInvoiceId, setAdjustInvoiceId] = useState<string>('');
  const [adjustDiscount, setAdjustDiscount] = useState<number>(0);
  const [adjustStatus, setAdjustStatus] = useState<Invoice['status']>('PENDING');
  const [adjustDueDate, setAdjustDueDate] = useState<string>('');

  // Fee Structure Form
  const [structTitle, setStructTitle] = useState('');
  const [structCategory, setStructCategory] = useState<FeeStructure['category']>('TUITION');
  const [structAmount, setStructAmount] = useState<number>(25000);
  const [structFrequency, setStructFrequency] = useState<FeeStructure['frequency']>('SEMESTER');
  const [structCourseId, setStructCourseId] = useState<string>('');
  const [structDueDate, setStructDueDate] = useState<string>(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );

  // Condonation Policy Form
  const [policyForm, setPolicyForm] = useState<CondonationPolicy>(condonationPolicy);

  // Fine Issuance Form
  const [fineStudentId, setFineStudentId] = useState<string>(students[0]?.id || '');
  const [fineCategory, setFineCategory] = useState<FineCategory>('ATTENDANCE_FINE');
  const [fineReason, setFineReason] = useState('Attendance Shortage Below 75% Threshold');
  const [fineAmount, setFineAmount] = useState<number>(1500);
  const [fineDueDate, setFineDueDate] = useState<string>(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  );

  // Review Petition Form
  const [reviewDecision, setReviewDecision] = useState<
    'HOD_RECOMMENDED' | 'APPROVED_WITH_FINE' | 'APPROVED_WAIVED' | 'REJECTED'
  >('APPROVED_WITH_FINE');
  const [reviewCustomFine, setReviewCustomFine] = useState<number>(1500);
  const [reviewRemarks, setReviewRemarks] = useState('');

  // Document PDF Upload Form
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<FeeDocumentCategory>(
    canManageFees ? 'CONDONATION_POLICY_PDF' : 'EDUCATIONAL_PDF'
  );
  const [docCourseId, setDocCourseId] = useState('');
  const [docDescription, setDocDescription] = useState('');
  const [docSelectedFile, setDocSelectedFile] = useState<{
    dataUrl: string;
    fileName: string;
    sizeBytes: number;
  } | null>(null);
  const [docUploading, setDocUploading] = useState(false);

  const recalculateInvoiceLocal = (inv: Invoice): Invoice => {
    const settled = (inv.payments || []).reduce((acc, p) => {
      const st: TransactionStatus = p.status || 'PAID';
      return st === 'PAID' || st === 'PARTIAL' ? acc + Number(p.amount || 0) : acc;
    }, 0);
    let nextStatus: Invoice['status'] = inv.status;
    if (settled >= inv.amount && inv.amount > 0) nextStatus = 'PAID';
    else if (settled > 0) nextStatus = 'PARTIAL';
    else if (inv.status === 'PAID' || inv.status === 'PARTIAL') nextStatus = 'PENDING';
    return { ...inv, paidAmount: settled, status: nextStatus };
  };

  // Sync student outstanding balances based on live invoices
  const syncStudentsWithInvoices = (nextInvoices: Invoice[], baseStudents?: Student[]) => {
    const currentStudents = baseStudents || SwanayaDatabase.get<Student[]>('students') || [];
    const updatedStudents = currentStudents.map((st) => {
      const studentInvs = nextInvoices.filter((inv) => inv.studentId === st.id);
      if (studentInvs.length === 0) return st;
      const outstanding = studentInvs.reduce(
        (acc, inv) => acc + Math.max(0, inv.amount - inv.paidAmount),
        0
      );
      return { ...st, outstandingBalance: outstanding };
    });
    SwanayaDatabase.set('students', updatedStudents);
    setStudents(updatedStudents);
  };

  // Load persistent fees, transactions, condonation & documents overview from backend
  useEffect(() => {
    let active = true;
    const fetchFeesOverview = async () => {
      setLoadingSync(true);
      try {
        const token = getAuthToken();
        const isDemo = Boolean(
          currentUser?.isDemo ||
            tenantId === 'ten-demo-sandbox' ||
            tenantId === 'ten-early-college' ||
            tenantId === 'ten-early-academy'
        );
        const res = await fetch(
          `/api/fees/overview?tenantId=${encodeURIComponent(tenantId)}${isDemo ? '&environment=DEMO' : ''}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !data.ok) return;

        const serverStructures: FeeStructure[] = Array.isArray(data.feeStructures) ? data.feeStructures : [];
        const serverInvoices: Invoice[] = Array.isArray(data.invoices) ? data.invoices : [];
        const localInvoices: Invoice[] = SwanayaDatabase.get<Invoice[]>('invoices') || [];

        const mergedInvoiceMap = new Map<string, Invoice>();
        localInvoices.forEach((inv) => mergedInvoiceMap.set(inv.id, inv));
        serverInvoices.forEach((inv) => mergedInvoiceMap.set(inv.id, inv));
        const mergedInvoices = Array.from(mergedInvoiceMap.values());

        if (serverStructures.length > 0) {
          SwanayaDatabase.set('feeStructures', serverStructures);
          setFeeStructures(serverStructures);
        }
        if (mergedInvoices.length > 0) {
          SwanayaDatabase.set('invoices', mergedInvoices);
          setInvoices(mergedInvoices);
          syncStudentsWithInvoices(mergedInvoices);
        }
        if (data.condonationPolicy) {
          setCondonationPolicy(data.condonationPolicy);
          setPolicyForm(data.condonationPolicy);
          SwanayaDatabase.set('condonationPolicies', [data.condonationPolicy]);
        }
        if (Array.isArray(data.fines)) {
          setFines(data.fines);
          SwanayaDatabase.set('fines', data.fines);
        }
        if (Array.isArray(data.condonationRequests)) {
          setCondonationRequests(data.condonationRequests);
          SwanayaDatabase.set('condonationRequests', data.condonationRequests);
        }
        if (Array.isArray(data.documents)) {
          setDocuments(data.documents);
          SwanayaDatabase.set('feeDocuments', data.documents);
        }
      } catch (err) {
        console.warn('Fees overview sync note:', err);
      } finally {
        if (active) setLoadingSync(false);
      }
    };
    fetchFeesOverview();
    return () => {
      active = false;
    };
  }, [tenantId]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setActionMessage({ type, text });
    setTimeout(() => {
      setActionMessage((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // Metrics Calculation
  const metrics = useMemo(() => {
    const totalBilled = invoices.reduce((sum, inv) => sum + inv.amount, 0);
    const totalCollected = invoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
    const totalOutstanding = Math.max(0, totalBilled - totalCollected);
    const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
    const overdueCount = invoices.filter(
      (i) => i.status === 'OVERDUE' || (i.status !== 'PAID' && i.dueDate < new Date().toISOString().split('T')[0])
    ).length;
    return { totalBilled, totalCollected, totalOutstanding, collectionRate, overdueCount };
  }, [invoices]);

  // Flatten Transactions Ledger
  const ledgerRows = useMemo(() => {
    const rows: LedgerTransactionRow[] = [];
    invoices.forEach((inv) => {
      const student = students.find((s) => s.id === inv.studentId);
      const course = courses.find((c) => c.id === inv.courseId);
      const invBalance = Math.max(0, inv.amount - inv.paidAmount);
      (inv.payments || []).forEach((p) => {
        rows.push({
          paymentId: p.id,
          invoiceId: inv.id,
          studentId: inv.studentId,
          receiptNo: p.receiptNo,
          date: p.date,
          amount: p.amount,
          method: p.method,
          category: (p.category || inv.category || 'TUITION') as PaymentCategory,
          status: (p.status || 'PAID') as TransactionStatus,
          referenceNo: p.referenceNo,
          notes: p.notes,
          recordedBy: p.recordedBy || 'Finance Desk',
          invoiceNo: inv.invoiceNo || inv.id,
          feeHeadTitle: p.feeHeadTitle || inv.feeHeadTitle || course?.name || 'Academic Fee',
          studentName: student?.name || inv.studentName || p.studentName || inv.studentId,
          studentRegNo: student?.studentId || inv.studentId,
          courseName: course ? `${course.code} · ${course.name}` : 'Institutional Program',
          invoiceTotal: inv.amount,
          totalPaidAfter: inv.paidAmount,
          balanceRemaining: invBalance,
        });
      });
    });
    return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [invoices, students, courses]);

  const filteredLedgerRows = useMemo(() => {
    return ledgerRows.filter((row) => {
      const matchesSearch =
        !ledgerSearch.trim() ||
        row.receiptNo.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        row.studentName.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        row.invoiceNo.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        row.feeHeadTitle.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        (row.referenceNo || '').toLowerCase().includes(ledgerSearch.toLowerCase());
      const matchesCategory = ledgerCategoryFilter === 'ALL' || row.category === ledgerCategoryFilter;
      const matchesStatus = ledgerStatusFilter === 'ALL' || row.status === ledgerStatusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [ledgerRows, ledgerSearch, ledgerCategoryFilter, ledgerStatusFilter]);

  const ledgerStatusTotals = useMemo(() => {
    let paid = 0;
    let partial = 0;
    let pending = 0;
    ledgerRows.forEach((r) => {
      if (r.status === 'PAID') paid += r.amount;
      else if (r.status === 'PARTIAL') partial += r.amount;
      else pending += r.amount;
    });
    return { paid, partial, pending };
  }, [ledgerRows]);

  // Defaulters List
  const defaulterRows = useMemo(() => {
    const byStudent = new Map<
      string,
      {
        student: Student | undefined;
        studentName: string;
        studentId: string;
        courseCode: string;
        pendingCount: number;
        totalDue: number;
        earliestDue: string;
        firstUnpaidInvoiceId: string;
      }
    >();

    invoices.forEach((inv) => {
      const due = Math.max(0, inv.amount - inv.paidAmount);
      if (due <= 0) return;
      const st = students.find((s) => s.id === inv.studentId);
      const crs = courses.find((c) => c.id === inv.courseId);
      const existing = byStudent.get(inv.studentId);
      if (existing) {
        existing.pendingCount += 1;
        existing.totalDue += due;
        if (inv.dueDate < existing.earliestDue) {
          existing.earliestDue = inv.dueDate;
          existing.firstUnpaidInvoiceId = inv.id;
        }
      } else {
        byStudent.set(inv.studentId, {
          student: st,
          studentName: st?.name || inv.studentName || inv.studentId,
          studentId: inv.studentId,
          courseCode: crs?.code || 'CAMPUS',
          pendingCount: 1,
          totalDue: due,
          earliestDue: inv.dueDate,
          firstUnpaidInvoiceId: inv.id,
        });
      }
    });
    return Array.from(byStudent.values()).sort((a, b) => b.totalDue - a.totalDue);
  }, [invoices, students, courses]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const st = students.find((s) => s.id === inv.studentId);
      const matchesSearch =
        !searchQuery.trim() ||
        (st?.name || inv.studentName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (inv.invoiceNo || inv.id).toLowerCase().includes(searchQuery.toLowerCase()) ||
        (inv.feeHeadTitle || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'ALL' || inv.status === statusFilter;
      const matchesCourse = courseFilter === 'ALL' || inv.courseId === courseFilter;
      return matchesSearch && matchesStatus && matchesCourse;
    });
  }, [invoices, students, searchQuery, statusFilter, courseFilter]);

  const filteredDocuments = useMemo(() => {
    return documents.filter((d) => docCategoryFilter === 'ALL' || d.category === docCategoryFilter);
  }, [documents, docCategoryFilter]);

  // Select Fee Head handler inside Generate Invoice Modal
  const handleSelectFeeHead = (headId: string) => {
    setSelectedFeeHeadId(headId);
    if (headId !== 'CUSTOM') {
      const head = feeStructures.find((f) => f.id === headId);
      if (head) {
        setInvoiceHeadTitle(head.title);
        setInvoiceGrossAmount(head.amount);
        if (head.category !== 'OTHER') {
          setInvoiceCategory(head.category as PaymentCategory);
        }
        if (head.dueDate) setInvoiceDueDate(head.dueDate);
      }
    }
  };

  // Generate Single or Batch Invoices
  const handleGenerateInvoices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees) return;

    const selectedStudents =
      billingMode === 'SINGLE'
        ? students.filter((s) => s.id === targetStudentId)
        : students.filter((s) => s.batchId === targetBatchId && s.status !== 'INACTIVE');

    if (selectedStudents.length === 0) {
      showNotice('error', 'No active students matched the selected billing target.');
      return;
    }

    const token = getAuthToken();
    const netAmount = Math.max(1, Number(invoiceGrossAmount) - Math.max(0, Number(invoiceDiscount)));
    let createdInvoices: Invoice[] = [];

    if (token) {
      try {
        const res = await fetch('/api/fees/invoices', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            students: selectedStudents.map((s) => ({ id: s.id, name: s.name, courseId: s.courseId })),
            category: invoiceCategory,
            feeHeadTitle: invoiceHeadTitle,
            amount: Number(invoiceGrossAmount),
            discountAmount: Number(invoiceDiscount) || 0,
            dueDate: invoiceDueDate,
            notes: invoiceNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Failed to issue invoices.');
        }
        createdInvoices = data.invoices;
      } catch (err: any) {
        showNotice('error', err?.message || 'Could not generate invoice.');
        return;
      }
    } else {
      createdInvoices = selectedStudents.map((s, idx) => ({
        id: `inv-${Date.now()}-${idx}`,
        tenantId,
        invoiceNo: `SWAN-INV-${Date.now().toString(36).toUpperCase()}-${idx + 1}`,
        studentId: s.id,
        studentName: s.name,
        courseId: s.courseId,
        category: invoiceCategory,
        feeHeadTitle: invoiceHeadTitle.trim(),
        amount: netAmount,
        discountAmount: Number(invoiceDiscount) || 0,
        dueDate: invoiceDueDate,
        status: 'PENDING',
        paidAmount: 0,
        notes: invoiceNotes.trim() || undefined,
        createdAt: new Date().toISOString().split('T')[0],
        payments: [],
      }));
    }

    const updatedInvoices = [...createdInvoices, ...invoices];
    SwanayaDatabase.set('invoices', updatedInvoices);
    setInvoices(updatedInvoices);
    syncStudentsWithInvoices(updatedInvoices);
    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'FEE_INVOICE_ISSUED',
      `Issued ${createdInvoices.length} invoice(s) for "${invoiceHeadTitle}" (₹${netAmount.toLocaleString('en-IN')})`
    );

    setIsGenerateModalOpen(false);
    setInvoiceNotes('');
    setInvoiceDiscount(0);
    showNotice('success', `Generated ${createdInvoices.length} official fee invoice(s).`);
    onRefreshAllData();
  };

  // Open Payment Modal prefilled
  const openCollectModalFor = (inv: Invoice) => {
    const remaining = Math.max(0, inv.amount - inv.paidAmount);
    setSelectedInvoiceId(inv.id);
    setPaymentAmount(remaining);
    setPaymentRefNo(`TXN${Math.floor(100000 + Math.random() * 900000)}`);
    setPaymentNotes('');
    setIsPaymentModalOpen(true);
  };

  // Record Payment (Quick Invoice Collect)
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetInvoice = invoices.find((inv) => inv.id === selectedInvoiceId);
    if (!targetInvoice) return;

    const remaining = Math.max(0, targetInvoice.amount - targetInvoice.paidAmount);
    const amt = Number(paymentAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'Enter a valid positive payment amount.');
      return;
    }
    if (remaining > 0 && amt > remaining) {
      showNotice('error', `Amount cannot exceed balance ₹${remaining.toLocaleString('en-IN')}.`);
      return;
    }

    const txStat: TransactionStatus = amt >= remaining ? 'PAID' : 'PARTIAL';
    const token = getAuthToken();
    let updatedInvoice: Invoice | null = null;
    let newReceiptNo = `SWAN-REC-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    let newPayId = `pay-${Date.now()}`;

    if (token) {
      try {
        const res = await fetch(`/api/fees/invoices/${targetInvoice.id}/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            amount: amt,
            category: targetInvoice.category || 'TUITION',
            status: txStat,
            method: paymentMethod,
            referenceNo: paymentRefNo,
            notes: paymentNotes,
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          updatedInvoice = data.invoice;
          newReceiptNo = data.payment.receiptNo;
          newPayId = data.payment.id;
        } else if (res.status !== 404) {
          throw new Error(data.error || 'Payment rejected.');
        }
      } catch (err: any) {
        showNotice('error', err?.message || 'Error recording payment.');
        return;
      }
    }

    if (!updatedInvoice) {
      updatedInvoice = recalculateInvoiceLocal({
        ...targetInvoice,
        payments: [
          ...(targetInvoice.payments || []),
          {
            id: newPayId,
            invoiceId: targetInvoice.id,
            studentId: targetInvoice.studentId,
            studentName: targetInvoice.studentName,
            courseId: targetInvoice.courseId,
            feeHeadTitle: targetInvoice.feeHeadTitle,
            category: targetInvoice.category || 'TUITION',
            status: txStat,
            amount: amt,
            date: new Date().toISOString().split('T')[0],
            method: paymentMethod,
            receiptNo: newReceiptNo,
            referenceNo: paymentRefNo || undefined,
            recordedBy: currentUser?.name || 'Finance Desk',
            notes: paymentNotes || undefined,
          },
        ],
      });
    }

    const updatedInvoices = invoices.map((inv) => (inv.id === targetInvoice.id ? updatedInvoice! : inv));
    SwanayaDatabase.set('invoices', updatedInvoices);
    setInvoices(updatedInvoices);
    syncStudentsWithInvoices(updatedInvoices);

    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'FEE_PAYMENT_COLLECTED',
      `Receipt ${newReceiptNo} · ₹${amt.toLocaleString('en-IN')} (${paymentMethod}) for ${targetInvoice.invoiceNo || targetInvoice.id}`
    );

    const st = students.find((s) => s.id === targetInvoice.studentId);
    const crs = courses.find((c) => c.id === targetInvoice.courseId);
    setIsPaymentModalOpen(false);
    setReceiptModalData({
      paymentId: newPayId,
      invoiceId: updatedInvoice.id,
      studentId: updatedInvoice.studentId,
      receiptNo: newReceiptNo,
      date: new Date().toISOString().split('T')[0],
      amount: amt,
      method: paymentMethod,
      category: (updatedInvoice.category || 'TUITION') as PaymentCategory,
      status: txStat,
      referenceNo: paymentRefNo || undefined,
      notes: paymentNotes || undefined,
      recordedBy: currentUser?.name || 'Finance Desk',
      invoiceNo: updatedInvoice.invoiceNo || updatedInvoice.id,
      feeHeadTitle: updatedInvoice.feeHeadTitle || crs?.name || 'Academic Fee',
      studentName: st?.name || updatedInvoice.studentName || updatedInvoice.studentId,
      studentRegNo: st?.studentId || updatedInvoice.studentId,
      courseName: crs ? `${crs.code} · ${crs.name}` : 'Institutional Program',
      invoiceTotal: updatedInvoice.amount,
      totalPaidAfter: updatedInvoice.paidAmount,
      balanceRemaining: Math.max(0, updatedInvoice.amount - updatedInvoice.paidAmount),
    });
    showNotice('success', `Payment ₹${amt.toLocaleString('en-IN')} collected · Receipt ${newReceiptNo} issued.`);
    onRefreshAllData();
  };

  // Transactions Ledger: Record Categorized Transaction (Pending / Paid / Partial)
  const openRecordTxModal = () => {
    setTxStudentId(students[0]?.id || '');
    setTxLinkInvoiceId('NEW_ENTRY');
    setTxCategory('TUITION');
    setTxStatus('PAID');
    setTxFeeTitle('Academic Fee Transaction');
    setTxAmount(15000);
    setTxTotalBilled(15000);
    setTxMethod('UPI / GPay / PhonePe');
    setTxRefNo(`TXN${Math.floor(100000 + Math.random() * 900000)}`);
    setTxDate(new Date().toISOString().split('T')[0]);
    setTxNotes('');
    setIsRecordTxModalOpen(true);
  };

  const handleSaveNewTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees) return;

    const student = students.find((s) => s.id === txStudentId);
    if (!student && txLinkInvoiceId === 'NEW_ENTRY') {
      showNotice('error', 'Select a scholar before recording a transaction.');
      return;
    }
    const amt = Number(txAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'Transaction amount must be greater than zero.');
      return;
    }

    const token = getAuthToken();
    const isLinked = txLinkInvoiceId !== 'NEW_ENTRY';
    let targetInvoice = invoices.find((inv) => inv.id === txLinkInvoiceId);
    let savedPayment: any = null;

    if (token) {
      try {
        const res = await fetch('/api/fees/transactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            invoiceId: isLinked ? txLinkInvoiceId : undefined,
            studentId: student?.id || targetInvoice?.studentId,
            studentName: student?.name || targetInvoice?.studentName,
            courseId: student?.courseId || targetInvoice?.courseId,
            feeHeadTitle: txFeeTitle.trim() || formatCategoryLabel(txCategory),
            category: txCategory,
            status: txStatus,
            amount: amt,
            totalBilledAmount: Math.max(amt, Number(txTotalBilled || amt)),
            method: txMethod,
            referenceNo: txRefNo,
            date: txDate,
            notes: txNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to save transaction.');
        targetInvoice = data.invoice;
        savedPayment = data.payment;
      } catch (err: any) {
        showNotice('error', err?.message || 'Unable to record transaction.');
        return;
      }
    } else {
      const receiptNo = `SWAN-REC-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const payId = `pay-${Date.now()}`;
      savedPayment = {
        id: payId,
        invoiceId: isLinked ? txLinkInvoiceId : `inv-${Date.now()}`,
        studentId: student!.id,
        studentName: student!.name,
        courseId: student!.courseId,
        feeHeadTitle: txFeeTitle.trim() || formatCategoryLabel(txCategory),
        category: txCategory,
        status: txStatus,
        amount: amt,
        date: txDate,
        method: txMethod,
        receiptNo,
        referenceNo: txRefNo.trim() || undefined,
        recordedBy: currentUser?.name || 'Finance Desk',
        notes: txNotes.trim() || undefined,
      };

      if (isLinked && targetInvoice) {
        targetInvoice = recalculateInvoiceLocal({
          ...targetInvoice,
          payments: [...(targetInvoice.payments || []), savedPayment],
        });
      } else {
        targetInvoice = recalculateInvoiceLocal({
          id: savedPayment.invoiceId,
          tenantId,
          invoiceNo: `SWAN-INV-${Date.now().toString(36).toUpperCase()}`,
          studentId: student!.id,
          studentName: student!.name,
          courseId: student!.courseId,
          category: txCategory,
          feeHeadTitle: savedPayment.feeHeadTitle,
          amount: Math.max(amt, Number(txTotalBilled || amt)),
          discountAmount: 0,
          dueDate: txDate,
          status: 'PENDING',
          paidAmount: 0,
          notes: txNotes.trim() || undefined,
          createdAt: txDate,
          payments: [savedPayment],
        });
      }
    }

    const exists = invoices.some((inv) => inv.id === targetInvoice!.id);
    const updatedInvoices = exists
      ? invoices.map((inv) => (inv.id === targetInvoice!.id ? targetInvoice! : inv))
      : [targetInvoice!, ...invoices];

    SwanayaDatabase.set('invoices', updatedInvoices);
    setInvoices(updatedInvoices);
    syncStudentsWithInvoices(updatedInvoices);

    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'TRANSACTION_RECORDED',
      `Ledger ${savedPayment.receiptNo} · ${txCategory} · ${txStatus} · ₹${amt.toLocaleString('en-IN')}`
    );

    const crs = courses.find((c) => c.id === targetInvoice!.courseId);
    const st = students.find((s) => s.id === targetInvoice!.studentId);
    setIsRecordTxModalOpen(false);
    setReceiptModalData({
      paymentId: savedPayment.id,
      invoiceId: targetInvoice!.id,
      studentId: targetInvoice!.studentId,
      receiptNo: savedPayment.receiptNo,
      date: savedPayment.date,
      amount: savedPayment.amount,
      method: savedPayment.method,
      category: savedPayment.category,
      status: savedPayment.status,
      referenceNo: savedPayment.referenceNo,
      notes: savedPayment.notes,
      recordedBy: savedPayment.recordedBy || currentUser?.name || 'Finance Desk',
      invoiceNo: targetInvoice!.invoiceNo || targetInvoice!.id,
      feeHeadTitle: savedPayment.feeHeadTitle || targetInvoice!.feeHeadTitle || 'Academic Fee',
      studentName: st?.name || targetInvoice!.studentName || targetInvoice!.studentId,
      studentRegNo: st?.studentId || targetInvoice!.studentId,
      courseName: crs ? `${crs.code} · ${crs.name}` : 'Institutional Program',
      invoiceTotal: targetInvoice!.amount,
      totalPaidAfter: targetInvoice!.paidAmount,
      balanceRemaining: Math.max(0, targetInvoice!.amount - targetInvoice!.paidAmount),
    });
    showNotice('success', `Transaction ${savedPayment.receiptNo} (${txStatus}) logged & receipt generated.`);
    onRefreshAllData();
  };

  // Open Edit Transaction Modal
  const openEditTxModal = (row: LedgerTransactionRow) => {
    setEditingTx(row);
    setEditTxCategory(row.category);
    setEditTxStatus(row.status);
    setEditTxAmount(row.amount);
    setEditTxMethod(row.method);
    setEditTxRefNo(row.referenceNo || '');
    setEditTxDate(row.date);
    setEditTxTitle(row.feeHeadTitle);
    setEditTxNotes(row.notes || '');
  };

  const handleSaveEditedTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees || !editingTx) return;
    const amt = Number(editTxAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'Amount must be positive.');
      return;
    }

    const token = getAuthToken();
    let updatedInvoice: Invoice | null = null;

    if (token) {
      try {
        const res = await fetch(`/api/fees/transactions/${editingTx.paymentId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            category: editTxCategory,
            status: editTxStatus,
            amount: amt,
            method: editTxMethod,
            referenceNo: editTxRefNo,
            date: editTxDate,
            feeHeadTitle: editTxTitle,
            notes: editTxNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to update transaction.');
        updatedInvoice = data.invoice;
      } catch (err: any) {
        showNotice('error', err?.message || 'Unable to edit transaction.');
        return;
      }
    } else {
      const target = invoices.find((inv) => inv.id === editingTx.invoiceId);
      if (!target) return;
      const nextPayments = target.payments.map((p) =>
        p.id === editingTx.paymentId
          ? {
              ...p,
              category: editTxCategory,
              status: editTxStatus,
              amount: amt,
              method: editTxMethod,
              referenceNo: editTxRefNo.trim() || undefined,
              date: editTxDate,
              feeHeadTitle: editTxTitle.trim() || p.feeHeadTitle,
              notes: editTxNotes.trim() || undefined,
              updatedAt: new Date().toISOString().split('T')[0],
            }
          : p
      );
      updatedInvoice = recalculateInvoiceLocal({
        ...target,
        category: editTxCategory,
        feeHeadTitle: editTxTitle.trim() || target.feeHeadTitle,
        amount: Math.max(target.amount, amt),
        payments: nextPayments,
      });
    }

    const updatedInvoices = invoices.map((inv) => (inv.id === updatedInvoice!.id ? updatedInvoice! : inv));
    SwanayaDatabase.set('invoices', updatedInvoices);
    setInvoices(updatedInvoices);
    syncStudentsWithInvoices(updatedInvoices);

    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'TRANSACTION_EDITED',
      `Updated ${editingTx.receiptNo} -> ${editTxCategory} / ${editTxStatus} (₹${amt.toLocaleString('en-IN')})`
    );
    setEditingTx(null);
    showNotice('success', `Transaction ${editingTx.receiptNo} updated to ${editTxStatus}.`);
    onRefreshAllData();
  };

  // Adjust Discount or Invoice Status
  const openAdjustModal = (inv: Invoice) => {
    setAdjustInvoiceId(inv.id);
    setAdjustDiscount(inv.discountAmount || 0);
    setAdjustStatus(inv.status);
    setAdjustDueDate(inv.dueDate);
    setIsAdjustModalOpen(true);
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees) return;
    const target = invoices.find((inv) => inv.id === adjustInvoiceId);
    if (!target) return;

    const token = getAuthToken();
    let updatedInvoice: Invoice | null = null;

    if (token) {
      try {
        const res = await fetch(`/api/fees/invoices/${target.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            discountAmount: Number(adjustDiscount),
            status: adjustStatus,
            dueDate: adjustDueDate,
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          updatedInvoice = data.invoice;
        }
      } catch {
        // Fallback local update below
      }
    }

    if (!updatedInvoice) {
      const prevDisc = target.discountAmount || 0;
      const newDisc = Math.max(0, Number(adjustDiscount));
      const nextAmount = Math.max(target.paidAmount, target.amount - (newDisc - prevDisc));
      updatedInvoice = {
        ...target,
        amount: nextAmount,
        discountAmount: newDisc,
        dueDate: adjustDueDate || target.dueDate,
        status: target.paidAmount >= nextAmount && nextAmount > 0 ? 'PAID' : adjustStatus,
      };
    }

    const updatedInvoices = invoices.map((inv) => (inv.id === target.id ? updatedInvoice! : inv));
    SwanayaDatabase.set('invoices', updatedInvoices);
    setInvoices(updatedInvoices);
    syncStudentsWithInvoices(updatedInvoices);
    setIsAdjustModalOpen(false);
    showNotice('success', `Invoice ${target.invoiceNo || target.id} adjusted.`);
    onRefreshAllData();
  };

  // Send Fee Reminder Notification
  const handleSendReminder = (studentId: string, studentName: string, amountDue: number, invoiceLabel: string) => {
    const existingNotifs = SwanayaDatabase.get<Notification[]>('notifications') || [];
    const newNotif: Notification = {
      id: `not-fee-${Date.now()}`,
      userId: studentId,
      title: `Fee Payment Reminder (${invoiceLabel})`,
      message: `Dear ${studentName}, your institutional fee balance of ₹${amountDue.toLocaleString('en-IN')} is pending. Please remit payment via the Student/Parent Portal or Finance Desk.`,
      type: 'WARNING',
      read: false,
      createdAt: new Date().toISOString().split('T')[0],
    };
    SwanayaDatabase.set('notifications', [newNotif, ...existingNotifs]);
    SwanayaDatabase.log(
      currentUser.email,
      currentUser.name,
      'FEE_REMINDER_SENT',
      `Dispatched fee due notification (₹${amountDue.toLocaleString('en-IN')}) to ${studentName}`
    );
    showNotice('success', `Fee reminder notification sent to ${studentName}.`);
    onRefreshAllData();
  };

  // Create Fee Structure
  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees || !structTitle.trim()) return;

    const token = getAuthToken();
    let created: FeeStructure | null = null;

    if (token) {
      try {
        const res = await fetch('/api/fees/structures', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            title: structTitle.trim(),
            category: structCategory,
            amount: Number(structAmount),
            frequency: structFrequency,
            dueDate: structDueDate,
            courseId: structCourseId || undefined,
            active: true,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Could not save fee structure.');
        created = data.structure;
      } catch (err: any) {
        showNotice('error', err?.message || 'Error creating fee structure.');
        return;
      }
    } else {
      created = {
        id: `fh-${Date.now()}`,
        tenantId,
        title: structTitle.trim(),
        category: structCategory,
        amount: Number(structAmount),
        frequency: structFrequency,
        dueDate: structDueDate,
        courseId: structCourseId || undefined,
        active: true,
        createdAt: new Date().toISOString(),
      };
    }

    const updated = [created!, ...feeStructures];
    SwanayaDatabase.set('feeStructures', updated);
    setFeeStructures(updated);
    setStructTitle('');
    setIsStructureModalOpen(false);
    showNotice('success', `Fee structure "${created!.title}" created.`);
  };

  const handleDeleteStructure = async (id: string) => {
    if (!canManageFees) return;
    const token = getAuthToken();
    if (token) {
      await fetch(`/api/fees/structures/${id}?tenantId=${encodeURIComponent(tenantId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    const updated = feeStructures.filter((s) => s.id !== id);
    SwanayaDatabase.set('feeStructures', updated);
    setFeeStructures(updated);
    showNotice('success', 'Fee structure removed.');
  };

  // Save Condonation Policy
  const handleSaveCondonationPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees) return;
    const token = getAuthToken();
    let savedPolicy: CondonationPolicy = {
      ...policyForm,
      updatedBy: currentUser?.name || 'Admin',
      updatedAt: new Date().toISOString().split('T')[0],
    };

    if (token) {
      try {
        const res = await fetch('/api/fees/condonation-policies', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ ...policyForm, tenantId }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to update policy.');
        savedPolicy = data.policy;
      } catch (err: any) {
        showNotice('error', err?.message || 'Unable to save condonation policy.');
        return;
      }
    }

    setCondonationPolicy(savedPolicy);
    setPolicyForm(savedPolicy);
    SwanayaDatabase.set('condonationPolicies', [savedPolicy]);
    setIsPolicyModalOpen(false);
    showNotice('success', 'Condonation Policy & Fine thresholds saved.');
  };

  // Issue Fine
  const handleIssueFine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFees) return;
    const st = students.find((s) => s.id === fineStudentId);
    if (!st) {
      showNotice('error', 'Select a scholar to assess the fine.');
      return;
    }

    const token = getAuthToken();
    let createdFine: FineRecord | null = null;
    let linkedInv: Invoice | null = null;

    if (token) {
      try {
        const res = await fetch('/api/fees/fines', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            studentId: st.id,
            studentName: st.name,
            courseId: st.courseId,
            category: fineCategory,
            reason: fineReason,
            amount: Number(fineAmount),
            dueDate: fineDueDate,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to issue fine.');
        createdFine = data.fine;
        linkedInv = data.invoice;
      } catch (err: any) {
        showNotice('error', err?.message || 'Unable to issue fine.');
        return;
      }
    } else {
      const invId = `inv-fine-${Date.now()}`;
      linkedInv = {
        id: invId,
        tenantId,
        invoiceNo: `SWAN-FINE-${Date.now().toString(36).toUpperCase()}`,
        studentId: st.id,
        studentName: st.name,
        courseId: st.courseId,
        category: fineCategory as PaymentCategory,
        feeHeadTitle: `${fineCategory.replace(/_/g, ' ')}: ${fineReason.trim()}`,
        amount: Number(fineAmount),
        discountAmount: 0,
        dueDate: fineDueDate,
        status: 'PENDING',
        paidAmount: 0,
        createdAt: new Date().toISOString().split('T')[0],
        payments: [],
      };
      createdFine = {
        id: `fine-${Date.now()}`,
        tenantId,
        studentId: st.id,
        studentName: st.name,
        courseId: st.courseId,
        category: fineCategory,
        reason: fineReason.trim(),
        amount: Number(fineAmount),
        dueDate: fineDueDate,
        status: 'PENDING',
        linkedInvoiceId: invId,
        issuedBy: currentUser?.name || 'Finance Desk',
        issuedByRole: userRole,
        createdAt: new Date().toISOString().split('T')[0],
      };
    }

    const nextFines = [createdFine!, ...fines];
    const nextInvoices = linkedInv ? [linkedInv, ...invoices] : invoices;
    setFines(nextFines);
    setInvoices(nextInvoices);
    SwanayaDatabase.set('fines', nextFines);
    SwanayaDatabase.set('invoices', nextInvoices);
    syncStudentsWithInvoices(nextInvoices);
    setIsFineModalOpen(false);
    showNotice('success', `Fine ₹${Number(fineAmount).toLocaleString('en-IN')} assessed to ${st.name} with linked fee invoice.`);
    onRefreshAllData();
  };

  // Waive Fine
  const handleWaiveFine = async (fine: FineRecord) => {
    if (!canManageFees) return;
    const token = getAuthToken();
    let updatedFine = { ...fine, status: 'WAIVED' as const };
    let updatedInvoice: Invoice | undefined;

    if (token) {
      try {
        const res = await fetch(`/api/fees/fines/${fine.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ tenantId, status: 'WAIVED' }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          updatedFine = data.fine;
          updatedInvoice = data.invoice;
        }
      } catch {
        // Fallback local sync
      }
    }

    const nextFines = fines.map((f) => (f.id === fine.id ? updatedFine : f));
    setFines(nextFines);
    SwanayaDatabase.set('fines', nextFines);

    if (fine.linkedInvoiceId) {
      const nextInvoices = invoices.map((inv) =>
        inv.id === fine.linkedInvoiceId
          ? updatedInvoice || { ...inv, discountAmount: inv.amount, amount: inv.paidAmount, status: 'PAID' as const }
          : inv
      );
      setInvoices(nextInvoices);
      SwanayaDatabase.set('invoices', nextInvoices);
      syncStudentsWithInvoices(nextInvoices);
    }
    showNotice('success', `Fine for ${fine.studentName} marked WAIVED.`);
  };

  // Review Condonation Request
  const openReviewPetition = (req: CondonationRequest) => {
    setReviewingPetition(req);
    const shortage = Math.max(0, condonationPolicy.minRequiredAttendance - req.currentAttendance);
    setReviewCustomFine(
      Math.round(condonationPolicy.baseCondonationFee + shortage * condonationPolicy.perPercentShortageFine)
    );
    setReviewDecision(isHod ? 'HOD_RECOMMENDED' : 'APPROVED_WITH_FINE');
    setReviewRemarks('');
  };

  const handleSubmitCondonationReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingPetition || (!canManageFees && !isHod)) return;

    const token = getAuthToken();
    let updatedReq: CondonationRequest = reviewingPetition;
    let newFine: FineRecord | undefined;
    let newInvoice: Invoice | undefined;

    if (token) {
      try {
        const res = await fetch(`/api/fees/condonation-requests/${reviewingPetition.id}/review`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            decision: reviewDecision,
            remarks: reviewRemarks,
            customFineAmount: reviewDecision === 'APPROVED_WITH_FINE' ? Number(reviewCustomFine) : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to save review.');
        updatedReq = data.request;
        newFine = data.fine;
        newInvoice = data.invoice;
      } catch (err: any) {
        showNotice('error', err?.message || 'Unable to process condonation review.');
        return;
      }
    } else {
      const today = new Date().toISOString().split('T')[0];
      updatedReq = {
        ...reviewingPetition,
        status: reviewDecision,
        ...(isHod
          ? { hodRemarks: reviewRemarks || 'Recommended by HOD', hodReviewedBy: currentUser.name, hodReviewedAt: today }
          : {
              finalRemarks: reviewRemarks || `Decision: ${reviewDecision}`,
              finalReviewedBy: currentUser.name,
              finalReviewedAt: today,
              assessedFineAmount: reviewDecision === 'APPROVED_WITH_FINE' ? Number(reviewCustomFine) : 0,
            }),
        updatedAt: today,
      };
    }

    const nextReqs = condonationRequests.map((r) => (r.id === reviewingPetition.id ? updatedReq : r));
    setCondonationRequests(nextReqs);
    SwanayaDatabase.set('condonationRequests', nextReqs);

    if (newFine) {
      const nextFines = [newFine, ...fines];
      setFines(nextFines);
      SwanayaDatabase.set('fines', nextFines);
    }
    if (newInvoice) {
      const nextInvoices = [newInvoice, ...invoices];
      setInvoices(nextInvoices);
      SwanayaDatabase.set('invoices', nextInvoices);
      syncStudentsWithInvoices(nextInvoices);
    }

    // Notify student
    const existingNotifs = SwanayaDatabase.get<Notification[]>('notifications') || [];
    SwanayaDatabase.set('notifications', [
      {
        id: `not-cond-${Date.now()}`,
        userId: reviewingPetition.studentId,
        title: `Condonation Petition Update (${updatedReq.status.replace(/_/g, ' ')})`,
        message: `Your attendance condonation request has been updated to ${updatedReq.status.replace(/_/g, ' ')}. ${
          updatedReq.assessedFineAmount ? `Condonation fee: ₹${updatedReq.assessedFineAmount.toLocaleString('en-IN')}.` : ''
        }`,
        type: updatedReq.status === 'REJECTED' ? 'WARNING' : 'INFO',
        read: false,
        createdAt: new Date().toISOString().split('T')[0],
      },
      ...existingNotifs,
    ]);

    setReviewingPetition(null);
    showNotice('success', `Condonation petition updated to ${updatedReq.status.replace(/_/g, ' ')}.`);
    onRefreshAllData();
  };

  // Document PDF Upload
  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await readPdfFileAsDataUrl(file);
      setDocSelectedFile(parsed);
      if (!docTitle.trim()) {
        setDocTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Invalid PDF file.');
      e.target.value = '';
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUploadEduPdf) return;
    if (!docSelectedFile) {
      showNotice('error', 'Choose a genuine .pdf file (max 5 MB) to upload.');
      return;
    }

    setDocUploading(true);
    try {
      const crs = courses.find((c) => c.id === docCourseId);
      const token = getAuthToken();
      let savedDoc: FeeDocument | null = null;

      if (token) {
        const res = await fetch('/api/fees/documents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            title: docTitle.trim(),
            category: docCategory,
            courseId: docCourseId || undefined,
            courseName: crs ? `${crs.code} · ${crs.name}` : undefined,
            department: currentUser?.department,
            description: docDescription.trim() || undefined,
            fileName: docSelectedFile.fileName,
            dataUrl: docSelectedFile.dataUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'PDF upload rejected.');
        savedDoc = data.document;
      } else {
        savedDoc = {
          id: `doc-${Date.now()}`,
          tenantId,
          title: docTitle.trim(),
          category: docCategory,
          courseId: docCourseId || undefined,
          courseName: crs ? `${crs.code} · ${crs.name}` : undefined,
          description: docDescription.trim() || undefined,
          fileName: docSelectedFile.fileName,
          fileSizeBytes: docSelectedFile.sizeBytes,
          mimeType: 'application/pdf',
          dataUrl: docSelectedFile.dataUrl,
          uploadedBy: currentUser?.name || 'Admin',
          uploadedByRole: userRole,
          uploadedByUserId: currentUser?.id,
          createdAt: new Date().toISOString().split('T')[0],
        };
      }

      const nextDocs = [savedDoc!, ...documents];
      setDocuments(nextDocs);
      SwanayaDatabase.set('feeDocuments', nextDocs);

      if (savedDoc!.category === 'CONDONATION_POLICY_PDF') {
        const updatedPol = {
          ...condonationPolicy,
          policyDocumentId: savedDoc!.id,
          policyDocumentTitle: savedDoc!.title,
        };
        setCondonationPolicy(updatedPol);
        setPolicyForm(updatedPol);
        SwanayaDatabase.set('condonationPolicies', [updatedPol]);
      }

      setDocTitle('');
      setDocDescription('');
      setDocSelectedFile(null);
      showNotice('success', `Uploaded PDF "${savedDoc!.title}" cleanly.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to upload PDF document.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleOpenPdf = async (doc: FeeDocument) => {
    try {
      const preview = await fetchAuthenticatedPdfPreview(doc, tenantId);
      setPdfPreview(preview);
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to open PDF.');
    }
  };

  const handleDeleteDocument = async (doc: FeeDocument) => {
    const token = getAuthToken();
    if (token) {
      const res = await fetch(`/api/fees/documents/${doc.id}?tenantId=${encodeURIComponent(tenantId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showNotice('error', data.error || 'Role restriction prevented deletion.');
        return;
      }
    }
    const next = documents.filter((d) => d.id !== doc.id);
    setDocuments(next);
    SwanayaDatabase.set('feeDocuments', next);
    showNotice('success', `Removed PDF "${doc.title}".`);
  };

  const getStatusClass = (status: Invoice['status']) => {
    switch (status) {
      case 'PAID':
        return 'text-emerald-400';
      case 'PARTIAL':
        return 'text-blue-300';
      case 'OVERDUE':
        return 'text-rose-400';
      default:
        return 'text-amber-300';
    }
  };

  const copyReceiptNumber = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedReceiptNo(true);
    setTimeout(() => setCopiedReceiptNo(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header & Role Authorization Bar */}
      <div className="glass-card rounded-2xl p-6 bg-gradient-to-r from-[#0a1226] via-[#0e1b3c] to-[#0a1226] border border-blue-500/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-blue-300">
            <Wallet className="w-4 h-4 text-blue-400" />
            <span>Fees, Transactions Ledger &amp; Policy Governance</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-300">{campusLabel}</span>
          </div>
          <h2 className="text-2xl font-serif font-bold text-white">Institutional Finance &amp; Condonation Control</h2>
          <p className="text-xs text-slate-400">
            Role Access: <strong className="text-slate-200">{userRole.replace('_', ' ')}</strong> —{' '}
            {canManageFees
              ? 'Full authority over fee transactions, category & status editing, receipts, fines, condonation approvals, and policy PDFs.'
              : isHod
              ? 'Department HOD authority: recommend attendance condonation petitions and upload departmental Educational PDFs.'
              : 'Read-only financial & policy overview.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canManageFees && (
            <>
              <button
                type="button"
                onClick={openRecordTxModal}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Transaction</span>
              </button>
              <button
                type="button"
                onClick={() => setIsStructureModalOpen(true)}
                className="px-3.5 py-2 bg-[#060b1d] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span>Add Fee Head</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (students[0] && !targetStudentId) setTargetStudentId(students[0].id);
                  if (batches[0] && !targetBatchId) setTargetBatchId(batches[0].id);
                  setIsGenerateModalOpen(true);
                }}
                className="px-4 py-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Generate Invoice</span>
              </button>
            </>
          )}
        </div>
      </div>

      {actionMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
            actionMessage.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/35 text-rose-200'
          }`}
        >
          <span>{actionMessage.text}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-xl border border-slate-800">
          <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono font-bold">Total Fee Billed</p>
          <h3 className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
            ₹{metrics.totalBilled.toLocaleString('en-IN')}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">{invoices.length} issued invoice(s)</p>
        </div>

        <div className="glass-card p-5 rounded-xl border border-slate-800">
          <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono font-bold">
            Total Collected ({metrics.collectionRate}%)
          </p>
          <h3 className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
            ₹{metrics.totalCollected.toLocaleString('en-IN')}
          </h3>
          <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden mt-2">
            <div className="bg-emerald-400 h-full transition-all" style={{ width: `${metrics.collectionRate}%` }} />
          </div>
        </div>

        <div className="glass-card p-5 rounded-xl border border-slate-800">
          <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono font-bold">Outstanding Dues</p>
          <h3 className="text-2xl font-bold font-mono tabular-nums text-amber-300 mt-1">
            ₹{metrics.totalOutstanding.toLocaleString('en-IN')}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">
            {defaulterRows.length} scholar(s) · {fines.filter((f) => f.status === 'PENDING').length} active fine(s)
          </p>
        </div>

        <div className="glass-card p-5 rounded-xl border border-slate-800">
          <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono font-bold">
            Ledger &amp; Policy Queue
          </p>
          <h3 className="text-2xl font-bold font-mono tabular-nums text-blue-300 mt-1">
            {ledgerRows.length} Transactions
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">
            {condonationRequests.filter((r) => r.status === 'PENDING_HOD' || r.status === 'HOD_RECOMMENDED').length}{' '}
            open condonation(s) · {documents.length} PDF(s)
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800">
        {[
          { id: 'transactions' as FinanceTab, label: `Transactions Ledger (${ledgerRows.length})`, icon: Receipt },
          { id: 'invoices' as FinanceTab, label: `Invoices & Billing (${invoices.length})`, icon: CreditCard },
          { id: 'condonation' as FinanceTab, label: `Condonation & Fines (${fines.length + condonationRequests.length})`, icon: Scale },
          { id: 'documents' as FinanceTab, label: `Educational & Policy PDFs (${documents.length})`, icon: FileText },
          { id: 'structures' as FinanceTab, label: `Fee Structures (${feeStructures.length})`, icon: Layers },
          { id: 'defaulters' as FinanceTab, label: `Defaulters & Reminders (${defaulterRows.length})`, icon: Bell },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#060b1d] text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: TRANSACTIONS LEDGER MODULE */}
      {activeTab === 'transactions' && (
        <div className="space-y-4">
          {/* Status Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="glass-card p-4 rounded-xl border border-emerald-500/20 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono uppercase text-slate-400">Settled (Paid)</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                  ₹{ledgerStatusTotals.paid.toLocaleString('en-IN')}
                </p>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="glass-card p-4 rounded-xl border border-blue-500/20 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono uppercase text-slate-400">Partial Installments</p>
                <p className="text-lg font-bold font-mono tabular-nums text-blue-300">
                  ₹{ledgerStatusTotals.partial.toLocaleString('en-IN')}
                </p>
              </div>
              <Wallet className="w-5 h-5 text-blue-300" />
            </div>
            <div className="glass-card p-4 rounded-xl border border-amber-500/20 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono uppercase text-slate-400">Pending Clearance</p>
                <p className="text-lg font-bold font-mono tabular-nums text-amber-300">
                  ₹{ledgerStatusTotals.pending.toLocaleString('en-IN')}
                </p>
              </div>
              <AlertTriangle className="w-5 h-5 text-amber-300" />
            </div>
          </div>

          {/* Search & Category / Status Filter Toolbar */}
          <div className="glass-card p-4 rounded-xl flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-2.5 flex-grow">
              <div className="relative flex-grow sm:max-w-xs">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search receipt, student, UTR ref..."
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-400 font-mono"
                />
              </div>

              <select
                value={ledgerCategoryFilter}
                onChange={(e) => setLedgerCategoryFilter(e.target.value)}
                className="bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Payment Categories</option>
                {PAYMENT_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                value={ledgerStatusFilter}
                onChange={(e) => setLedgerStatusFilter(e.target.value)}
                className="bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Statuses</option>
                <option value="PAID">Paid</option>
                <option value="PARTIAL">Partial</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>

            {canManageFees && (
              <button
                type="button"
                onClick={openRecordTxModal}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Student Payment</span>
              </button>
            )}
          </div>

          {/* Transactions Table */}
          <div className="glass-card rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#050918]/90 border-b border-slate-800 text-slate-400 uppercase font-mono text-[10px] tracking-wider">
                  <th className="p-4">Receipt &amp; Date</th>
                  <th className="p-4">Scholar &amp; Invoice</th>
                  <th className="p-4">Category &amp; Fee Head</th>
                  <th className="p-4">Mode &amp; Reference</th>
                  <th className="p-4">Amount</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Edit / Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredLedgerRows.map((row) => (
                  <tr key={row.paymentId} className="hover:bg-blue-500/5 transition-colors">
                    <td className="p-4">
                      <p className="font-mono font-bold text-blue-300">{row.receiptNo}</p>
                      <p className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">{row.date}</p>
                    </td>
                    <td className="p-4">
                      <p className="font-semibold text-white">{row.studentName}</p>
                      <p className="text-[10px] font-mono text-slate-400">{row.invoiceNo}</p>
                    </td>
                    <td className="p-4">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-blue-300 font-bold">
                        {formatCategoryLabel(row.category)}
                      </p>
                      <p className="text-slate-300 mt-0.5">{row.feeHeadTitle}</p>
                    </td>
                    <td className="p-4">
                      <p className="text-slate-200">{row.method}</p>
                      {row.referenceNo && (
                        <p className="text-[10px] font-mono text-slate-400">Ref: {row.referenceNo}</p>
                      )}
                    </td>
                    <td className="p-4 font-mono tabular-nums font-bold text-emerald-400">
                      ₹{row.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="p-4">
                      <span className={`text-[10px] font-mono font-bold uppercase ${getTransactionStatusBadgeClass(row.status)}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canManageFees && (
                          <button
                            type="button"
                            onClick={() => openEditTxModal(row)}
                            className="px-2.5 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3 text-amber-300" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptModalData(row)}
                          className="px-2.5 py-1.5 bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/35 text-blue-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="w-3 h-3 text-blue-300" />
                          <span>Receipt</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredLedgerRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center space-y-3 text-slate-400">
                      <p>No categorized transactions logged for these filters yet.</p>
                      {canManageFees && (
                        <button
                          type="button"
                          onClick={openRecordTxModal}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Record First Payment Transaction</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: INVOICES & COLLECTION */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          <div className="glass-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-3 flex-grow">
              <div className="relative flex-grow sm:max-w-xs">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search scholar, invoice ID, fee head..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#050918] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-400 font-mono"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIAL">Partial</option>
                <option value="OVERDUE">Overdue</option>
                <option value="PAID">Paid</option>
              </select>

              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Programmes</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </div>

            {loadingSync && <span className="text-[11px] font-mono text-blue-300">Syncing tenant ledger...</span>}
          </div>

          <div className="glass-card rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#050918]/90 border-b border-slate-800 text-slate-400 uppercase font-mono text-[10px] tracking-wider">
                  <th className="p-4">Invoice &amp; Fee Head</th>
                  <th className="p-4">Scholar &amp; Program</th>
                  <th className="p-4">Net Billed</th>
                  <th className="p-4">Paid</th>
                  <th className="p-4">Balance</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions &amp; Receipts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredInvoices.map((inv) => {
                  const st = students.find((s) => s.id === inv.studentId);
                  const crs = courses.find((c) => c.id === inv.courseId);
                  const balance = Math.max(0, inv.amount - inv.paidAmount);
                  return (
                    <tr key={inv.id} className="hover:bg-blue-500/5 transition-colors">
                      <td className="p-4 space-y-1">
                        <p className="font-bold text-slate-100 font-mono">{inv.invoiceNo || inv.id}</p>
                        <p className="text-slate-300 font-medium">{inv.feeHeadTitle || 'Academic Fee'}</p>
                        <p className="text-slate-400 text-[10px] flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3 h-3" /> Due {inv.dueDate}
                        </p>
                      </td>
                      <td className="p-4 space-y-0.5">
                        <p className="font-bold text-slate-200">{st?.name || inv.studentName || inv.studentId}</p>
                        <span className="text-[10px] text-slate-400 block">
                          {crs ? `${crs.code} · ${crs.name}` : 'Institutional Batch'}
                        </span>
                        {(inv.discountAmount || 0) > 0 && (
                          <span className="text-[10px] text-emerald-400 font-mono block">
                            Scholarship/Waiver: -₹{inv.discountAmount?.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="p-4 font-mono tabular-nums font-semibold text-slate-200">
                        ₹{inv.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 font-mono tabular-nums text-emerald-400 font-semibold">
                        ₹{inv.paidAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4 font-mono tabular-nums text-amber-300 font-bold">
                        ₹{balance.toLocaleString('en-IN')}
                      </td>
                      <td className="p-4">
                        <span className={`text-[10px] font-bold font-mono uppercase ${getStatusClass(inv.status)}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="p-4 text-right space-y-2">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {canManageFees && balance > 0 && (
                            <button
                              type="button"
                              onClick={() => openCollectModalFor(inv)}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Collect Fee
                            </button>
                          )}
                          {canManageFees && (
                            <button
                              type="button"
                              onClick={() => openAdjustModal(inv)}
                              className="px-2 py-1 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded text-[11px] cursor-pointer whitespace-nowrap"
                            >
                              Waive / Edit
                            </button>
                          )}
                          {balance > 0 && canManageFees && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSendReminder(
                                  inv.studentId,
                                  st?.name || inv.studentName || 'Scholar',
                                  balance,
                                  inv.feeHeadTitle || inv.invoiceNo || inv.id
                                )
                              }
                              className="px-2 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 rounded text-[11px] cursor-pointer whitespace-nowrap"
                            >
                              Remind
                            </button>
                          )}
                        </div>
                        {(inv.payments || []).length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1">
                            {inv.payments.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  setReceiptModalData({
                                    paymentId: p.id,
                                    invoiceId: inv.id,
                                    studentId: inv.studentId,
                                    receiptNo: p.receiptNo,
                                    date: p.date,
                                    amount: p.amount,
                                    method: p.method,
                                    category: (p.category || inv.category || 'TUITION') as PaymentCategory,
                                    status: (p.status || 'PAID') as TransactionStatus,
                                    referenceNo: p.referenceNo,
                                    notes: p.notes,
                                    recordedBy: p.recordedBy || 'Finance Desk',
                                    invoiceNo: inv.invoiceNo || inv.id,
                                    feeHeadTitle: inv.feeHeadTitle || 'Academic Fee',
                                    studentName: st?.name || inv.studentName || inv.studentId,
                                    studentRegNo: st?.studentId || inv.studentId,
                                    courseName: crs ? `${crs.code} · ${crs.name}` : 'Institutional Program',
                                    invoiceTotal: inv.amount,
                                    totalPaidAfter: inv.paidAmount,
                                    balanceRemaining: balance,
                                  })
                                }
                                className="text-[10px] font-mono text-blue-300 hover:text-white underline cursor-pointer tabular-nums"
                              >
                                Receipt {p.receiptNo} (₹{p.amount.toLocaleString('en-IN')})
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredInvoices.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center space-y-3 text-slate-400">
                      <p>No invoices match this view yet.</p>
                      {canManageFees && (
                        <button
                          type="button"
                          onClick={() => setIsGenerateModalOpen(true)}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Issue First Invoice</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: CONDONATION POLICY & FINES */}
      {activeTab === 'condonation' && (
        <div className="space-y-6">
          {/* Active Condonation Policy Summary Card */}
          <div className="glass-card rounded-2xl p-6 border border-blue-500/25 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-blue-300">
                  <Scale className="w-4 h-4 text-blue-400" />
                  <span>Published Condonation Policy</span>
                </div>
                <h3 className="text-lg font-serif font-bold text-white">{condonationPolicy.title}</h3>
                <p className="text-xs text-slate-300 max-w-3xl">{condonationPolicy.policySummary}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {condonationPolicy.policyDocumentId && (
                  <button
                    type="button"
                    onClick={() => {
                      const found = documents.find((d) => d.id === condonationPolicy.policyDocumentId);
                      if (found) handleOpenPdf(found);
                    }}
                    className="px-3.5 py-2 bg-[#060b1d] hover:bg-slate-800 border border-blue-500/35 text-blue-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Policy PDF</span>
                  </button>
                )}
                {canManageFees && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPolicyForm(condonationPolicy);
                        setIsPolicyModalOpen(true);
                      }}
                      className="px-3.5 py-2 bg-[#060b1d] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-blue-400" />
                      <span>Configure Policy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (students[0] && !fineStudentId) setFineStudentId(students[0].id);
                        setIsFineModalOpen(true);
                      }}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Gavel className="w-3.5 h-3.5" />
                      <span>Assess Fine</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800 text-xs font-mono">
              <div className="p-3 bg-[#050918]/80 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Min Required Attendance</span>
                <strong className="text-emerald-400 text-base tabular-nums">
                  {condonationPolicy.minRequiredAttendance}%
                </strong>
              </div>
              <div className="p-3 bg-[#050918]/80 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Condonable Floor</span>
                <strong className="text-amber-300 text-base tabular-nums">
                  {condonationPolicy.condonableMinAttendance}%
                </strong>
              </div>
              <div className="p-3 bg-[#050918]/80 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Base Condonation Fee</span>
                <strong className="text-white text-base tabular-nums">
                  ₹{condonationPolicy.baseCondonationFee.toLocaleString('en-IN')}
                </strong>
              </div>
              <div className="p-3 bg-[#050918]/80 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Shortage Rate / Late Fine</span>
                <strong className="text-blue-300 text-sm tabular-nums">
                  ₹{condonationPolicy.perPercentShortageFine}/% · ₹{condonationPolicy.lateFeePerDay}/day
                </strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Condonation Petitions Queue */}
            <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Attendance Condonation Queue</span>
                </h3>
                <span className="text-xs font-mono text-slate-400">{condonationRequests.length} petition(s)</span>
              </div>

              {condonationRequests.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No attendance condonation petitions submitted yet. Students and Parents can apply under the Fees &amp; Condonation section.
                </p>
              ) : (
                <div className="space-y-3">
                  {condonationRequests.map((req) => {
                    const proofDoc = req.supportingDocId
                      ? documents.find((d) => d.id === req.supportingDocId)
                      : undefined;
                    return (
                      <div
                        key={req.id}
                        className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-white">{req.studentName}</p>
                            <p className="text-[11px] font-mono text-slate-400">
                              Attendance:{' '}
                              <span className="text-rose-400 font-bold">{req.currentAttendance}%</span> (Req{' '}
                              {condonationPolicy.minRequiredAttendance}%) · Submitted {req.createdAt}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-mono font-bold uppercase ${
                              req.status === 'APPROVED_WAIVED' || req.status === 'APPROVED_WITH_FINE'
                                ? 'text-emerald-400'
                                : req.status === 'REJECTED'
                                ? 'text-rose-400'
                                : req.status === 'HOD_RECOMMENDED'
                                ? 'text-blue-300'
                                : 'text-amber-300'
                            }`}
                          >
                            {req.status.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <p className="text-slate-300">{req.reason}</p>

                        {req.hodRemarks && (
                          <p className="text-[11px] text-blue-300">
                            HOD Review ({req.hodReviewedBy}): {req.hodRemarks}
                          </p>
                        )}
                        {req.finalRemarks && (
                          <p className="text-[11px] text-emerald-300">
                            Final Sign-off ({req.finalReviewedBy}): {req.finalRemarks}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <div className="flex items-center gap-2">
                            {proofDoc && (
                              <button
                                type="button"
                                onClick={() => handleOpenPdf(proofDoc)}
                                className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 hover:border-blue-400 text-blue-300 rounded text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                              >
                                <FileText className="w-3 h-3" />
                                <span>View Proof PDF</span>
                              </button>
                            )}
                            {req.assessedFineAmount !== undefined && req.assessedFineAmount > 0 && (
                              <span className="text-[11px] font-mono text-amber-300">
                                Fine: ₹{req.assessedFineAmount.toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>

                          {(canManageFees || (isHod && req.status === 'PENDING_HOD')) &&
                            req.status !== 'APPROVED_WAIVED' &&
                            req.status !== 'APPROVED_WITH_FINE' &&
                            req.status !== 'REJECTED' && (
                              <button
                                type="button"
                                onClick={() => openReviewPetition(req)}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                {isHod ? 'HOD Review' : 'Approve / Assess Fine'}
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Assessed Student Fines Ledger */}
            <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-rose-400" />
                  <span>Assessed Student Fines</span>
                </h3>
                <span className="text-xs font-mono text-slate-400">{fines.length} fine(s)</span>
              </div>

              {fines.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No disciplinary or attendance fines issued.</p>
              ) : (
                <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {fines.map((fine) => (
                    <div
                      key={fine.id}
                      className="p-3.5 rounded-xl bg-[#050918]/80 border border-slate-800 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-white">{fine.studentName}</p>
                          <p className="text-[10px] font-mono text-rose-300 uppercase">{fine.category.replace(/_/g, ' ')}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-bold text-amber-300">₹{fine.amount.toLocaleString('en-IN')}</p>
                          <p
                            className={`text-[10px] font-bold uppercase ${
                              fine.status === 'PAID'
                                ? 'text-emerald-400'
                                : fine.status === 'WAIVED'
                                ? 'text-blue-300'
                                : 'text-rose-400'
                            }`}
                          >
                            {fine.status}
                          </p>
                        </div>
                      </div>
                      <p className="text-slate-300">{fine.reason}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/70">
                        <span>Due {fine.dueDate} · By {fine.issuedBy}</span>
                        {canManageFees && fine.status === 'PENDING' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleWaiveFine(fine)}
                              className="text-blue-300 hover:text-white underline cursor-pointer font-semibold"
                            >
                              Waive
                            </button>
                            {fine.linkedInvoiceId && (
                              <button
                                type="button"
                                onClick={() => {
                                  const inv = invoices.find((i) => i.id === fine.linkedInvoiceId);
                                  if (inv) openCollectModalFor(inv);
                                }}
                                className="text-emerald-400 hover:text-emerald-300 underline cursor-pointer font-semibold"
                              >
                                Collect
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: EDUCATIONAL & POLICY PDF REPOSITORY */}
      {activeTab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Role-Based PDF Upload Panel */}
          <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
            <div className="space-y-1 border-b border-slate-800 pb-3">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-blue-400" />
                <span>Upload Educational / Policy PDF</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                {canManageFees
                  ? 'Upload Educational PDFs, Syllabus Manuals, Official Condonation Policy PDFs, or Fine Circulars (.pdf, max 5 MB).'
                  : canUploadEduPdf
                  ? 'Departmental faculty & HODs may upload Educational PDFs and Syllabus Handbooks (.pdf, max 5 MB).'
                  : 'View & download published campus PDFs.'}
              </p>
            </div>

            {canUploadEduPdf ? (
              <form onSubmit={handleUploadDocument} className="space-y-3.5 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Document Category *</label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as FeeDocumentCategory)}
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="EDUCATIONAL_PDF">Educational Material PDF (Lecture / Study Guide)</option>
                    <option value="SYLLABUS_HANDBOOK">Syllabus &amp; Exam Regulation Handbook PDF</option>
                    {canManageFees && (
                      <>
                        <option value="CONDONATION_POLICY_PDF">Official Condonation Policy PDF</option>
                        <option value="FINE_NOTICE_PDF">Fee &amp; Disciplinary Fine Notice PDF</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Document Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 2026 Attendance Condonation & Fine Circular"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Programme Mapping (Optional)</label>
                  <select
                    value={docCourseId}
                    onChange={(e) => setDocCourseId(e.target.value)}
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="">All Campus Programmes</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Notes / Summary</label>
                  <textarea
                    rows={2}
                    placeholder="Brief description visible to faculty, scholars, and parents..."
                    value={docDescription}
                    onChange={(e) => setDocDescription(e.target.value)}
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                  />
                </div>

                <label className="block border border-dashed border-slate-700 hover:border-blue-400 rounded-xl p-5 text-center cursor-pointer bg-[#050918]/60 transition-colors space-y-1.5">
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileInputChange}
                    className="sr-only"
                  />
                  <FileText className="w-7 h-7 text-blue-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-200">
                    {docSelectedFile ? docSelectedFile.fileName : 'Select a genuine PDF file (.pdf)'}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400">
                    {docSelectedFile
                      ? `${(docSelectedFile.sizeBytes / 1024).toFixed(1)} KB ready for verified upload`
                      : 'Server-validated %PDF- header · Max 5 MB'}
                  </p>
                </label>

                <button
                  type="submit"
                  disabled={docUploading}
                  className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>{docUploading ? 'Verifying & Publishing PDF...' : 'Publish Verified PDF'}</span>
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-400 py-4">Only authorized academic or finance roles can upload PDFs.</p>
            )}
          </div>

          {/* Document Repository List */}
          <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <h3 className="text-base font-serif font-bold text-white">Published Campus PDF Library</h3>
              <select
                value={docCategoryFilter}
                onChange={(e) => setDocCategoryFilter(e.target.value)}
                className="bg-[#050918] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="ALL">All Document Types</option>
                <option value="EDUCATIONAL_PDF">Educational Material PDFs</option>
                <option value="SYLLABUS_HANDBOOK">Syllabus Handbooks</option>
                <option value="CONDONATION_POLICY_PDF">Condonation Policy PDFs</option>
                <option value="FINE_NOTICE_PDF">Fine Circular PDFs</option>
                <option value="CONDONATION_PROOF_PDF">Scholar Condonation Proofs</option>
              </select>
            </div>

            {filteredDocuments.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">
                No PDF documents published in this category yet. Upload Educational PDFs or the Condonation Policy PDF using the form.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-xl bg-[#050918]/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-blue-300 font-bold block">
                        {DOCUMENT_CATEGORY_LABELS[doc.category] || doc.category}
                      </span>
                      <p className="font-bold text-white">{doc.title}</p>
                      {doc.description && <p className="text-slate-400">{doc.description}</p>}
                      <p className="text-[10px] font-mono text-slate-400">
                        {doc.fileName} · {(doc.fileSizeBytes / 1024).toFixed(1)} KB · Uploaded by {doc.uploadedBy} (
                        {doc.uploadedByRole}) on {doc.createdAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenPdf(doc)}
                        className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/35 text-blue-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View / Download</span>
                      </button>
                      {(canManageFees || isHod || doc.uploadedByUserId === currentUser?.id) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(doc)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Delete PDF"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: FEE STRUCTURES */}
      {activeTab === 'structures' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {feeStructures.map((head) => {
              const crs = courses.find((c) => c.id === head.courseId);
              return (
                <div
                  key={head.id}
                  className="glass-card p-5 rounded-xl border border-slate-800 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-blue-300 font-bold">
                          {head.category.replace('_', ' ')} · {head.frequency}
                        </span>
                        <h4 className="text-sm font-bold text-white mt-0.5">{head.title}</h4>
                      </div>
                      <span className="text-base font-bold font-mono tabular-nums text-emerald-400">
                        ₹{head.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Programme Scope: {crs ? `${crs.code} · ${crs.name}` : 'All Institutional Programmes'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400">Default Due: {head.dueDate}</p>
                  </div>

                  {canManageFees && (
                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectFeeHead(head.id);
                          setBillingMode('BATCH');
                          setIsGenerateModalOpen(true);
                        }}
                        className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/35 text-blue-200 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Bill Batch / Student
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStructure(head.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                        title="Remove fee structure"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: DEFAULTERS & REMINDERS */}
      {activeTab === 'defaulters' && (
        <div className="glass-card rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#050918]/90 border-b border-slate-800 text-slate-400 uppercase font-mono text-[10px] tracking-wider">
                <th className="p-4">Scholar</th>
                <th className="p-4">Guardian Contact</th>
                <th className="p-4">Pending Invoices</th>
                <th className="p-4">Earliest Due Date</th>
                <th className="p-4">Total Outstanding</th>
                <th className="p-4 text-right">Follow-Up Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {defaulterRows.map((row) => (
                <tr key={row.studentId} className="hover:bg-blue-500/5">
                  <td className="p-4">
                    <p className="font-bold text-white">{row.studentName}</p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {row.student?.studentId || row.studentId} · {row.courseCode}
                    </p>
                  </td>
                  <td className="p-4 text-slate-300">
                    <p>{row.student?.guardianName || 'Guardian'}</p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {row.student?.guardianPhone || row.student?.phone || '+91 8289900297'}
                    </p>
                  </td>
                  <td className="p-4 font-mono tabular-nums text-slate-200">{row.pendingCount}</td>
                  <td className="p-4 font-mono tabular-nums text-amber-300">{row.earliestDue}</td>
                  <td className="p-4 font-mono tabular-nums font-bold text-rose-400">
                    ₹{row.totalDue.toLocaleString('en-IN')}
                  </td>
                  <td className="p-4 text-right space-x-2">
                    {canManageFees && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleSendReminder(
                              row.studentId,
                              row.studentName,
                              row.totalDue,
                              `${row.pendingCount} pending invoice(s)`
                            )
                          }
                          className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Bell className="w-3 h-3" />
                          <span>Notify Portal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const targetInv = invoices.find((i) => i.id === row.firstUnpaidInvoiceId);
                            if (targetInv) openCollectModalFor(targetInv);
                          }}
                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Collect Now
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {defaulterRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-emerald-400">
                    Zero pending fee balances — all student accounts are settled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: RECORD NEW LEDGER TRANSACTION */}
      {isRecordTxModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#060b1d] border border-emerald-500/30 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Record Fee Ledger Transaction</h3>
              <button
                type="button"
                onClick={() => setIsRecordTxModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveNewTransaction} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Scholar *</label>
                  <select
                    value={txStudentId}
                    onChange={(e) => {
                      setTxStudentId(e.target.value);
                      setTxLinkInvoiceId('NEW_ENTRY');
                    }}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Invoice Association</label>
                  <select
                    value={txLinkInvoiceId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTxLinkInvoiceId(val);
                      const inv = invoices.find((i) => i.id === val);
                      if (inv) {
                        setTxFeeTitle(inv.feeHeadTitle || 'Academic Fee');
                        setTxAmount(Math.max(1, inv.amount - inv.paidAmount));
                        if (inv.category) setTxCategory(inv.category);
                      }
                    }}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="NEW_ENTRY">+ Create New Categorized Entry</option>
                    {invoices
                      .filter((inv) => (!txStudentId || inv.studentId === txStudentId) && inv.amount - inv.paidAmount > 0)
                      .map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNo || inv.id} · Due ₹{(inv.amount - inv.paidAmount).toLocaleString('en-IN')}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Payment Category *</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value as PaymentCategory)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {PAYMENT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Transaction Status *</label>
                  <select
                    value={txStatus}
                    onChange={(e) => setTxStatus(e.target.value as TransactionStatus)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="PAID">Paid (Settled)</option>
                    <option value="PARTIAL">Partial Installment</option>
                    <option value="PENDING">Pending Clearance</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Description / Fee Head *</label>
                <input
                  type="text"
                  required
                  value={txFeeTitle}
                  onChange={(e) => setTxFeeTitle(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Tx Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={txAmount}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTxAmount(val);
                      if (txLinkInvoiceId === 'NEW_ENTRY' && txTotalBilled < val) setTxTotalBilled(val);
                    }}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                {txLinkInvoiceId === 'NEW_ENTRY' ? (
                  <div className="space-y-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold">Total Fee Billed (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={txTotalBilled}
                      onChange={(e) => setTxTotalBilled(Number(e.target.value))}
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold">Linked Mode</label>
                    <div className="bg-[#0b132b] border border-slate-800 rounded-lg px-3 py-2 text-slate-400 font-mono">
                      Invoice Sync
                    </div>
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Date *</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Payment Mode</label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="UPI / GPay / PhonePe">UPI / GPay / PhonePe</option>
                    <option value="Bank NEFT / RTGS">Bank NEFT / RTGS</option>
                    <option value="Debit / Credit Card POS">Debit / Credit Card POS</option>
                    <option value="Cash Counter">Cash Counter</option>
                    <option value="Cheque / DD">Cheque / Demand Draft</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">UTR / Reference No.</label>
                  <input
                    type="text"
                    value={txRefNo}
                    onChange={(e) => setTxRefNo(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Remarks (Optional)</label>
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="Cheque clearing note, scholarship ref, etc."
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsRecordTxModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Save &amp; Generate Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT EXISTING TRANSACTION */}
      {editingTx && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#060b1d] border border-amber-500/30 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white font-serif">Edit Transaction · {editingTx.receiptNo}</h3>
                <p className="text-[11px] text-slate-400">
                  {editingTx.studentName} · {editingTx.invoiceNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditedTransaction} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Category</label>
                  <select
                    value={editTxCategory}
                    onChange={(e) => setEditTxCategory(e.target.value as PaymentCategory)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {PAYMENT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Status</label>
                  <select
                    value={editTxStatus}
                    onChange={(e) => setEditTxStatus(e.target.value as TransactionStatus)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="PAID">Paid</option>
                    <option value="PARTIAL">Partial</option>
                    <option value="PENDING">Pending</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Fee Head Description</label>
                <input
                  type="text"
                  required
                  value={editTxTitle}
                  onChange={(e) => setEditTxTitle(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={editTxAmount}
                    onChange={(e) => setEditTxAmount(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Mode</label>
                  <select
                    value={editTxMethod}
                    onChange={(e) => setEditTxMethod(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="UPI / GPay / PhonePe">UPI / GPay / PhonePe</option>
                    <option value="Bank NEFT / RTGS">Bank NEFT / RTGS</option>
                    <option value="Debit / Credit Card POS">Debit / Credit Card POS</option>
                    <option value="Cash Counter">Cash Counter</option>
                    <option value="Cheque / DD">Cheque / Demand Draft</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Date</label>
                  <input
                    type="date"
                    required
                    value={editTxDate}
                    onChange={(e) => setEditTxDate(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Reference / UTR</label>
                  <input
                    type="text"
                    value={editTxRefNo}
                    onChange={(e) => setEditTxRefNo(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Notes</label>
                  <input
                    type="text"
                    value={editTxNotes}
                    onChange={(e) => setEditTxNotes(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold uppercase rounded-lg cursor-pointer"
                >
                  Update Ledger &amp; Recalculate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIGURE CONDONATION POLICY */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Configure Condonation &amp; Fine Policy</h3>
              <button
                type="button"
                onClick={() => setIsPolicyModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCondonationPolicy} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Policy Title *</label>
                <input
                  type="text"
                  required
                  value={policyForm.title}
                  onChange={(e) => setPolicyForm({ ...policyForm, title: e.target.value })}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Min Attendance (%) *</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={policyForm.minRequiredAttendance}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, minRequiredAttendance: Number(e.target.value) })
                    }
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Condonable Floor (%) *</label>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={policyForm.condonableMinAttendance}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, condonableMinAttendance: Number(e.target.value) })
                    }
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Base Condonation Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={policyForm.baseCondonationFee}
                    onChange={(e) => setPolicyForm({ ...policyForm, baseCondonationFee: Number(e.target.value) })}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Shortage Fine / % (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={policyForm.perPercentShortageFine}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, perPercentShortageFine: Number(e.target.value) })
                    }
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Late Fee / Day (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={policyForm.lateFeePerDay}
                    onChange={(e) => setPolicyForm({ ...policyForm, lateFeePerDay: Number(e.target.value) })}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Policy Rules Summary *</label>
                <textarea
                  rows={3}
                  required
                  value={policyForm.policySummary}
                  onChange={(e) => setPolicyForm({ ...policyForm, policySummary: e.target.value })}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPolicyModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Publish Policy Rules
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ISSUE / ASSESS FINE */}
      {isFineModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-rose-500/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Assess Student Fine / Penalty</h3>
              <button
                type="button"
                onClick={() => setIsFineModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleIssueFine} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Select Scholar *</label>
                <select
                  value={fineStudentId}
                  onChange={(e) => setFineStudentId(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.studentId}) · Att: {st.attendancePercentage ?? 100}%
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Fine Category</label>
                  <select
                    value={fineCategory}
                    onChange={(e) => setFineCategory(e.target.value as FineCategory)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {FINE_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Fine Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={fineAmount}
                    onChange={(e) => setFineAmount(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Reason / Circular Reference *</label>
                <input
                  type="text"
                  required
                  value={fineReason}
                  onChange={(e) => setFineReason(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Payment Due Date</label>
                <input
                  type="date"
                  required
                  value={fineDueDate}
                  onChange={(e) => setFineDueDate(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-slate-100 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFineModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Assess Fine &amp; Issue Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONDONATION PETITION REVIEW */}
      {reviewingPetition && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Review Condonation Petition</h3>
              <button
                type="button"
                onClick={() => setReviewingPetition(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitCondonationReview} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-[#050918] border border-slate-800 space-y-1">
                <p className="font-bold text-white">{reviewingPetition.studentName}</p>
                <p className="font-mono text-rose-400">
                  Attendance: {reviewingPetition.currentAttendance}% (Required{' '}
                  {condonationPolicy.minRequiredAttendance}%)
                </p>
                <p className="text-slate-300 pt-1">{reviewingPetition.reason}</p>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Role Decision</label>
                <select
                  value={reviewDecision}
                  onChange={(e) =>
                    setReviewDecision(
                      e.target.value as 'HOD_RECOMMENDED' | 'APPROVED_WITH_FINE' | 'APPROVED_WAIVED' | 'REJECTED'
                    )
                  }
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  {isHod ? (
                    <>
                      <option value="HOD_RECOMMENDED">Recommend Condonation to Principal / Finance</option>
                      <option value="REJECTED">Reject Petition at Department Level</option>
                    </>
                  ) : (
                    <>
                      <option value="APPROVED_WITH_FINE">Approve Condonation + Assess Fee / Fine</option>
                      <option value="APPROVED_WAIVED">Approve &amp; Waive Condonation Fine (Medical/Special)</option>
                      <option value="REJECTED">Reject Condonation Petition</option>
                    </>
                  )}
                </select>
              </div>

              {!isHod && reviewDecision === 'APPROVED_WITH_FINE' && (
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">
                    Condonation Fine Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={reviewCustomFine}
                    onChange={(e) => setReviewCustomFine(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Official Remarks</label>
                <textarea
                  rows={2}
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  placeholder="Enter academic/medical verification notes..."
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setReviewingPetition(null)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Submit Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 1: GENERATE INVOICE */}
      {isGenerateModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Generate Institutional Fee Invoice</h3>
              <button
                type="button"
                onClick={() => setIsGenerateModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGenerateInvoices} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBillingMode('SINGLE')}
                  className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                    billingMode === 'SINGLE'
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#0b132b] border-slate-700 text-slate-300'
                  }`}
                >
                  Single Student
                </button>
                <button
                  type="button"
                  onClick={() => setBillingMode('BATCH')}
                  className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                    billingMode === 'BATCH'
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#0b132b] border-slate-700 text-slate-300'
                  }`}
                >
                  Entire Batch / Cohort
                </button>
              </div>

              {billingMode === 'SINGLE' ? (
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Select Scholar *</label>
                  <select
                    value={targetStudentId}
                    onChange={(e) => setTargetStudentId(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.studentId})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Select Target Batch *</label>
                  <select
                    value={targetBatchId}
                    onChange={(e) => setTargetBatchId(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({students.filter((s) => s.batchId === b.id).length} students)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Fee Structure Template</label>
                  <select
                    value={selectedFeeHeadId}
                    onChange={(e) => handleSelectFeeHead(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="CUSTOM">Custom Fee Line Item</option>
                    {feeStructures.map((fh) => (
                      <option key={fh.id} value={fh.id}>
                        {fh.title} (₹{fh.amount.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Invoice Category</label>
                  <select
                    value={invoiceCategory}
                    onChange={(e) => setInvoiceCategory(e.target.value as PaymentCategory)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    {PAYMENT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Fee Description / Head Title *</label>
                <input
                  type="text"
                  required
                  value={invoiceHeadTitle}
                  onChange={(e) => setInvoiceHeadTitle(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={invoiceGrossAmount}
                    onChange={(e) => setInvoiceGrossAmount(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Concession (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={invoiceDiscount}
                    onChange={(e) => setInvoiceDiscount(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={invoiceDueDate}
                    onChange={(e) => setInvoiceDueDate(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-[#0b132b] border border-slate-800 rounded-lg flex items-center justify-between font-mono">
                <span className="text-slate-400">Net Payable per Student:</span>
                <span className="text-base font-bold text-emerald-400 tabular-nums">
                  ₹{Math.max(1, invoiceGrossAmount - invoiceDiscount).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsGenerateModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Issue Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: COLLECT PAYMENT */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Collect Fee Payment</h3>
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Invoice</label>
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => {
                    setSelectedInvoiceId(e.target.value);
                    const inv = invoices.find((i) => i.id === e.target.value);
                    if (inv) setPaymentAmount(Math.max(0, inv.amount - inv.paidAmount));
                  }}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  {invoices
                    .filter((i) => i.amount - i.paidAmount > 0)
                    .map((inv) => {
                      const st = students.find((s) => s.id === inv.studentId);
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNo || inv.id} · {st?.name || inv.studentId} (Due ₹
                          {(inv.amount - inv.paidAmount).toLocaleString('en-IN')})
                        </option>
                      );
                    })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Amount Collected (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Mode *</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="UPI / GPay / PhonePe">UPI / GPay / PhonePe</option>
                    <option value="Bank NEFT / RTGS">Bank NEFT / RTGS</option>
                    <option value="Debit / Credit Card POS">Debit / Credit Card POS</option>
                    <option value="Cash Counter">Cash Counter</option>
                    <option value="Cheque / DD">Cheque / Demand Draft</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Transaction / UTR / Reference No.</label>
                <input
                  type="text"
                  value={paymentRefNo}
                  onChange={(e) => setPaymentRefNo(e.target.value)}
                  placeholder="UTR / UPI Ref / Cheque No."
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Confirm &amp; Issue Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: WAIVE / EDIT INVOICE */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Adjust Waiver &amp; Invoice Status</h3>
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjustment} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Scholarship / Waiver Amount (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={adjustDiscount}
                  onChange={(e) => setAdjustDiscount(Number(e.target.value))}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Status</label>
                  <select
                    value={adjustStatus}
                    onChange={(e) => setAdjustStatus(e.target.value as Invoice['status'])}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PARTIAL">PARTIAL</option>
                    <option value="OVERDUE">OVERDUE</option>
                    <option value="PAID">PAID</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Due Date</label>
                  <input
                    type="date"
                    value={adjustDueDate}
                    onChange={(e) => setAdjustDueDate(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: ADD FEE STRUCTURE */}
      {isStructureModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white font-serif">Create Fee Structure Head</h3>
              <button
                type="button"
                onClick={() => setIsStructureModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStructure} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Fee Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Semester 2 Laboratory & Tuition Fee"
                  value={structTitle}
                  onChange={(e) => setStructTitle(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Category</label>
                  <select
                    value={structCategory}
                    onChange={(e) => setStructCategory(e.target.value as FeeStructure['category'])}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="TUITION">Tuition</option>
                    <option value="EXAMINATION">Examination</option>
                    <option value="LAB_STUDIO">Lab / Studio</option>
                    <option value="ADMISSION">Admission</option>
                    <option value="HOSTEL_TRANSPORT">Hostel / Transport</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Frequency</label>
                  <select
                    value={structFrequency}
                    onChange={(e) => setStructFrequency(e.target.value as FeeStructure['frequency'])}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                  >
                    <option value="SEMESTER">Semester</option>
                    <option value="ANNUAL">Annual</option>
                    <option value="MONTHLY">Monthly</option>
                    <option value="ONE_TIME">One-Time</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Standard Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={structAmount}
                    onChange={(e) => setStructAmount(Number(e.target.value))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Default Due Date</label>
                  <input
                    type="date"
                    value={structDueDate}
                    onChange={(e) => setStructDueDate(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 uppercase font-bold">Programme Mapping (Optional)</label>
                <select
                  value={structCourseId}
                  onChange={(e) => setStructCourseId(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="">All Institutional Programmes</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsStructureModalOpen(false)}
                  className="px-4 py-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold uppercase rounded-lg cursor-pointer"
                >
                  Save Fee Structure
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: PRINTABLE OFFICIAL FEE RECEIPT */}
      {receiptModalData && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#060b1d] border border-blue-500/35 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  Official Fee Receipt
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalData(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#050918] border border-slate-800 rounded-xl p-5 space-y-4 text-xs font-mono">
              <div className="text-center border-b border-slate-800 pb-3 space-y-1">
                <h4 className="text-base font-serif font-bold text-white">{campusLabel}</h4>
                <p className="text-[10px] text-slate-400">Powered by SWANNEXA AI · Swanaya Media Enterprises</p>
                <p className="text-xs font-bold text-blue-300 pt-1">{receiptModalData.receiptNo}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Scholar Name</span>
                  <strong className="text-slate-100">{receiptModalData.studentName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Register ID</span>
                  <strong className="text-slate-100">{receiptModalData.studentRegNo}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Category</span>
                  <strong className="text-blue-300">{formatCategoryLabel(receiptModalData.category)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Payment Status &amp; Date</span>
                  <strong className={getTransactionStatusBadgeClass(receiptModalData.status)}>
                    {receiptModalData.status} · {receiptModalData.date}
                  </strong>
                </div>
              </div>

              <div className="border-t border-b border-slate-800 py-3 space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Invoice / Fee Head</span>
                  <span className="text-slate-100">{receiptModalData.feeHeadTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Payment Mode</span>
                  <span className="text-slate-200">{receiptModalData.method}</span>
                </div>
                {receiptModalData.referenceNo && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Transaction Ref</span>
                    <span className="text-slate-200">{receiptModalData.referenceNo}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-800/80 text-sm font-bold">
                  <span className="text-white">Transaction Amount</span>
                  <span className="text-emerald-400 tabular-nums">
                    ₹{receiptModalData.amount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Remaining Invoice Balance</span>
                  <span className="text-amber-300 tabular-nums">
                    ₹{receiptModalData.balanceRemaining.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-center text-[10px] text-slate-500">
                <span>Recorded by: {receiptModalData.recordedBy}</span>
                <span>Invoice: {receiptModalData.invoiceNo}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => copyReceiptNumber(receiptModalData.receiptNo)}
                className="px-3.5 py-2 bg-[#0b132b] border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedReceiptNo ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedReceiptNo ? 'Copied ID' : 'Copy Receipt No.'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 bg-gradient-to-r from-blue-600 to-violet-600 text-white rounded-lg text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: AUTHENTICATED IN-APP PDF VIEWER */}
      {pdfPreview && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-blue-500/35 rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase text-blue-300 font-bold block">
                  {pdfPreview.categoryLabel}
                </span>
                <h3 className="text-sm font-bold text-white">{pdfPreview.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={pdfPreview.blobUrl}
                  download={pdfPreview.fileName}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(pdfPreview.blobUrl);
                    setPdfPreview(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              src={pdfPreview.blobUrl}
              title={pdfPreview.title}
              className="w-full flex-grow rounded-xl bg-slate-900 border border-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}
