import emailjs from '@emailjs/browser';

export interface ApprovalEmailParams {
  toEmail: string;
  studentName: string;
  testTitle: string;
  testUrl: string;
  amount: number | string;
  itemType: string;
}

export interface ApprovalEmailResult {
  sent: boolean;
  simulated: boolean;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function sendApprovalEmail({
  toEmail,
  studentName,
  testTitle,
  testUrl,
  amount,
  itemType,
}: ApprovalEmailParams): Promise<ApprovalEmailResult> {
  const serviceId = (import.meta.env.VITE_EMAILJS_SERVICE_ID || '').trim();
  const templateId = (import.meta.env.VITE_EMAILJS_TEMPLATE_ID || '').trim();
  const publicKey = (import.meta.env.VITE_EMAILJS_PUBLIC_KEY || '').trim();

  if (!serviceId || !templateId || !publicKey) {
    console.warn(
      '[EmailJS] Missing VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, or VITE_EMAILJS_PUBLIC_KEY. Skipping live email delivery.'
    );
    return { sent: false, simulated: true };
  }

  const cleanEmail = toEmail.trim();
  if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 254) {
    return { sent: false, simulated: false, error: 'Invalid recipient email address.' };
  }

  const cleanUrl = testUrl.trim();
  if (!isSafeHttpUrl(cleanUrl)) {
    return { sent: false, simulated: false, error: 'Invalid test URL.' };
  }

  try {
    await emailjs.send(
      serviceId,
      templateId,
      {
        to_email: cleanEmail,
        student_name: studentName.trim().slice(0, 120) || 'Student',
        to_name: studentName.trim().slice(0, 120) || 'Student',
        test_title: testTitle.trim().slice(0, 300) || 'Premium MCQ Test',
        test_url: cleanUrl,
        amount: String(amount ?? ''),
        item_type: itemType,
      },
      { publicKey }
    );

    return { sent: true, simulated: false };
  } catch (err: any) {
    const message =
      err?.text || err?.message || 'Failed to send approval email via EmailJS.';
    console.error('[EmailJS] Failed to send approval email:', err);
    return { sent: false, simulated: false, error: message };
  }
}

export async function sendPayoutEmail(p: {
  toEmail: string;
  creatorName: string;
  amount: number;
  bkashNumber: string;
  trxId: string;
  senderBkash: string;
}): Promise<ApprovalEmailResult> {
  const serviceId = (import.meta.env.VITE_EMAILJS_SERVICE_ID || '').trim();
  const templateId = (import.meta.env.VITE_EMAILJS_PAYOUT_TEMPLATE_ID || '').trim();
  const publicKey = (import.meta.env.VITE_EMAILJS_PUBLIC_KEY || '').trim();
  if (!serviceId || !templateId || !publicKey) return { sent: false, simulated: true };

  const email = p.toEmail.trim();
  if (!EMAIL_REGEX.test(email)) {
    return { sent: false, simulated: false, error: 'Invalid recipient email address.' };
  }

  try {
    await emailjs.send(
      serviceId,
      templateId,
      {
        to_email: email,
        creator_name: p.creatorName,
        amount: String(p.amount),
        bkash_number: p.bkashNumber,
        trx_id: p.trxId,
        sender_bkash: p.senderBkash,
      },
      { publicKey }
    );
    return { sent: true, simulated: false };
  } catch (err: any) {
    console.error('[EmailJS] Failed to send payout email:', err);
    return { sent: false, simulated: false, error: err?.text || err?.message || 'Email failed.' };
  }
}
