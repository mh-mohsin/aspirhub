import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  addDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { usePlatformSettings } from '../context/PlatformSettingsContext';
import { Test, Blog, PaymentRequest } from '../types';
import {
  Lock,
  Unlock,
  Copy,
  Check,
  Clock,
  AlertCircle,
  CheckCircle2,
  Send,
  ArrowLeft,
  ArrowRight,
  Smartphone,
  FileText,
  BookOpen,
} from 'lucide-react';
import { format } from 'date-fns';

interface PaymentPageProps {
  itemType?: 'test' | 'blog';
}

interface PayableItem {
  id: string;
  kind: 'test' | 'blog';
  title: string;
  isPremium: boolean;
  price: number;
  timeLimit?: number;
  questionCount?: number;
  subject?: string;
  topic?: string;
  creatorId?: string;
}

const PaymentPage: React.FC<PaymentPageProps> = ({ itemType: itemTypeProp }) => {
  const params = useParams<{ testId?: string; blogId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const { settings } = usePlatformSettings();
  const bkashNumber = settings.bkashNumber || '01916287868';

  const resolvedType: 'test' | 'blog' =
    itemTypeProp ||
    (params.blogId || searchParams.get('type') === 'blog' ? 'blog' : 'test');
  const itemId = resolvedType === 'blog' ? (params.blogId || params.testId) : params.testId;
  const isBlog = resolvedType === 'blog';

  const [item, setItem] = useState<PayableItem | null>(null);
  const [approvedRequest, setApprovedRequest] = useState<PaymentRequest | null>(null);
  const [pendingRequest, setPendingRequest] = useState<PaymentRequest | null>(null);
  const [lastRejectedRequest, setLastRejectedRequest] = useState<PaymentRequest | null>(null);
  const [loading, setLoading] = useState(true);

  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!itemId || authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribeRequests: (() => void) | null = null;

    const loadData = async () => {
      try {
        const collectionName = isBlog ? 'blogs' : 'tests';
        const snap = await getDoc(doc(db, collectionName, itemId));
        if (cancelled) return;

        if (!snap.exists()) {
          setItem(null);
          setLoading(false);
          return;
        }

        if (isBlog) {
          const data = { ...(snap.data() as Blog), id: snap.id };
          setItem({
            id: data.id,
            kind: 'blog',
            title: data.title,
            isPremium: Boolean(data.isPremium),
            price: typeof data.price === 'number' && data.price > 0 ? data.price : 0,
            subject: data.subject,
            topic: data.topic,
            creatorId: data.authorId || data.createdBy || undefined,
          });
        } else {
          const data = { ...(snap.data() as Test), id: snap.id };
          setItem({
            id: data.id,
            kind: 'test',
            title: data.title,
            isPremium: Boolean(data.isPremium),
            price: typeof data.price === 'number' && data.price > 0 ? data.price : 0,
            subject: data.subject,
            timeLimit: data.timeLimit,
            questionCount: data.questions.length,
            creatorId: data.authorId || data.createdBy || undefined,
          });
        }

        const reqQuery = query(
          collection(db, 'paymentRequests'),
          where('userId', '==', user.uid),
          where('testId', '==', itemId),
          limit(20)
        );

        unsubscribeRequests = onSnapshot(
          reqQuery,
          (reqSnap) => {
            const requests = reqSnap.docs
              .map((d) => ({ id: d.id, ...d.data() } as PaymentRequest))
              .filter((r) => (isBlog ? r.itemType === 'blog' : r.itemType !== 'blog'))
              .sort((a, b) => b.createdAt - a.createdAt);

            setApprovedRequest(requests.find((r) => r.status === 'approved') || null);
            setPendingRequest(requests.find((r) => r.status === 'pending') || null);
            setLastRejectedRequest(requests.find((r) => r.status === 'rejected') || null);
            setLoading(false);
          },
          (err) => {
            console.error('Error listening to payment requests:', err);
            setError('Failed to load payment details. Please reload the page.');
            setLoading(false);
          }
        );
      } catch (err) {
        console.error('Error loading payment page:', err);
        if (!cancelled) {
          setError('Failed to load payment details. Please reload the page.');
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      cancelled = true;
      if (unsubscribeRequests) {
        unsubscribeRequests();
      }
    };
  }, [itemId, isBlog, user, authLoading]);

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(bkashNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(`Could not copy number. Please copy manually: ${bkashNumber}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !item || submitting) return;

    const cleanSender = senderNumber.trim();
    const cleanTrxId = transactionId.trim().toUpperCase();

    if (cleanSender.length < 8 || cleanSender.length > 20) {
      setError('Please enter a valid sender mobile number (e.g., 017XXXXXXXX).');
      return;
    }

    if (cleanTrxId.length < 4 || cleanTrxId.length > 50) {
      setError('Please enter a valid Transaction ID (TrxID).');
      return;
    }

    const amount = item.price > 0 ? item.price : 0;
    if (amount <= 0) {
      setError(
        isBlog
          ? 'This blog price is not configured properly. Please contact an admin.'
          : 'This test price is not configured properly. Please contact an admin.'
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    const safeTitle = item.title.trim().slice(0, 300);
    const safeCreatorId =
      item.creatorId && /^[a-zA-Z0-9_-]{1,128}$/.test(item.creatorId)
        ? item.creatorId
        : undefined;

    const newRequestData = {
      userId: user.uid,
      userEmail: (user.email || profile?.email || '').trim(),
      userName: (profile?.displayName || user.displayName || user.email || 'Student').trim().slice(0, 120),
      itemType: item.kind,
      itemId: item.id,
      itemTitle: safeTitle,
      ...(safeCreatorId ? { creatorId: safeCreatorId } : {}),
      testId: item.id,
      testTitle: safeTitle,
      amount,
      method: 'bKash' as const,
      senderNumber: cleanSender,
      transactionId: cleanTrxId,
      status: 'pending' as const,
      createdAt: Date.now(),
    };

    try {
      const docRef = await addDoc(collection(db, 'paymentRequests'), newRequestData);
      setPendingRequest({ id: docRef.id, ...newRequestData });
      setSenderNumber('');
      setTransactionId('');
    } catch (err) {
      console.error('Error submitting payment request:', err);
      try {
        handleFirestoreError(err, OperationType.CREATE, 'paymentRequests');
      } catch {
        setError('Failed to submit payment details. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-500">
        Loading payment details...
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white p-8 rounded-3xl border border-slate-200 shadow-xs text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-[#0F172A] mb-2">
          {isBlog ? 'Study Note Not Found' : 'MCQ Test Not Found'}
        </h2>
        <p className="text-slate-500 text-sm mb-6">
          {isBlog ? 'The requested study note could not be found.' : 'The requested MCQ test could not be found.'}
        </p>
        <Link
          to={isBlog ? '/blogs' : '/tests'}
          className="inline-flex items-center justify-center gap-2 bg-[#0D9488] text-white px-6 py-2.5 rounded-xl font-semibold hover:bg-[#0F766E] transition-colors"
        >
          {isBlog ? 'Browse Study Notes' : 'Browse MCQ Tests'}
        </Link>
      </div>
    );
  }

  const targetHref = isBlog ? `/blog/${item.id}` : `/test/${item.id}`;
  const browseHref = isBlog ? '/blogs' : '/tests';
  const browseLabel = isBlog ? 'Browse Other Notes' : 'Browse Other Tests';
  const isUnlocked =
    !item.isPremium ||
    isAdmin ||
    Boolean(profile?.isFullMember) ||
    Boolean(isBlog ? profile?.paidBlogs?.includes(item.id) : profile?.paidTests?.includes(item.id)) ||
    Boolean(approvedRequest);

  if (isUnlocked) {
    return (
      <div className="max-w-xl mx-auto mt-8 space-y-6">
        <div className="bg-white p-8 md:p-10 rounded-3xl border border-emerald-200 shadow-sm text-center">
          <div className="bg-emerald-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Unlock className="w-8 h-8 text-emerald-600" />
          </div>
          <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-xs font-bold mb-4">
            <CheckCircle2 className="w-3.5 h-3.5" /> Unlocked
          </span>
          <h1 className="text-2xl font-bold text-gray-900 leading-relaxed mb-2">
            {isBlog ? 'Unlocked! Read Your Note' : 'Unlocked! Start Your Test'}
          </h1>
          <p className="text-gray-600 text-sm leading-relaxed mb-6 break-words">
            {isBlog ? (
              <>
                <span className="font-bold text-gray-900 break-words">{item.title}</span> is now unlocked for your account. Click below to read the full study note.
              </>
            ) : (
              <>
                <span className="font-bold text-gray-900">{item.title}</span> is now unlocked for your account. Click below to start the test.
              </>
            )}
          </p>

          {approvedRequest && (
            <div className="bg-gray-50 rounded-2xl p-5 text-left space-y-2.5 border border-gray-100 text-sm mb-6">
              <div className="flex justify-between gap-4">
                <span className="text-gray-500">Amount</span>
                <span className="font-bold text-emerald-700">৳{approvedRequest.amount}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-500">Method</span>
                <span className="font-bold text-gray-900">{approvedRequest.method}</span>
              </div>
              <div className="flex justify-between gap-4 min-w-0">
                <span className="text-gray-500 shrink-0">Transaction ID</span>
                <span className="font-mono font-semibold text-gray-800 break-all text-right">{approvedRequest.transactionId}</span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to={targetHref}
              className="inline-flex items-center justify-center gap-2 bg-emerald-600 text-white px-7 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-100"
            >
              {isBlog ? 'Read Note' : 'Start Test'} <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to={browseHref}
              className="inline-flex items-center justify-center bg-gray-100 text-gray-800 px-6 py-3 rounded-xl font-bold hover:bg-gray-200 transition-colors"
            >
              {browseLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (pendingRequest) {
    return (
      <div className="max-w-xl mx-auto mt-8 space-y-6">
        <div className="bg-white p-8 md:p-10 rounded-3xl border border-amber-200 shadow-sm text-center">
          <div className="bg-amber-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Clock className="w-8 h-8 text-amber-600" />
          </div>
          <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold mb-4">
            Pending Verification
          </span>
          <h1 className="text-2xl font-bold text-gray-900 leading-relaxed mb-2">
            Payment Verification Pending
          </h1>
          <p className="text-gray-600 text-sm leading-relaxed mb-6">
            {isBlog
              ? 'Your payment details have been submitted. Once an admin verifies and approves your request, you will receive an email notification and instant access to the full note.'
              : 'Your payment details have been submitted. Once an admin verifies and approves your request, you will receive an email notification and instant access to the test.'}
          </p>

          <div className="bg-gray-50 rounded-2xl p-5 text-left space-y-3 border border-gray-100 text-sm">
            <div className="flex justify-between gap-4 min-w-0">
              <span className="text-gray-500 shrink-0">{isBlog ? 'Blog' : 'Test'}</span>
              <span className="font-bold text-gray-900 text-right leading-relaxed break-words min-w-0">
                {pendingRequest.itemTitle || pendingRequest.testTitle}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500 shrink-0">Amount</span>
              <span className="font-bold text-emerald-700">৳{pendingRequest.amount}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500 shrink-0">Method</span>
              <span className="font-bold text-gray-900">{pendingRequest.method}</span>
            </div>
            <div className="flex justify-between gap-4 min-w-0">
              <span className="text-gray-500 shrink-0">Sender Number</span>
              <span className="font-mono font-semibold text-gray-800 break-all text-right">{pendingRequest.senderNumber}</span>
            </div>
            <div className="flex justify-between gap-4 min-w-0">
              <span className="text-gray-500 shrink-0">Transaction ID</span>
              <span className="font-mono font-semibold text-gray-800 break-all text-right">{pendingRequest.transactionId}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Submitted</span>
              <span className="text-gray-700">{format(pendingRequest.createdAt, 'MMM dd, yyyy • p')}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to={browseHref}
              className="bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors"
            >
              {isBlog ? 'Browse Other Notes' : 'Browse Other Tests'}
            </Link>
            <Link
              to="/dashboard"
              className="bg-gray-100 text-gray-800 px-6 py-3 rounded-xl font-bold hover:bg-gray-200 transition-colors"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 max-w-2xl mx-auto space-y-3.5 pb-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-[#1E3A8A] font-medium transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {lastRejectedRequest && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed break-words">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="font-bold">Previous request rejected.</span>{' '}
            আপনার আগের পেমেন্ট অনুরোধটি (TrxID:{' '}
            <span className="font-mono font-semibold break-all">{lastRejectedRequest.transactionId}</span>)
            যাচাই করা যায়নি। অনুগ্রহ করে সঠিক তথ্য দিয়ে পুনরায় জমা দিন।
          </div>
        </div>
      )}

      <div className="w-full min-w-0 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Compact Header Bar */}
        <div className="px-4 sm:px-5 py-4 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-3 sm:gap-4 min-w-0">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-amber-700 uppercase tracking-wide">
                <Lock className="w-3 h-3" /> {isBlog ? 'Premium Note' : 'Premium Test'}
              </span>
              {item.subject && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#0D9488] whitespace-normal break-words leading-snug">
                    <BookOpen className="w-3 h-3 shrink-0" /> {item.subject}
                  </span>
                </>
              )}
              {!isBlog && item.timeLimit && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                    <Clock className="w-3 h-3" /> {item.timeLimit}m
                  </span>
                </>
              )}
              {!isBlog && typeof item.questionCount === 'number' && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                    <FileText className="w-3 h-3" /> {item.questionCount} Qs
                  </span>
                </>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] leading-snug break-words">
              {item.title}
            </h1>
          </div>

          <div className="shrink-0 bg-[#1E3A8A] text-white rounded-xl px-4 py-2 text-center">
            <p className="text-[10px] font-semibold text-blue-100 uppercase tracking-wider leading-none">
              Fee
            </p>
            <p className="text-xl font-extrabold tabular-nums mt-0.5 leading-tight">
              ৳{item.price}
            </p>
          </div>
        </div>

        {/* Integrated bKash Strip + Payment Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA]/70 px-4 py-3.5 space-y-2.5">
            <p className="text-xs sm:text-sm font-medium text-[#0F172A] leading-relaxed">
              নিচের বিকাশ পার্সোনাল নম্বরে <strong className="text-[#0D9488] tabular-nums">৳{item.price}</strong> Send Money করে নিচের তথ্য দিন:
            </p>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#1E3A8A]/10 text-[#1E3A8A] border border-[#1E3A8A]/15 whitespace-nowrap">
                  bKash Personal
                </span>
                <span className="font-mono text-lg sm:text-2xl font-extrabold text-[#0F172A] tracking-wider tabular-nums break-all">
                  {bkashNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyNumber()}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  copied
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-[#1E3A8A] text-white hover:bg-[#0F172A]'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="sender-number" className="block text-xs font-bold text-[#0F172A]">
                Sender Mobile Number
              </label>
              <div className="relative">
                <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  id="sender-number"
                  type="tel"
                  required
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D9488] focus:border-[#0D9488] outline-none font-mono text-[#0F172A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trx-id" className="block text-xs font-bold text-[#0F172A]">
                Transaction ID (TrxID)
              </label>
              <input
                id="trx-id"
                type="text"
                required
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D9488] focus:border-[#0D9488] outline-none font-mono uppercase text-[#0F172A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 bg-[#0D9488] hover:bg-[#0F766E] text-white py-3 rounded-xl text-sm font-bold transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Payment'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default PaymentPage;
