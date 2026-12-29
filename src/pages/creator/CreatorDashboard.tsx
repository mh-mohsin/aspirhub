import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { Blog, PaymentRequest, Test, WithdrawalRequest } from '../../types';
import CreateBlog from '../admin/CreateBlog';
import CreateTest from '../admin/CreateTest';
import ConfirmModal from '../../components/ConfirmModal';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  Edit2,
  Eye,
  LayoutDashboard,
  Loader2,
  Lock,
  Percent,
  Plus,
  Send,
  Smartphone,
  Trash2,
  TrendingUp,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { format } from 'date-fns';

const STATUS_BADGE: Record<string, string> = {
  published: 'bg-[#F0FDFA] text-[#0D9488] border-[#99F6E4]',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const CreatorDashboard = () => {
  const { user, profile, isAdmin, isCreator, loading: authLoading } = useAuth();
  const location = useLocation();

  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (authLoading || !user || !(isCreator || isAdmin)) return;

    let cancelled = false;
    const fetchContent = async () => {
      try {
        const [blogsSnap, testsByAuthorSnap, testsByCreatedBySnap] = await Promise.all([
          getDocs(query(collection(db, 'blogs'), where('authorId', '==', user.uid), limit(200))),
          getDocs(query(collection(db, 'tests'), where('authorId', '==', user.uid), limit(200))),
          getDocs(query(collection(db, 'tests'), where('createdBy', '==', user.uid), limit(200))),
        ]);

        if (cancelled) return;

        const blogList = blogsSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Blog))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        const testMap = new Map<string, Test>();
        testsByAuthorSnap.docs.forEach((d) => testMap.set(d.id, { id: d.id, ...d.data() } as Test));
        testsByCreatedBySnap.docs.forEach((d) => testMap.set(d.id, { id: d.id, ...d.data() } as Test));
        const testList = Array.from(testMap.values()).sort(
          (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
        );

        setBlogs(blogList);
        setTests(testList);
      } catch (err) {
        console.error('Error loading creator content:', err);
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    };

    void fetchContent();

    const paymentsQuery = query(
      collection(db, 'paymentRequests'),
      where('creatorId', '==', user.uid),
      limit(500)
    );
    const unsubPayments = onSnapshot(
      paymentsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as PaymentRequest))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setPayments(list);
      },
      (err) => {
        console.error('Error listening to creator sales:', err);
      }
    );

    const withdrawalsQuery = query(
      collection(db, 'withdrawals'),
      where('creatorId', '==', user.uid),
      limit(200)
    );
    const unsubWithdrawals = onSnapshot(
      withdrawalsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as WithdrawalRequest))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setWithdrawals(list);
      },
      (err) => {
        console.error('Error listening to creator withdrawals:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubPayments();
      unsubWithdrawals();
    };
  }, [user, isCreator, isAdmin, authLoading, location.pathname]);

  const commissionRate =
    typeof profile?.commissionRate === 'number' &&
    profile.commissionRate >= 0 &&
    profile.commissionRate <= 100
      ? profile.commissionRate
      : 80;

  const financials = useMemo(() => {
    const approvedSales = payments.filter((p) => p.status === 'approved');
    const grossSales = approvedSales.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const creatorEarnings = Math.round(grossSales * commissionRate) / 100;
    const platformCommission = Math.round((grossSales - creatorEarnings) * 100) / 100;

    const committedPayouts = withdrawals
      .filter((w) => w.status === 'paid' || w.status === 'pending')
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);
    const paidTotal = withdrawals
      .filter((w) => w.status === 'paid')
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);
    const pendingTotal = withdrawals
      .filter((w) => w.status === 'pending')
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);

    const availableBalance = Math.max(0, Math.round((creatorEarnings - committedPayouts) * 100) / 100);

    return {
      approvedCount: approvedSales.length,
      grossSales,
      creatorEarnings,
      platformCommission,
      committedPayouts,
      paidTotal,
      pendingTotal,
      availableBalance,
    };
  }, [payments, withdrawals, commissionRate]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-500">
        Loading Creator Studio...
      </div>
    );
  }

  if (!user || !(isCreator || isAdmin)) {
    return <Navigate to="/become-creator" replace />;
  }

  const sidebarLinks = [
    { name: 'Overview & Earnings', path: '/creator', icon: LayoutDashboard },
    { name: 'My Study Notes', path: '/creator/notes', icon: BookOpen, count: blogs.length },
    { name: 'My MCQ Tests', path: '/creator/tests', icon: ClipboardCheck, count: tests.length },
  ];

  return (
    <div className="w-full min-w-0 flex flex-col lg:flex-row gap-8 min-h-[calc(100vh-200px)] pb-12">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 min-w-0 shrink-0 space-y-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
          <div className="px-2">
            <p className="text-[11px] font-bold text-[#0D9488] uppercase tracking-wider">
              Creator Studio
            </p>
            <p className="text-sm font-bold text-[#0F172A] truncate mt-0.5">
              {profile?.displayName || user.displayName || 'Creator'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Share: {commissionRate}% Creator / {100 - commissionRate}% Platform
            </p>
          </div>

          <nav className="space-y-1">
            {sidebarLinks.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.path === '/creator'
                  ? location.pathname === '/creator' || location.pathname === '/creator/dashboard'
                  : location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {link.name}
                  </span>
                  {typeof link.count === 'number' ? (
                    <span
                      className={`text-xs tabular-nums font-semibold ${
                        isActive ? 'text-[#5EEAD4]' : 'text-slate-400'
                      }`}
                    >
                      {link.count}
                    </span>
                  ) : (
                    isActive && <ChevronRight className="w-4 h-4 text-[#5EEAD4]" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] p-5 rounded-2xl text-white space-y-3">
          <h3 className="text-sm font-bold">Publish New Content</h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Publish free or premium notes and MCQ tests and earn {commissionRate}% on every sale.
          </p>
          <div className="space-y-2">
            <Link
              to="/creator/create-blog"
              className="flex items-center gap-2 bg-[#0D9488] hover:bg-[#0F766E] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> New Study Note
            </Link>
            <Link
              to="/creator/create-test"
              className="flex items-center gap-2 bg-white/10 hover:bg-white/20 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> New MCQ Test
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <Routes>
          <Route
            path="/"
            element={
              <CreatorOverview
                userId={user.uid}
                creatorName={profile?.displayName || user.displayName || 'Creator'}
                creatorEmail={user.email || profile?.email || ''}
                commissionRate={commissionRate}
                initialBio={profile?.creatorBio || ''}
                financials={financials}
                withdrawals={withdrawals}
                payments={payments}
                notesCount={blogs.length}
                testsCount={tests.length}
              />
            }
          />
          <Route path="/dashboard" element={<Navigate to="/creator" replace />} />
          <Route
            path="/notes"
            element={
              <CreatorNotes
                blogs={blogs}
                loading={dataLoading}
                onDeleted={(id) => setBlogs((prev) => prev.filter((b) => b.id !== id))}
              />
            }
          />
          <Route
            path="/tests"
            element={
              <CreatorTests
                tests={tests}
                loading={dataLoading}
                onDeleted={(id) => setTests((prev) => prev.filter((t) => t.id !== id))}
              />
            }
          />
          <Route
            path="/create-blog"
            element={<CreateBlog mode="creator" returnPath="/creator/notes" />}
          />
          <Route
            path="/edit-blog/:id"
            element={<CreateBlog mode="creator" returnPath="/creator/notes" />}
          />
          <Route
            path="/create-test"
            element={<CreateTest mode="creator" returnPath="/creator/tests" />}
          />
          <Route
            path="/edit-test/:id"
            element={<CreateTest mode="creator" returnPath="/creator/tests" />}
          />
        </Routes>
      </div>
    </div>
  );
};

interface CreatorOverviewProps {
  userId: string;
  creatorName: string;
  creatorEmail: string;
  commissionRate: number;
  initialBio: string;
  financials: {
    approvedCount: number;
    grossSales: number;
    creatorEarnings: number;
    platformCommission: number;
    committedPayouts: number;
    paidTotal: number;
    pendingTotal: number;
    availableBalance: number;
  };
  withdrawals: WithdrawalRequest[];
  payments: PaymentRequest[];
  notesCount: number;
  testsCount: number;
}

const CreatorOverview: React.FC<CreatorOverviewProps> = ({
  userId,
  creatorName,
  creatorEmail,
  commissionRate,
  initialBio,
  financials,
  withdrawals,
  payments,
  notesCount,
  testsCount,
}) => {
  const [bkashNumber, setBkashNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [bio, setBio] = useState(initialBio);
  const [savingBio, setSavingBio] = useState(false);
  const [bioSaved, setBioSaved] = useState(false);

  useEffect(() => {
    setBio(initialBio);
  }, [initialBio]);

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFeedback(null);

    const cleanPhone = bkashNumber.trim();
    const numericAmount = parseFloat(amount);

    if (cleanPhone.length < 8 || cleanPhone.length > 20) {
      setFeedback({ type: 'error', message: 'Please enter a valid bKash number.' });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 50) {
      setFeedback({ type: 'error', message: 'Minimum withdrawal amount is ৳50.' });
      return;
    }
    if (numericAmount > financials.availableBalance) {
      setFeedback({
        type: 'error',
        message: `Insufficient balance. Your available balance is ৳${financials.availableBalance.toFixed(2)}.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'withdrawals'), {
        creatorId: userId,
        creatorName: creatorName.slice(0, 120),
        creatorEmail: creatorEmail.slice(0, 200),
        amount: Math.round(numericAmount * 100) / 100,
        bkashNumber: cleanPhone,
        status: 'pending',
        createdAt: Date.now(),
      });
      setBkashNumber('');
      setAmount('');
      setFeedback({
        type: 'success',
        message: 'Your bKash withdrawal request has been submitted. An admin will review and process it shortly.',
      });
    } catch (err) {
      console.error('Error creating withdrawal request:', err);
      try {
        handleFirestoreError(err, OperationType.CREATE, 'withdrawals');
      } catch {
        setFeedback({ type: 'error', message: 'Failed to submit withdrawal request.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBio = async () => {
    if (savingBio) return;
    setSavingBio(true);
    setBioSaved(false);
    try {
      const cleanBio = bio.trim().slice(0, 1500);
      await Promise.all([
        setDoc(doc(db, 'users', userId), { creatorBio: cleanBio }, { merge: true }),
        setDoc(
          doc(db, 'publicCreators', userId),
          {
            uid: userId,
            displayName: creatorName.slice(0, 120),
            bio: cleanBio,
            updatedAt: Date.now(),
          },
          { merge: true }
        ),
      ]);
      setBioSaved(true);
      setTimeout(() => setBioSaved(false), 2500);
    } catch (err) {
      console.error('Error saving creator bio:', err);
    } finally {
      setSavingBio(false);
    }
  };

  const approvedSales = payments.filter((p) => p.status === 'approved').slice(0, 8);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
          Creator Overview & Earnings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Sales and earnings summary across your {notesCount} published notes and {testsCount} MCQ tests.
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Gross Sales</span>
            <TrendingUp className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <p className="text-2xl font-bold text-[#0F172A] tabular-nums">
            ৳{financials.grossSales.toFixed(0)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {financials.approvedCount} verified sales
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Creator Earnings ({commissionRate}%)</span>
            <Wallet className="w-4 h-4 text-[#0D9488]" />
          </div>
          <p className="text-2xl font-bold text-[#0D9488] tabular-nums">
            ৳{financials.creatorEarnings.toFixed(2)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Your net share</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Platform Fee ({100 - commissionRate}%)</span>
            <Percent className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-700 tabular-nums">
            ৳{financials.platformCommission.toFixed(2)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Service fee</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Withdrawn / Pending</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 tabular-nums">
            ৳{financials.committedPayouts.toFixed(2)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
            Paid: ৳{financials.paidTotal} · Pending: ৳{financials.pendingTotal}
          </p>
        </div>

        <div className="bg-[#0F172A] text-white rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-300 text-xs font-medium mb-2">
            <span>Available Balance</span>
            <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
          </div>
          <p className="text-2xl font-bold text-[#5EEAD4] tabular-nums">
            ৳{financials.availableBalance.toFixed(2)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Ready for bKash payout</p>
        </div>
      </div>

      {/* Withdrawal Form & Public Bio */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <form
          onSubmit={handleWithdrawalSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-pink-600" />
              Request bKash Withdrawal
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Request a bKash payout from ৳50 up to your available balance (৳{financials.availableBalance.toFixed(2)}).
            </p>
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs leading-relaxed ${
                feedback.type === 'success'
                  ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                bKash Personal Number
              </label>
              <input
                type="tel"
                required
                value={bkashNumber}
                onChange={(e) => setBkashNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Amount (BDT ৳)</label>
              <input
                type="number"
                required
                min="50"
                step="1"
                max={financials.availableBalance > 0 ? financials.availableBalance : undefined}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 200"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || financials.availableBalance < 50}
            className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</>
            ) : (
              <><Send className="w-4 h-4" /> Submit Withdrawal Request</>
            )}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Public Creator Bio</h2>
            <p className="text-xs text-slate-500 mt-1">
              This bio is shown to students in the <Link to="/creators" className="text-[#0D9488] underline">/creators</Link> directory.
            </p>
          </div>
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Write about your academic background and teaching experience..."
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm leading-relaxed focus:ring-2 focus:ring-[#0D9488] outline-none"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleSaveBio()}
              disabled={savingBio}
              className="inline-flex items-center gap-2 bg-[#1E3A8A] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#0F172A] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {savingBio ? 'Saving...' : 'Save Bio'}
            </button>
            {bioSaved && (
              <span className="text-xs font-semibold text-[#0D9488] inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Withdrawal History */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-[#0F172A]">Withdrawal History</h2>
        </div>
        {/* Mobile Card List (<768px) */}
        <div className="block md:hidden w-full min-w-0 p-4 space-y-3">
          {withdrawals.length === 0 ? (
            <p className="py-6 text-center text-slate-400 text-xs">No withdrawal requests yet.</p>
          ) : (
            withdrawals.map((w) => (
              <div
                key={w.id}
                className="w-full min-w-0 rounded-xl border border-slate-200 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-base font-bold text-[#0F172A] tabular-nums">
                    ৳{w.amount}
                  </span>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                      STATUS_BADGE[w.status] || STATUS_BADGE.pending
                    }`}
                  >
                    {w.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                    {w.status === 'pending' && <Clock className="w-3 h-3" />}
                    {w.status === 'rejected' && <XCircle className="w-3 h-3" />}
                    {w.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono text-[#0F172A] break-all">bKash: {w.bkashNumber}</span>
                  <span className="tabular-nums">{format(w.createdAt, 'MMM dd, yyyy')}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">bKash Number</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {withdrawals.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-slate-400 text-xs">
                    No withdrawal requests yet.
                  </td>
                </tr>
              ) : (
                withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td className="px-5 py-3 text-xs text-slate-600 tabular-nums">
                      {format(w.createdAt, 'MMM dd, yyyy')}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-[#0F172A]">{w.bkashNumber}</td>
                    <td className="px-5 py-3 text-right font-bold text-[#0F172A] tabular-nums">
                      ৳{w.amount}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                          STATUS_BADGE[w.status] || STATUS_BADGE.pending
                        }`}
                      >
                        {w.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                        {w.status === 'pending' && <Clock className="w-3 h-3" />}
                        {w.status === 'rejected' && <XCircle className="w-3 h-3" />}
                        {w.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Verified Sales */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-[#0F172A]">Recent Verified Sales</h2>
        </div>
        {/* Mobile Card List (<768px) */}
        <div className="block md:hidden w-full min-w-0 p-4 space-y-3">
          {approvedSales.length === 0 ? (
            <p className="py-6 text-center text-slate-400 text-xs">No approved sales yet.</p>
          ) : (
            approvedSales.map((s) => {
              const share = Math.round(Number(s.amount || 0) * commissionRate) / 100;
              return (
                <div
                  key={s.id}
                  className="w-full min-w-0 rounded-xl border border-slate-200 p-3.5 space-y-2"
                >
                  <p className="font-medium text-sm text-[#0F172A] break-words leading-snug">
                    {s.itemTitle || s.testTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold uppercase text-[10px]">
                      {s.itemType === 'blog' ? 'Note' : 'Test'}
                    </span>
                    <span className="tabular-nums">{format(s.createdAt, 'MMM dd, yyyy')}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-600 tabular-nums">
                      Total: <strong className="text-[#0F172A]">৳{s.amount}</strong>
                    </span>
                    <span className="text-[#0D9488] font-bold tabular-nums">
                      Your Share ({commissionRate}%): ৳{share.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Your Share ({commissionRate}%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {approvedSales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400 text-xs">
                    No approved sales yet.
                  </td>
                </tr>
              ) : (
                approvedSales.map((s) => {
                  const share = Math.round(Number(s.amount || 0) * commissionRate) / 100;
                  return (
                    <tr key={s.id}>
                      <td className="px-5 py-3 font-medium text-[#0F172A] min-w-[180px] max-w-[300px] whitespace-normal break-words leading-snug">
                        {s.itemTitle || s.testTitle}
                      </td>
                      <td className="px-5 py-3 text-xs uppercase text-slate-500 font-semibold">
                        {s.itemType === 'blog' ? 'Note' : 'Test'}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
                        {format(s.createdAt, 'MMM dd, yyyy')}
                      </td>
                      <td className="px-5 py-3 text-right font-medium text-[#0F172A] tabular-nums">
                        ৳{s.amount}
                      </td>
                      <td className="px-5 py-3 text-right font-bold text-[#0D9488] tabular-nums">
                        ৳{share.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const CreatorNotes: React.FC<{
  blogs: Blog[];
  loading: boolean;
  onDeleted: (id: string) => void;
}> = ({ blogs, loading, onDeleted }) => {
  const [confirmTarget, setConfirmTarget] = useState<Blog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    if (type === 'success') {
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4000);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'blogs', confirmTarget.id));
      onDeleted(confirmTarget.id);
      const deletedTitle = confirmTarget.title;
      setConfirmTarget(null);
      showToast('success', `Deleted study note "${deletedTitle}".`);
    } catch (err: any) {
      console.error('Error deleting blog:', err);
      setConfirmTarget(null);
      const msg = err?.code === 'permission-denied'
        ? 'You do not have permission to delete this study note.'
        : 'Failed to delete study note. Please try again.';
      showToast('error', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">My Study Notes</h2>
          <p className="text-xs text-slate-500 mt-0.5">Manage your Markdown and HTML study notes.</p>
        </div>
        <Link
          to="/creator/create-blog"
          className="inline-flex items-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
        >
          <Plus className="w-4 h-4" /> Write New Note
        </Link>
      </div>
      {toast && (
        <div
          className={`mx-6 mt-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Mobile Card List (<768px) */}
      <div className="block md:hidden w-full min-w-0 p-4 space-y-3">
        {loading ? (
          <div className="py-10 text-center text-slate-400 text-sm">Loading study notes...</div>
        ) : blogs.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-sm">
            You have not published any study notes yet.
          </div>
        ) : (
          blogs.map((blog) => {
            const status = blog.status || 'published';
            return (
              <div
                key={blog.id}
                className="w-full min-w-0 rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <p className="font-semibold text-sm text-[#0F172A] break-words leading-snug min-w-0 flex-1">
                    {blog.title}
                  </p>
                  <span
                    className={`shrink-0 inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${
                      STATUS_BADGE[status] || STATUS_BADGE.published
                    }`}
                  >
                    {status}
                  </span>
                </div>
                <div className="text-xs font-semibold">
                  {blog.isPremium ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 tabular-nums">
                      <Lock className="w-3 h-3" /> Premium · ৳{blog.price || 0}
                    </span>
                  ) : (
                    <span className="text-[#0D9488]">Free</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    to={`/blog/${blog.id}`}
                    className="flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-blue-50 text-[#1E3A8A] rounded-lg text-xs font-semibold hover:bg-blue-100"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </Link>
                  <Link
                    to={`/creator/edit-blog/${blog.id}`}
                    className="flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-amber-50 text-amber-700 rounded-lg text-xs font-semibold hover:bg-amber-100"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(blog)}
                    className="flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-red-50 text-red-600 rounded-lg text-xs font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block w-full overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-100">
            <tr>
              <th className="px-5 py-3.5">Title</th>
              <th className="px-5 py-3.5">Type</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-5 py-12 text-center text-slate-400">
                  Loading study notes...
                </td>
              </tr>
            ) : blogs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-12 text-center text-slate-500">
                  You have not published any study notes yet.
                </td>
              </tr>
            ) : (
              blogs.map((blog) => {
                const status = blog.status || 'published';
                return (
                  <tr key={blog.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-4 font-semibold text-[#0F172A] min-w-[180px] max-w-[340px] whitespace-normal break-words leading-snug">
                      {blog.title}
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold">
                      {blog.isPremium ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 tabular-nums">
                          <Lock className="w-3 h-3" /> ৳{blog.price || 0}
                        </span>
                      ) : (
                        <span className="text-[#0D9488]">Free</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                          STATUS_BADGE[status] || STATUS_BADGE.published
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/blog/${blog.id}`}
                          className="p-1.5 bg-blue-50 text-[#1E3A8A] rounded-lg hover:bg-blue-100"
                          title="View Note"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <Link
                          to={`/creator/edit-blog/${blog.id}`}
                          className="p-1.5 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100"
                          title="Edit Note"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(blog)}
                          className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 cursor-pointer"
                          title="Delete Note"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmTarget)}
        title="Delete Study Note"
        message={
          <>
            Are you sure you want to delete &ldquo;
            <span className="font-semibold text-[#0F172A]">{confirmTarget?.title}</span>&rdquo;?
            This action cannot be undone.
          </>
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

const CreatorTests: React.FC<{
  tests: Test[];
  loading: boolean;
  onDeleted: (id: string) => void;
}> = ({ tests, loading, onDeleted }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Test | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    if (type === 'success') {
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4000);
    }
  };

  const handleCopyLink = (id: string) => {
    const link = `${window.location.origin}/test/${id}`;
    void navigator.clipboard.writeText(link).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'tests', confirmTarget.id));
      onDeleted(confirmTarget.id);
      const deletedTitle = confirmTarget.title;
      setConfirmTarget(null);
      showToast('success', `Deleted MCQ test "${deletedTitle}".`);
    } catch (err: any) {
      console.error('Error deleting test:', err);
      setConfirmTarget(null);
      const msg = err?.code === 'permission-denied'
        ? 'You do not have permission to delete this MCQ test.'
        : 'Failed to delete MCQ test. Please try again.';
      showToast('error', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">My MCQ Tests</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create timed MCQ exams manually or by uploading an HTML question sheet.
          </p>
        </div>
        <Link
          to="/creator/create-test"
          className="inline-flex items-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
        >
          <Plus className="w-4 h-4" /> New MCQ Test
        </Link>
      </div>
      {toast && (
        <div
          className={`mx-6 mt-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Mobile Card List (<768px) */}
      <div className="block md:hidden w-full min-w-0 p-4 space-y-3">
        {loading ? (
          <div className="py-10 text-center text-slate-400 text-sm">Loading MCQ tests...</div>
        ) : tests.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-sm">
            You have not created any MCQ tests yet.
          </div>
        ) : (
          tests.map((test) => {
            const status = test.status || 'published';
            return (
              <div
                key={test.id}
                className="w-full min-w-0 rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <p className="font-semibold text-sm text-[#0F172A] break-words leading-snug min-w-0 flex-1">
                    {test.title}
                  </p>
                  <span
                    className={`shrink-0 inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${
                      STATUS_BADGE[status] || STATUS_BADGE.published
                    }`}
                  >
                    {status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-medium tabular-nums">
                    {test.questions.length} Qs · {test.timeLimit}m
                  </span>
                  {test.isPremium ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-700 font-semibold tabular-nums">
                      <Lock className="w-3 h-3" /> ৳{test.price || 0}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#F0FDFA] text-[#0D9488] font-semibold">
                      Free
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(test.id)}
                    className={`flex-1 min-w-[85px] inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      copiedId === test.id
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-[#F0FDFA] text-[#0D9488] hover:bg-[#CCFBF1]'
                    }`}
                  >
                    {copiedId === test.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </>
                    )}
                  </button>
                  <Link
                    to={`/test/${test.id}`}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-blue-50 text-[#1E3A8A] rounded-lg text-xs font-semibold hover:bg-blue-100"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </Link>
                  <Link
                    to={`/creator/edit-test/${test.id}`}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-amber-50 text-amber-700 rounded-lg text-xs font-semibold hover:bg-amber-100"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(test)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-red-50 text-red-600 rounded-lg text-xs font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block w-full overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-100">
            <tr>
              <th className="px-5 py-3.5">Title</th>
              <th className="px-5 py-3.5">Questions</th>
              <th className="px-5 py-3.5">Type</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-slate-400">
                  Loading MCQ tests...
                </td>
              </tr>
            ) : tests.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                  You have not created any MCQ tests yet.
                </td>
              </tr>
            ) : (
              tests.map((test) => {
                const status = test.status || 'published';
                return (
                  <tr key={test.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-4 font-semibold text-[#0F172A] min-w-[180px] max-w-[300px] whitespace-normal break-words leading-snug">
                      {test.title}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600 tabular-nums">
                      {test.questions.length} Qs · {test.timeLimit}m
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold">
                      {test.isPremium ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 tabular-nums">
                          <Lock className="w-3 h-3" /> ৳{test.price || 0}
                        </span>
                      ) : (
                        <span className="text-[#0D9488]">Free</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                          STATUS_BADGE[status] || STATUS_BADGE.published
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(test.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            copiedId === test.id
                              ? 'bg-[#0D9488] text-white'
                              : 'bg-[#F0FDFA] text-[#0D9488] hover:bg-[#CCFBF1]'
                          }`}
                        >
                          {copiedId === test.id ? (
                            <><Check className="w-3.5 h-3.5" /> Copied</>
                          ) : (
                            <><Copy className="w-3.5 h-3.5" /> Link</>
                          )}
                        </button>
                        <Link
                          to={`/test/${test.id}`}
                          className="p-1.5 bg-blue-50 text-[#1E3A8A] rounded-lg hover:bg-blue-100"
                          title="View Test"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <Link
                          to={`/creator/edit-test/${test.id}`}
                          className="p-1.5 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100"
                          title="Edit Test"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(test)}
                          className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 cursor-pointer"
                          title="Delete Test"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmTarget)}
        title="Delete MCQ Test"
        message={
          <>
            Are you sure you want to delete &ldquo;
            <span className="font-semibold text-[#0F172A]">{confirmTarget?.title}</span>&rdquo;?
            This action cannot be undone.
          </>
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

export default CreatorDashboard;
