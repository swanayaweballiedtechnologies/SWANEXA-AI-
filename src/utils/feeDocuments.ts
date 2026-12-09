/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  FeeDocument,
  FeeDocumentCategory,
  FineCategory,
  PaymentCategory,
  TransactionStatus,
} from '../db/mockDb';
import { getAuthToken } from './authSession';

export const PAYMENT_CATEGORY_OPTIONS: Array<{ value: PaymentCategory; label: string }> = [
  { value: 'TUITION', label: 'Tuition Fee' },
  { value: 'EXAMINATION', label: 'Examination Fee' },
  { value: 'LAB_STUDIO', label: 'Lab / Studio Fee' },
  { value: 'ADMISSION', label: 'Admission & Registration' },
  { value: 'HOSTEL_TRANSPORT', label: 'Hostel & Transport' },
  { value: 'CONDONATION_FEE', label: 'Condonation Fee' },
  { value: 'ATTENDANCE_FINE', label: 'Attendance Shortage Fine' },
  { value: 'LIBRARY_FINE', label: 'Library Overdue Fine' },
  { value: 'LATE_FEE', label: 'Late Payment Fine' },
  { value: 'MISCELLANEOUS', label: 'Miscellaneous Fee' },
];

export const FINE_CATEGORY_OPTIONS: Array<{ value: FineCategory; label: string }> = [
  { value: 'ATTENDANCE_FINE', label: 'Attendance Shortage Fine' },
  { value: 'CONDONATION_FEE', label: 'Attendance Condonation Fee' },
  { value: 'LATE_FEE', label: 'Late Fee Penalty' },
  { value: 'LIBRARY_FINE', label: 'Library Overdue Fine' },
  { value: 'LAB_DAMAGE', label: 'Lab / Equipment Damage Fine' },
  { value: 'DISCIPLINARY', label: 'Disciplinary Fine' },
];

export const DOCUMENT_CATEGORY_LABELS: Record<FeeDocumentCategory, string> = {
  EDUCATIONAL_PDF: 'Educational Material PDF',
  SYLLABUS_HANDBOOK: 'Syllabus & Exam Handbook PDF',
  CONDONATION_POLICY_PDF: 'Official Condonation Policy PDF',
  FINE_NOTICE_PDF: 'Fee & Fine Circular PDF',
  CONDONATION_PROOF_PDF: 'Medical / Condonation Proof PDF',
};

export function formatCategoryLabel(category?: string): string {
  if (!category) return 'Tuition Fee';
  const match = PAYMENT_CATEGORY_OPTIONS.find((opt) => opt.value === category);
  if (match) return match.label;
  return category.replace(/_/g, ' ');
}

export function getTransactionStatusBadgeClass(status: TransactionStatus): string {
  switch (status) {
    case 'PAID':
      return 'text-emerald-400';
    case 'PARTIAL':
      return 'text-blue-300';
    default:
      return 'text-amber-300';
  }
}

export const MAX_PDF_UPLOAD_BYTES = 5 * 1024 * 1024;

export function readPdfFileAsDataUrl(file: File): Promise<{ dataUrl: string; fileName: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const isPdfMime = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdfMime) {
      reject(new Error('Only .pdf files are permitted for document uploads.'));
      return;
    }
    if (file.size <= 0 || file.size > MAX_PDF_UPLOAD_BYTES) {
      reject(new Error('PDF file must be under 5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Failed to read PDF contents.'));
        return;
      }
      const normalized = result.startsWith('data:application/pdf')
        ? result
        : result.replace(/^data:[^;]*;base64,/, 'data:application/pdf;base64,');
      resolve({
        dataUrl: normalized,
        fileName: file.name,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => reject(new Error('Could not read selected PDF file.'));
    reader.readAsDataURL(file);
  });
}

export interface PdfPreviewState {
  id: string;
  title: string;
  fileName: string;
  blobUrl: string;
  categoryLabel: string;
}

export async function fetchAuthenticatedPdfPreview(
  doc: FeeDocument,
  tenantId: string
): Promise<PdfPreviewState> {
  if (doc.dataUrl && doc.dataUrl.startsWith('data:application/pdf;base64,')) {
    const base64 = doc.dataUrl.split(',')[1] || '';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'application/pdf' });
    return {
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      blobUrl: URL.createObjectURL(blob),
      categoryLabel: DOCUMENT_CATEGORY_LABELS[doc.category] || doc.category,
    };
  }

  const token = getAuthToken();
  const isDemo =
    tenantId === 'ten-demo-sandbox' ||
    tenantId === 'ten-early-college' ||
    tenantId === 'ten-early-academy';
  const res = await fetch(
    `/api/fees/documents/${encodeURIComponent(doc.id)}/download?tenantId=${encodeURIComponent(tenantId)}${
      isDemo ? '&environment=DEMO' : ''
    }`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );
  if (!res.ok) {
    throw new Error('Could not load PDF document from secure storage.');
  }
  const blob = await res.blob();
  return {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    blobUrl: URL.createObjectURL(blob),
    categoryLabel: DOCUMENT_CATEGORY_LABELS[doc.category] || doc.category,
  };
}
