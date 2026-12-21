import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  CertificateVerifyLogEntry,
  CertificateVerifyMethod,
  CertificateVerifyStatus,
  CourseCertificate,
  PublicCertificateRecord,
} from '../types';

export const normalizeCertDocId = (certNumber: string): string =>
  certNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');

export const isValidCertLookupId = (certNumber: string): boolean => {
  const normalized = normalizeCertDocId(certNumber);
  return normalized.length >= 4 && normalized.length <= 80;
};

/**
 * Strips all private fields (studentId, studentUniversalId, studentEmail, finalScore, issuedById)
 * before storing or displaying a certificate on the public verification portal.
 */
export const toPublicCertificateRecord = (
  cert: CourseCertificate
): PublicCertificateRecord => {
  const record: PublicCertificateRecord = {
    certificateNumber: normalizeCertDocId(cert.certificateNumber),
    studentName: (cert.studentName || '').trim().slice(0, 160),
    courseName: (cert.courseName || '').trim().slice(0, 200),
    instructorName: (cert.instructorName || 'Learnora Faculty').trim().slice(0, 160),
    completionDate: (cert.completionDate || '').trim().slice(0, 32),
    revoked: Boolean(cert.revoked),
    issuedAt: (cert.issuedAt || new Date().toISOString()).trim().slice(0, 64),
  };

  if (cert.courseCode?.trim()) record.courseCode = cert.courseCode.trim().slice(0, 60);
  if (cert.batchName?.trim()) record.batchName = cert.batchName.trim().slice(0, 80);
  if (cert.durationLabel?.trim()) record.durationLabel = cert.durationLabel.trim().slice(0, 80);
  if (cert.directorName?.trim()) record.directorName = cert.directorName.trim().slice(0, 160);
  if (cert.issuedByName?.trim()) record.issuedByName = cert.issuedByName.trim().slice(0, 160);
  if (
    cert.templateStyle === 'classic-ivory' ||
    cert.templateStyle === 'academic-navy' ||
    cert.templateStyle === 'obsidian-gold' ||
    cert.templateStyle === 'royal-ribbon'
  ) {
    record.templateStyle = cert.templateStyle;
  }

  return record;
};

/**
 * Converts a privacy-safe PublicCertificateRecord back into the CourseCertificate shape
 * accepted by canvas/PDF renderers, keeping studentId, studentUniversalId, email, and score blank.
 */
export const publicRecordToRenderableCertificate = (
  record: PublicCertificateRecord
): CourseCertificate => ({
  id: `public-${record.certificateNumber}`,
  certificateNumber: record.certificateNumber,
  studentId: '',
  studentName: record.studentName,
  courseName: record.courseName,
  courseCode: record.courseCode,
  batchName: record.batchName,
  durationLabel: record.durationLabel,
  instructorName: record.instructorName,
  directorName: record.directorName,
  completionDate: record.completionDate,
  templateStyle: record.templateStyle || 'classic-ivory',
  completionSource: 'manual',
  revoked: record.revoked,
  issuedAt: record.issuedAt,
  issuedByName: record.issuedByName,
});

/**
 * Publishes or updates a single sanitized certificate record in /certificate_verifications.
 * Only executes when authenticated with Firebase Auth so security rules pass cleanly.
 */
export const syncPublicCertificateRecord = async (
  cert: CourseCertificate
): Promise<boolean> => {
  if (!auth.currentUser) return false;
  const docId = normalizeCertDocId(cert.certificateNumber);
  if (!isValidCertLookupId(docId)) return false;

  const publicPayload = toPublicCertificateRecord(cert);
  try {
    await setDoc(doc(db, 'certificate_verifications', docId), publicPayload);
    return true;
  } catch (err) {
    console.warn('Could not sync public verification record:', docId, err);
    return false;
  }
};

/**
 * Public single-document fetch for /verify lookups (never enumerates the collection).
 */
export const fetchPublicCertificateRecord = async (
  certNumber: string
): Promise<PublicCertificateRecord | null> => {
  const docId = normalizeCertDocId(certNumber);
  if (!isValidCertLookupId(docId)) return null;

  try {
    const snap = await getDoc(doc(db, 'certificate_verifications', docId));
    if (!snap.exists()) return null;
    return snap.data() as PublicCertificateRecord;
  } catch (err) {
    console.warn('Public certificate verification lookup failed:', err);
    return null;
  }
};

/**
 * Appends an audit entry to /certificate_verify_logs (create-only public rule).
 */
export const recordCertificateVerificationLog = async (params: {
  certificateNumber: string;
  studentName?: string;
  courseName?: string;
  status: CertificateVerifyStatus;
  method: CertificateVerifyMethod;
  verifierLabel?: string;
}): Promise<CertificateVerifyLogEntry | null> => {
  const cleanedNumber = params.certificateNumber.trim().toUpperCase().slice(0, 80);
  if (!cleanedNumber) return null;

  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const id = `vlog-${Date.now()}-${rand}`;
  const entry: CertificateVerifyLogEntry = {
    id,
    certificateNumber: cleanedNumber,
    status: params.status,
    method: params.method,
    verifiedAt: new Date().toISOString(),
    verifierLabel: (params.verifierLabel || 'Public Visitor').trim().slice(0, 120),
  };
  if (params.studentName?.trim()) entry.studentName = params.studentName.trim().slice(0, 160);
  if (params.courseName?.trim()) entry.courseName = params.courseName.trim().slice(0, 200);

  try {
    await setDoc(doc(db, 'certificate_verify_logs', id), entry);
    return entry;
  } catch (err) {
    console.warn('Could not persist certificate verification log:', err);
    return null;
  }
};

/**
 * Loads the latest verification history entries for authenticated admins/sub-admins.
 */
export const fetchCertificateVerifyLogs = async (
  maxEntries = 100
): Promise<CertificateVerifyLogEntry[]> => {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'certificate_verify_logs'),
      orderBy('verifiedAt', 'desc'),
      limit(maxEntries)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CertificateVerifyLogEntry);
  } catch (err) {
    console.warn('Failed to fetch certificate verification logs:', err);
    return [];
  }
};

/**
 * Safely extracts a Learnora certificate number from a scanned QR string
 * (handles both full verify URLs and raw certificate IDs; rejects unsafe schemes).
 */
export const extractCertificateNumberFromQr = (rawText: string): string => {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return '';

  // Reject unsafe schemes immediately
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return '';
  }

  try {
    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      const parsed = new URL(trimmed);
      const fromQuery =
        parsed.searchParams.get('code') ||
        parsed.searchParams.get('verify') ||
        parsed.searchParams.get('id');
      if (fromQuery) return normalizeCertDocId(fromQuery);
    }
  } catch {
    // Fall through to raw ID extraction
  }

  return normalizeCertDocId(trimmed);
};
