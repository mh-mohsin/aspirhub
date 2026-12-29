import React, { useEffect, useState } from 'react';
import {
  collection,
  query,
  orderBy,
  getDocs,
  updateDoc,
  setDoc,
  doc,
  arrayUnion,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, auth } from '../../firebase';
import { sendApprovalEmail, sendPayoutEmail } from '../../lib/email';
import { PaymentRequest, WithdrawalRequest } from '../../types';
import { format } from 'date-fns';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Loader2,
  AlertCircle,
  CreditCard,
  Wallet,
  X,
} from 'lucide-react';

interface ManagePaymentsProps {
  onPendingCountChange?: (count: number) => void;
  onPendingWithdrawalsChange?: (count: number) => void;
}

const getMethodBadgeClass = (method: string): string => {
  if (method === 'Nagad') return 'bg-orange-50 text-orange-700 border-orange-200';
  if (method === 'Rocket') return 'bg-purple-50 text-purple-700 border-purple-200';
  return 'bg-pink-50 text-pink-700 border-pink-200';
};

const STATUS_BADGE_MAP: Record<PaymentRequest['status'], string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
};

const ManagePayments: React.FC<ManagePaymentsProps> = ({
  onPendingCountChange,
  onPendingWithdrawalsChange,
}) => {
  const [activeSection, setActiveSection] = useState<'payments' | 'withdrawals'>('payments');
  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);

  const [payoutTarget, setPayoutTarget] = useState<WithdrawalRequest | null>(null);
  const [trxInput, setTrxInput] = useState('');
  const [senderInput, setSenderInput] = useState('');

  const syncPendingCount = (list: PaymentRequest[]) => {
    const count = list.filter((r) => r.status === 'pending').length;
    onPendingCountChange?.(count);
  };

  const syncPendingWithdrawals = (list: WithdrawalRequest[]) => {
    const count = list.filter((w) => w.status === 'pending').length;
    onPendingWithdrawalsChange?.(count);
  };

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        const [paymentsSnap, withdrawalsSnap] = await Promise.all([
          getDocs(query(collection(db, 'paymentRequests'), orderBy('createdAt', 'desc'))),
          getDocs(query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'))),
        ]);
        const data = paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as PaymentRequest));
        const wData = withdrawalsSnap.docs.map(
          (d) => ({ id: d.id, ...d.data() } as WithdrawalRequest)
        );
        setRequests(data);
        setWithdrawals(wData);
        syncPendingCount(data);
        syncPendingWithdrawals(wData);
      } catch (error) {
        console.error('Error fetching payment requests:', error);
        setFeedback({ type: 'error', message: 'Failed to load payment or withdrawal requests.' });
      } finally {
        setLoading(false);
      }
    };

    void fetchRequests();
  }, []);

  const handleApprove = async (req: PaymentRequest) => {
    if (processingId) return;
    setProcessingId(req.id);
    setFeedback(null);

    const isBlog = req.itemType === 'blog';
    const targetId = req.itemId || req.testId;
    const targetTitle = req.itemTitle || req.testTitle;
    const targetUrl = `${window.location.origin}/${isBlog ? 'blog' : 'test'}/${targetId}`;
    const unlockField = isBlog ? 'paidBlogs' : 'paidTests';

    let currentPath = `users/${req.userId}`;
    let currentOp: OperationType = OperationType.WRITE;

    try {
      // 1. Unlock the test or blog for the student first (creates doc or initializes array if missing)
      await setDoc(
        doc(db, 'users', req.userId),
        { [unlockField]: arrayUnion(targetId) },
        { merge: true }
      );

      // 2. Mark payment request as approved
      currentPath = `paymentRequests/${req.id}`;
      currentOp = OperationType.UPDATE;
      await updateDoc(doc(db, 'paymentRequests', req.id), {
        status: 'approved',
      });

      const updated = requests.map((item) =>
        item.id === req.id ? { ...item, status: 'approved' as const } : item
      );
      setRequests(updated);
      syncPendingCount(updated);

      // 3. Notify student via client-side EmailJS (works on static hosts like Netlify)
      const emailResult = await sendApprovalEmail({
        toEmail: req.userEmail,
        studentName: req.userName,
        testTitle: targetTitle,
        testUrl: targetUrl,
        amount: req.amount,
        itemType: isBlog ? 'Study Note' : 'MCQ Test',
      });

      const itemLabel = isBlog ? 'Blog' : 'Test';
      if (emailResult.sent) {
        setFeedback({
          type: 'success',
          message: `${itemLabel} unlocked for ${req.userName} (${targetTitle}) and confirmation email sent to ${req.userEmail}.`,
        });
      } else if (emailResult.simulated) {
        setFeedback({
          type: 'warning',
          message: `${itemLabel} unlocked for ${req.userName} (${targetTitle}). Email was skipped because EmailJS keys (VITE_EMAILJS_*) are not configured yet.`,
        });
      } else {
        setFeedback({
          type: 'warning',
          message: `${itemLabel} unlocked for ${req.userName} (${targetTitle}), but the confirmation email could not be sent: ${emailResult.error || 'unknown error'}.`,
        });
      }
    } catch (error) {
      console.error(`Error approving payment at ${currentPath}:`, error);
      const errMsg = error instanceof Error ? error.message : String(error);
      try {
        handleFirestoreError(error, currentOp, currentPath);
      } catch {
        setFeedback({
          type: 'error',
          message: `Failed to approve payment request (${currentPath}): ${errMsg}`,
        });
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (req: PaymentRequest) => {
    if (processingId) return;
    setProcessingId(req.id);
    setFeedback(null);

    try {
      await updateDoc(doc(db, 'paymentRequests', req.id), {
        status: 'rejected',
      });

      const updated = requests.map((item) =>
        item.id === req.id ? { ...item, status: 'rejected' as const } : item
      );
      setRequests(updated);
      syncPendingCount(updated);

      setFeedback({
        type: 'success',
        message: `Rejected payment request from ${req.userName} (TrxID: ${req.transactionId}).`,
      });
    } catch (error) {
      console.error('Error rejecting payment:', error);
      try {
        handleFirestoreError(error, OperationType.UPDATE, `paymentRequests/${req.id}`);
      } catch {
        setFeedback({
          type: 'error',
          message: 'Failed to reject payment request. Please try again.',
        });
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleUpdateWithdrawal = async (w: WithdrawalRequest, status: 'paid' | 'rejected', trxId?: string, senderBkash?: string) => {
    if (processingId) return;
    setProcessingId(w.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'withdrawals', w.id), trxId ? { status, trxId, senderBkash } : { status });
      const updated = withdrawals.map((item) =>
        item.id === w.id ? { ...item, status, trxId, senderBkash } : item
      );
      setWithdrawals(updated);
      syncPendingWithdrawals(updated);
      let note = '';
      if (status === 'paid' && trxId) {
        const mail = await sendPayoutEmail({
          toEmail: w.creatorEmail,
          creatorName: w.creatorName,
          amount: w.amount,
          bkashNumber: w.bkashNumber,
          trxId,
          senderBkash: senderBkash || '',
        });
        note = mail.sent
          ? ' Email sent to creator.'
          : ` Email was not sent: ${mail.error || 'EmailJS payout template is not configured.'}`;
      }
      setFeedback({
        type: note.includes('not sent') ? 'warning' : 'success',
        message: `Marked withdrawal of ৳${w.amount} for ${w.creatorName} as ${status}.${note}`,
      });
    } catch (error) {
      console.error('Error updating withdrawal:', error);
      const e = error as { code?: string; message?: string };
      setFeedback({
        type: 'error',
        message: `Failed to update withdrawal request. [${e.code || 'no-code'}] ${e.message || ''} | project: ${db.app.options.projectId}, admin: ${auth.currentUser?.email}, id: ${w.id}`,
      });
    } finally {
      setProcessingId(null);
    }
  };

  const counts = {
    all: requests.length,
    pending: requests.filter((r) => r.status === 'pending').length,
    approved: requests.filter((r) => r.status === 'approved').length,
    rejected: requests.filter((r) => r.status === 'rejected').length,
  };

  const withdrawalCounts = {
    all: withdrawals.length,
    pending: withdrawals.filter((w) => w.status === 'pending').length,
    paid: withdrawals.filter((w) => w.status === 'paid').length,
    rejected: withdrawals.filter((w) => w.status === 'rejected').length,
  };

  const filteredRequests = requests.filter((req) => {
    if (statusFilter !== 'all' && req.status !== statusFilter) return false;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    return (
      req.userName.toLowerCase().includes(term) ||
      req.userEmail.toLowerCase().includes(term) ||
      (req.itemTitle || req.testTitle).toLowerCase().includes(term) ||
      (req.itemType || 'test').toLowerCase().includes(term) ||
      req.senderNumber.toLowerCase().includes(term) ||
      req.transactionId.toLowerCase().includes(term)
    );
  });

  const filteredWithdrawals = withdrawals.filter((w) => {
    if (withdrawalFilter !== 'all' && w.status !== withdrawalFilter) return false;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    return (
      w.creatorName.toLowerCase().includes(term) ||
      w.creatorEmail.toLowerCase().includes(term) ||
      w.bkashNumber.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            {activeSection === 'payments' ? (
              <CreditCard className="w-6 h-6 text-[#0D9488]" />
            ) : (
              <Wallet className="w-6 h-6 text-[#0D9488]" />
            )}
            Payment Verification & Payouts
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Verify student bKash payments and settle creator withdrawal requests.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder={
              activeSection === 'payments'
                ? 'Search name, email, TrxID...'
                : 'Search creator or bKash...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#0D9488] outline-none text-sm"
          />
        </div>
      </div>

      {/* Section Switcher */}
      <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveSection('payments')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'payments'
              ? 'bg-white text-[#0F172A] shadow-sm'
              : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          Student Payments ({counts.pending} pending)
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('withdrawals')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'withdrawals'
              ? 'bg-white text-[#0F172A] shadow-sm'
              : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          Creator Withdrawals ({withdrawalCounts.pending} pending)
        </button>
      </div>

      {/* Filter Tabs */}
      {activeSection === 'payments' ? (
        <div className="flex flex-wrap gap-2">
          {(['pending', 'approved', 'rejected', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all border cursor-pointer ${
                statusFilter === tab
                  ? 'bg-[#0D9488] text-white border-[#0D9488] shadow-sm'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(['pending', 'paid', 'rejected', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setWithdrawalFilter(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all border cursor-pointer ${
                withdrawalFilter === tab
                  ? 'bg-[#0D9488] text-white border-[#0D9488] shadow-sm'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab} ({withdrawalCounts[tab]})
            </button>
          ))}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-3 p-4 rounded-2xl border text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : feedback.type === 'warning' ? (
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4 opacity-70 hover:opacity-100" />
          </button>
        </div>
      )}

      {activeSection === 'payments' ? (
        <>
          {/* Mobile Card List (<768px) */}
          <div className="block md:hidden w-full min-w-0 space-y-3">
            {loading ? (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center text-gray-500 text-sm">
                <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin mx-auto mb-2" />
                Loading payment requests...
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center text-gray-500 text-sm">
                No payment requests found.
              </div>
            ) : (
              filteredRequests.map((req) => {
                const isBusy = processingId === req.id;
                return (
                  <div
                    key={req.id}
                    className="w-full min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-gray-900 break-words leading-snug">
                          {req.userName}
                        </p>
                        <p className="text-xs text-gray-500 break-all mt-0.5">{req.userEmail}</p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold capitalize border ${STATUS_BADGE_MAP[req.status]}`}
                      >
                        {req.status === 'pending' && <Clock className="w-3 h-3" />}
                        {req.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                        {req.status === 'rejected' && <XCircle className="w-3 h-3" />}
                        {req.status}
                      </span>
                    </div>

                    <div className="space-y-1.5 min-w-0 pt-2 border-t border-gray-50">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                            req.itemType === 'blog'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {req.itemType === 'blog' ? 'Blog' : 'Test'}
                        </span>
                        <span className="font-bold text-sm text-[#0F172A] tabular-nums">
                          ৳{req.amount}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-gray-900 break-words leading-snug">
                        {req.itemTitle || req.testTitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${getMethodBadgeClass(req.method)}`}
                      >
                        {req.method}
                      </span>
                      <span className="font-mono text-gray-700 break-all">{req.senderNumber}</span>
                      <span className="font-mono font-semibold text-gray-900 break-all">
                        TrxID: {req.transactionId}
                      </span>
                    </div>

                    <p className="text-[11px] text-gray-500 tabular-nums">
                      {format(req.createdAt, 'MMM dd, yyyy • p')}
                    </p>

                    {req.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(req)}
                          className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 bg-emerald-600 text-white px-3 py-2 rounded-lg text-xs font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReject(req)}
                          className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 bg-red-50 text-red-600 border border-red-200 px-3 py-2 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block w-full min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs font-bold text-gray-400 uppercase tracking-widest">
                <tr>
                  <th className="px-5 py-4">Student</th>
                  <th className="px-5 py-4">Item</th>
                  <th className="px-5 py-4">Amount</th>
                  <th className="px-5 py-4">Method & Details</th>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                      <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin mx-auto mb-2" />
                      Loading payment requests...
                    </td>
                  </tr>
                ) : filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                      No payment requests found.
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map((req) => {
                    const isBusy = processingId === req.id;
                    return (
                      <tr key={req.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-5 py-4">
                          <p className="font-bold text-gray-900 break-words">{req.userName}</p>
                          <p className="text-xs text-gray-500 break-all">{req.userEmail}</p>
                        </td>
                        <td className="px-5 py-4 max-w-[220px] space-y-1">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                              req.itemType === 'blog'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {req.itemType === 'blog' ? 'Blog' : 'Test'}
                          </span>
                          <p className="font-medium text-gray-900 leading-relaxed break-words">
                            {req.itemTitle || req.testTitle}
                          </p>
                        </td>
                        <td className="px-5 py-4 font-bold text-gray-900 tabular-nums">
                          ৳{req.amount}
                        </td>
                        <td className="px-5 py-4 space-y-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${getMethodBadgeClass(req.method)}`}
                          >
                            {req.method === 'bKash' ? 'bKash' : req.method}
                          </span>
                          <p className="text-xs font-mono text-gray-700">{req.senderNumber}</p>
                          <p className="text-xs font-mono font-semibold text-gray-900 break-all">
                            TrxID: {req.transactionId}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-xs text-gray-500 whitespace-nowrap tabular-nums">
                          {format(req.createdAt, 'MMM dd, yyyy')}
                          <br />
                          {format(req.createdAt, 'p')}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold capitalize border ${STATUS_BADGE_MAP[req.status]}`}
                          >
                            {req.status === 'pending' && <Clock className="w-3 h-3" />}
                            {req.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                            {req.status === 'rejected' && <XCircle className="w-3 h-3" />}
                            {req.status}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {req.status === 'pending' ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleApprove(req)}
                                className="inline-flex items-center gap-1 bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReject(req)}
                                className="inline-flex items-center gap-1 bg-red-50 text-red-600 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">Processed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        </>
      ) : (
        <>
          {/* Mobile Card List (<768px) */}
          <div className="block md:hidden w-full min-w-0 space-y-3">
            {loading ? (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center text-gray-500 text-sm">
                <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin mx-auto mb-2" />
                Loading withdrawal requests...
              </div>
            ) : filteredWithdrawals.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center text-gray-500 text-sm">
                No withdrawal requests found.
              </div>
            ) : (
              filteredWithdrawals.map((w) => {
                const isBusy = processingId === w.id;
                const badgeClass =
                  w.status === 'paid'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : w.status === 'rejected'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';
                return (
                  <div
                    key={w.id}
                    className="w-full min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-gray-900 break-words leading-snug">
                          {w.creatorName}
                        </p>
                        <p className="text-xs text-gray-500 break-all mt-0.5">{w.creatorEmail}</p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold capitalize border ${badgeClass}`}
                      >
                        {w.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                        {w.status === 'pending' && <Clock className="w-3 h-3" />}
                        {w.status === 'rejected' && <XCircle className="w-3 h-3" />}
                        {w.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-gray-50">
                      <span className="font-mono font-semibold text-pink-700 break-all">
                        bKash: {w.bkashNumber}
                      </span>
                      <span className="font-bold text-sm text-[#0F172A] tabular-nums">
                        ৳{w.amount}
                      </span>
                    </div>

                    <p className="text-[11px] text-gray-500 tabular-nums">
                      {format(w.createdAt, 'MMM dd, yyyy')}
                    </p>

                    {w.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => { setTrxInput(''); setSenderInput(''); setPayoutTarget(w); }}
                          className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 bg-[#0D9488] text-white px-3 py-2 rounded-lg text-xs font-bold hover:bg-[#0F766E] transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUpdateWithdrawal(w, 'rejected')}
                          className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 bg-red-50 text-red-600 border border-red-200 px-3 py-2 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block w-full min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs font-bold text-gray-400 uppercase tracking-widest">
                <tr>
                  <th className="px-5 py-4">Creator</th>
                  <th className="px-5 py-4">bKash Number</th>
                  <th className="px-5 py-4 text-right">Amount</th>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                      <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin mx-auto mb-2" />
                      Loading withdrawal requests...
                    </td>
                  </tr>
                ) : filteredWithdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                      No withdrawal requests found.
                    </td>
                  </tr>
                ) : (
                  filteredWithdrawals.map((w) => {
                    const isBusy = processingId === w.id;
                    const badgeClass =
                      w.status === 'paid'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : w.status === 'rejected'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200';
                    return (
                      <tr key={w.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-5 py-4">
                          <p className="font-bold text-gray-900">{w.creatorName}</p>
                          <p className="text-xs text-gray-500">{w.creatorEmail}</p>
                        </td>
                        <td className="px-5 py-4 font-mono text-sm font-semibold text-pink-700">
                          {w.bkashNumber}
                        </td>
                        <td className="px-5 py-4 text-right font-bold text-[#0F172A] tabular-nums">
                          ৳{w.amount}
                        </td>
                        <td className="px-5 py-4 text-xs text-gray-500 whitespace-nowrap tabular-nums">
                          {format(w.createdAt, 'MMM dd, yyyy')}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold capitalize border ${badgeClass}`}
                          >
                            {w.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                            {w.status === 'pending' && <Clock className="w-3 h-3" />}
                            {w.status === 'rejected' && <XCircle className="w-3 h-3" />}
                            {w.status}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {w.status === 'pending' ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => { setTrxInput(''); setSenderInput(''); setPayoutTarget(w); }}
                                className="inline-flex items-center gap-1 bg-[#0D9488] text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-[#0F766E] transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Mark Paid
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleUpdateWithdrawal(w, 'rejected')}
                                className="inline-flex items-center gap-1 bg-red-50 text-red-600 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">{w.trxId ? `TrxID: ${w.trxId}` : 'Settled'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      {payoutTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-4 shadow-xl">
            <h3 className="font-bold text-gray-900">
              ৳{payoutTarget.amount} → {payoutTarget.creatorName}
            </h3>
            <p className="text-sm text-gray-500">bKash: {payoutTarget.bkashNumber}</p>
            <input
              autoFocus
              type="tel"
              value={senderInput}
              maxLength={14}
              onChange={(e) => setSenderInput(e.target.value)}
              placeholder="যে bKash নম্বর থেকে পাঠিয়েছেন"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono"
            />
            <input
              value={trxInput}
              maxLength={40}
              onChange={(e) => setTrxInput(e.target.value)}
              placeholder="bKash TrxID"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayoutTarget(null)} className="px-3 py-2 rounded-lg text-sm font-bold text-gray-600">
                Cancel
              </button>
              <button
                type="button"
                disabled={!trxInput.trim() || !senderInput.trim()}
                onClick={() => {
                  const target = payoutTarget;
                  setPayoutTarget(null);
                  void handleUpdateWithdrawal(target, 'paid', trxInput.trim(), senderInput.trim());
                }}
                className="bg-[#0D9488] text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
              >
                Confirm Paid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManagePayments;
