import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { TestResult } from '../types';

export const CERTIFICATE_NO_REGEX = /^AH\d{4}\d{5}$/;

export function getCertificateYear(timestamp?: number): number {
  const date = new Date(timestamp || Date.now());
  const year = date.getFullYear();
  return Number.isFinite(year) && year >= 2000 && year <= 9999 ? year : new Date().getFullYear();
}

export function formatCertificateNo(year: number, serial: number): string {
  const safeSerial = Math.max(1, Math.floor(serial));
  return `AH${year}${String(safeSerial).padStart(5, '0')}`;
}

export function isPassingScore(score: number, total: number): boolean {
  return total > 0 && score / total >= 0.5;
}

/**
 * Generates the next sequential certificate number in the exact format AH{YYYY}{00001}
 * by checking existing certified results in Firestore for that calendar year.
 * Uses max(serial) + 1 (not doc count) so deleted results never cause reused numbers.
 */
export async function generateNextCertificateNo(submittedAt?: number): Promise<string> {
  const year = getCertificateYear(submittedAt);
  const yearPrefix = `AH${year}`;
  const startBound = `${yearPrefix}00000`;
  const endBound = `${yearPrefix}99999`;

  const q = query(
    collection(db, 'results'),
    where('certificateNo', '>=', startBound),
    where('certificateNo', '<=', endBound),
    limit(1000)
  );

  const snapshot = await getDocs(q);
  let maxSerial = 0;

  snapshot.docs.forEach((docSnap) => {
    const certNo = docSnap.data()?.certificateNo;
    if (typeof certNo === 'string' && certNo.startsWith(yearPrefix) && CERTIFICATE_NO_REGEX.test(certNo)) {
      const parsed = Number.parseInt(certNo.slice(6), 10);
      if (Number.isFinite(parsed) && parsed > maxSerial) {
        maxSerial = parsed;
      }
    }
  });

  // Guard against any edge case where count exceeds parsed max
  const nextSerial = Math.max(maxSerial, snapshot.size) + 1;
  return formatCertificateNo(year, nextSerial);
}

/**
 * Ensures a passing TestResult has a sequential certificateNo saved in Firestore.
 * Safe to call for older passing records that predate sequential numbering.
 */
export async function ensureCertificateNo(result: TestResult): Promise<string | null> {
  if (!result?.id || !isPassingScore(result.score, result.total)) {
    return null;
  }

  if (result.certificateNo && CERTIFICATE_NO_REGEX.test(result.certificateNo)) {
    return result.certificateNo;
  }

  const nextCertNo = await generateNextCertificateNo(result.submittedAt);
  await updateDoc(doc(db, 'results', result.id), {
    certificateNo: nextCertNo,
  });
  return nextCertNo;
}
