import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  ClipboardCheck,
  Plus,
  Settings,
  Users,
  ChevronRight,
  Trash2,
  Edit2,
  Eye,
  Copy,
  Check,
  CreditCard,
  BadgeCheck,
  Star,
  UserCog,
  Crown,
} from 'lucide-react';
import { collection, query, getDocs, deleteDoc, doc, orderBy, where, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Test, Blog, TestResult, ContentStatus } from '../types';
import CreateTest from './admin/CreateTest';
import CreateBlog from './admin/CreateBlog';
import ViewResults from './admin/ViewResults';
import ManagePayments from './admin/ManagePayments';
import ManageCreators from './admin/ManageCreators';
import ManageUsers from './admin/ManageUsers';
import SiteSettings from './admin/SiteSettings';
import ConfirmModal from '../components/ConfirmModal';

const AdminDashboard = () => {
  const location = useLocation();
  const [stats, setStats] = useState({
    tests: 0,
    blogs: 0,
    results: 0,
    users: 0,
    pendingPayments: 0,
    pendingWithdrawals: 0,
    pendingCreators: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [
          testsSnap,
          blogsSnap,
          resultsSnap,
          usersSnap,
          pendingPaymentsSnap,
          pendingWithdrawalsSnap,
          pendingCreatorsSnap,
        ] = await Promise.all([
          getDocs(collection(db, 'tests')),
          getDocs(collection(db, 'blogs')),
          getDocs(collection(db, 'results')),
          getDocs(collection(db, 'users')),
          getDocs(query(collection(db, 'paymentRequests'), where('status', '==', 'pending'))),
          getDocs(query(collection(db, 'withdrawals'), where('status', '==', 'pending'))),
          getDocs(query(collection(db, 'creatorApplications'), where('status', '==', 'pending'))),
        ]);
        setStats({
          tests: testsSnap.size,
          blogs: blogsSnap.size,
          results: resultsSnap.size,
          users: usersSnap.size,
          pendingPayments: pendingPaymentsSnap.size,
          pendingWithdrawals: pendingWithdrawalsSnap.size,
          pendingCreators: pendingCreatorsSnap.size,
        });
      } catch (error) {
        console.error('Error fetching admin stats:', error);
      }
    };
    void fetchStats();
  }, [location.pathname]);

  const sidebarLinks = [
    { name: 'Overview', path: '/admin', icon: LayoutDashboard },
    { name: 'Manage Tests', path: '/admin/tests', icon: ClipboardCheck },
    { name: 'Manage Notes', path: '/admin/blogs', icon: FileText },
    { name: 'Manage Users', path: '/admin/users', icon: UserCog },
    { name: 'Creator Approvals', path: '/admin/creators', icon: BadgeCheck, badge: stats.pendingCreators },
    { name: 'View Results', path: '/admin/results', icon: Users },
    {
      name: 'Manage Payments',
      path: '/admin/payments',
      icon: CreditCard,
      badge: stats.pendingPayments + stats.pendingWithdrawals,
    },
    { name: 'Site Settings', path: '/admin/settings', icon: Settings },
  ];

  return (
    <div className="w-full min-w-0 flex flex-col md:flex-row gap-8 min-h-[calc(100vh-200px)]">
      {/* Sidebar */}
      <aside className="w-full md:w-72 min-w-0 space-y-4 shrink-0">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 px-2">
            Admin Panel
          </h2>
          <nav className="space-y-1">
            {sidebarLinks.map((link) => {
              const Icon = link.icon;
              const isActive = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{link.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {typeof link.badge === 'number' && link.badge > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold leading-none tabular-nums ${
                          isActive
                            ? 'bg-[#0D9488] text-white'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {link.badge}
                      </span>
                    )}
                    {isActive && <ChevronRight className="w-4 h-4" />}
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="bg-[#0F172A] p-5 rounded-2xl text-white">
          <h3 className="text-sm font-bold mb-1">Quick Actions</h3>
          <p className="text-xs text-slate-300 mb-4">Create new content right away</p>
          <div className="space-y-2">
            <Link
              to="/admin/create-test"
              className="flex items-center justify-center gap-2 bg-[#0D9488] hover:bg-[#0F766E] px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> New MCQ Test
            </Link>
            <Link
              to="/admin/create-blog"
              className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> New Study Note
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <Routes>
          <Route path="/" element={<AdminOverview stats={stats} />} />
          <Route path="/tests" element={<ManageTests />} />
          <Route path="/blogs" element={<ManageBlogs />} />
          <Route path="/users" element={<ManageUsers />} />
          <Route path="/settings" element={<SiteSettings />} />
          <Route path="/create-test" element={<CreateTest />} />
          <Route path="/edit-test/:id" element={<CreateTest />} />
          <Route path="/create-blog" element={<CreateBlog />} />
          <Route path="/edit-blog/:id" element={<CreateBlog />} />
          <Route path="/results" element={<ViewResults />} />
          <Route
            path="/creators"
            element={
              <ManageCreators
                onPendingCountChange={(count) =>
                  setStats((prev) => ({ ...prev, pendingCreators: count }))
                }
              />
            }
          />
          <Route
            path="/payments"
            element={
              <ManagePayments
                onPendingCountChange={(count) =>
                  setStats((prev) => ({ ...prev, pendingPayments: count }))
                }
                onPendingWithdrawalsChange={(count) =>
                  setStats((prev) => ({ ...prev, pendingWithdrawals: count }))
                }
              />
            }
          />
        </Routes>
      </main>
    </div>
  );
};

const AdminOverview = ({ stats }: { stats: any }) => (
  <div className="space-y-8">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[
        { label: 'Total MCQ Tests', value: stats.tests, icon: ClipboardCheck, color: 'bg-[#1E3A8A]' },
        { label: 'Total Study Notes', value: stats.blogs, icon: FileText, color: 'bg-[#0D9488]' },
        { label: 'Test Submissions', value: stats.results, icon: Users, color: 'bg-[#0F172A]' },
        { label: 'Registered Users', value: stats.users, icon: UserCog, color: 'bg-amber-600' },
      ].map((stat, i) => (
        <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className={`${stat.color} w-10 h-10 rounded-xl flex items-center justify-center mb-3 text-white`}>
            <stat.icon className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-slate-500">{stat.label}</p>
          <p className="text-2xl font-bold text-[#0F172A] mt-1 tabular-nums">{stat.value}</p>
        </div>
      ))}
    </div>

    <div className="bg-white p-7 rounded-2xl border border-slate-200">
      <h3 className="text-xl font-bold text-[#0F172A] mb-2">Welcome back, Admin</h3>
      <p className="text-slate-600 text-sm leading-relaxed">
        Manage MCQ tests, study notes, user roles, bKash payment verifications, creator applications,
        and platform-wide settings for AspirHub from this dashboard.
      </p>
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          to="/admin/create-test"
          className="p-4 border border-slate-200 rounded-xl hover:border-[#0D9488] hover:bg-[#F0FDFA] transition-colors"
        >
          <h4 className="font-bold text-[#0F172A] text-sm">New MCQ Test</h4>
          <p className="text-xs text-slate-500 mt-1">Upload HTML or add questions manually.</p>
        </Link>
        <Link
          to="/admin/create-blog"
          className="p-4 border border-slate-200 rounded-xl hover:border-[#0D9488] hover:bg-[#F0FDFA] transition-colors"
        >
          <h4 className="font-bold text-[#0F172A] text-sm">New Study Note</h4>
          <p className="text-xs text-slate-500 mt-1">Publish BJS and BBC subject-wise notes.</p>
        </Link>
        <Link
          to="/admin/users"
          className="p-4 border border-slate-200 rounded-xl hover:border-[#0D9488] hover:bg-[#F0FDFA] transition-colors"
        >
          <h4 className="font-bold text-[#0F172A] text-sm">Manage Users</h4>
          <p className="text-xs text-slate-500 mt-1">Update roles and suspend or restore accounts.</p>
        </Link>
        <Link
          to="/admin/settings"
          className="p-4 border border-slate-200 rounded-xl hover:border-[#0D9488] hover:bg-[#F0FDFA] transition-colors"
        >
          <h4 className="font-bold text-[#0F172A] text-sm">Site Settings</h4>
          <p className="text-xs text-slate-500 mt-1">Announcement banner, bKash number & maintenance.</p>
        </Link>
      </div>
    </div>
  </div>
);

const ManageTests = () => {
  const [tests, setTests] = useState<(Test & { submissionCount: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<(Test & { submissionCount: number }) | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const fetchTests = async () => {
      const q = query(collection(db, 'tests'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const testsData = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Test));

      const resultsSnap = await getDocs(collection(db, 'results'));
      const results = resultsSnap.docs.map((d) => d.data() as TestResult);

      const testsWithCounts = testsData.map((test) => ({
        ...test,
        submissionCount: results.filter((r) => r.testId === test.id).length,
      }));

      setTests(testsWithCounts);
      setLoading(false);
    };
    void fetchTests();
  }, []);

  const flashNotice = (message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  };

  const handleCopyLink = (id: string) => {
    const baseUrl = window.location.origin || '';
    const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    const link = `${cleanBaseUrl}/test/${id}`;

    navigator.clipboard
      .writeText(link)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
      })
      .catch(() => {
        flashNotice(`Copy this link: ${link}`);
      });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'tests', pendingDelete.id));
      const deletedTitle = pendingDelete.title;
      setTests((prev) => prev.filter((t) => t.id !== pendingDelete.id));
      setPendingDelete(null);
      flashNotice(`Deleted test "${deletedTitle}".`);
    } catch (error) {
      console.error('Error deleting test:', error);
      setPendingDelete(null);
      flashNotice('Failed to delete test. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: ContentStatus) => {
    try {
      await updateDoc(doc(db, 'tests', id), { status: nextStatus });
      setTests((prev) => prev.map((t) => (t.id === id ? { ...t, status: nextStatus } : t)));
      flashNotice('Status updated.');
    } catch (error) {
      console.error('Error updating test status:', error);
      flashNotice('Failed to update status.');
    }
  };

  const handleToggleFeatured = async (test: Test) => {
    const nextFeatured = !test.isFeatured;
    try {
      await updateDoc(doc(db, 'tests', test.id), { isFeatured: nextFeatured });
      setTests((prev) =>
        prev.map((t) => (t.id === test.id ? { ...t, isFeatured: nextFeatured } : t))
      );
      flashNotice(nextFeatured ? 'Test marked as featured.' : 'Removed from featured.');
    } catch (error) {
      console.error('Error toggling featured test:', error);
      flashNotice('Failed to update featured status.');
    }
  };

  const handleTogglePremium = async (test: Test) => {
    const nextPremium = !test.isPremium;
    const nextPrice = nextPremium ? (test.price && test.price > 0 ? test.price : 50) : 0;
    try {
      await updateDoc(doc(db, 'tests', test.id), { isPremium: nextPremium, price: nextPrice });
      setTests((prev) =>
        prev.map((t) =>
          t.id === test.id ? { ...t, isPremium: nextPremium, price: nextPrice } : t
        )
      );
      flashNotice(nextPremium ? 'Test set to Premium.' : 'Test set to Free.');
    } catch (error) {
      console.error('Error toggling premium test:', error);
      flashNotice('Failed to update pricing status.');
    }
  };

  const handleSavePrice = async (test: Test) => {
    const raw = Number(priceDrafts[test.id] ?? test.price ?? 0);
    const nextPrice = Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : 0;
    try {
      await updateDoc(doc(db, 'tests', test.id), {
        isPremium: nextPrice > 0,
        price: nextPrice,
      });
      setTests((prev) =>
        prev.map((t) =>
          t.id === test.id ? { ...t, isPremium: nextPrice > 0, price: nextPrice } : t
        )
      );
      setEditingPriceId(null);
      flashNotice('Price updated.');
    } catch (error) {
      console.error('Error saving test price:', error);
      flashNotice('Failed to update price.');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#0F172A]">Manage MCQ Tests</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Control featured placement, free/premium pricing, and publication status
          </p>
        </div>
        <Link
          to="/admin/create-test"
          className="inline-flex items-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
        >
          <Plus className="w-4 h-4" /> New Test
        </Link>
      </div>
      {notice && (
        <div
          role="status"
          className={`mx-5 mt-4 px-4 py-2.5 rounded-xl text-xs font-semibold border ${
            notice.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]'
          }`}
        >
          {notice.message}
        </div>
      )}
      {/* Mobile Card List (<768px) */}
      <div className="block md:hidden w-full min-w-0 p-4 space-y-3">
        {loading ? (
          <div className="py-10 text-center text-slate-500 text-sm">Loading tests...</div>
        ) : tests.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-sm">No MCQ tests found.</div>
        ) : (
          tests.map((test) => (
            <div
              key={test.id}
              className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-[#0F172A] break-words leading-snug">
                    {test.title}
                  </p>
                  {test.authorName && (
                    <p className="text-xs text-slate-400 mt-0.5 break-words">{test.authorName}</p>
                  )}
                </div>
                <button
                  onClick={() => void handleToggleFeatured(test)}
                  title={test.isFeatured ? 'Remove from featured' : 'Mark as featured'}
                  className={`shrink-0 p-1.5 rounded-lg transition-colors ${
                    test.isFeatured
                      ? 'bg-amber-100 text-amber-600'
                      : 'bg-slate-100 text-slate-400 hover:text-amber-500'
                  }`}
                >
                  <Star className={`w-4 h-4 ${test.isFeatured ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={test.status || 'published'}
                  onChange={(e) =>
                    void handleStatusChange(test.id, e.target.value as ContentStatus)
                  }
                  className="text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white outline-none focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="published">Published</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>
                <button
                  onClick={() => void handleTogglePremium(test)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    test.isPremium
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]'
                  }`}
                >
                  {test.isPremium ? <Crown className="w-3 h-3" /> : null}
                  {test.isPremium ? 'Premium' : 'Free'}
                </button>
                {editingPriceId === test.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      value={priceDrafts[test.id] ?? String(test.price ?? 0)}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({ ...prev, [test.id]: e.target.value }))
                      }
                      className="w-16 px-2 py-1 text-xs border border-slate-300 rounded-lg tabular-nums outline-none"
                    />
                    <button
                      onClick={() => void handleSavePrice(test)}
                      className="px-2 py-1 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  test.isPremium && (
                    <button
                      onClick={() => {
                        setPriceDrafts((prev) => ({
                          ...prev,
                          [test.id]: String(test.price ?? 50),
                        }));
                        setEditingPriceId(test.id);
                      }}
                      className="text-xs font-bold text-[#0F172A] hover:text-[#0D9488] tabular-nums underline decoration-dotted"
                    >
                      ৳{test.price ?? 0}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100 tabular-nums">
                <span>
                  {test.questions.length} Qs · {test.timeLimit}m
                </span>
                <Link
                  to={`/admin/results?testId=${test.id}`}
                  className="text-[#0D9488] font-semibold hover:underline"
                >
                  {test.submissionCount} submissions
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  onClick={() => handleCopyLink(test.id)}
                  className={`flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                    copiedId === test.id
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-blue-50 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-100"
                >
                  <Eye className="w-3.5 h-3.5" /> View
                </Link>
                <Link
                  to={`/admin/edit-test/${test.id}`}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-amber-50 text-amber-700 rounded-lg text-xs font-semibold hover:bg-amber-100"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit
                </Link>
                <button
                  type="button"
                  onClick={() => setPendingDelete(test)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-red-50 text-red-600 rounded-lg text-xs font-semibold hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block w-full overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-5 py-3.5">Title</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Price / Type</th>
              <th className="px-5 py-3.5 text-center">Featured</th>
              <th className="px-5 py-3.5">Details</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                  Loading tests...
                </td>
              </tr>
            ) : tests.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                  No MCQ tests found.
                </td>
              </tr>
            ) : (
              tests.map((test) => (
                <tr key={test.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-4 max-w-xs">
                    <p className="font-semibold text-[#0F172A] break-words leading-snug">{test.title}</p>
                    {test.authorName && (
                      <p className="text-xs text-slate-400 mt-0.5">{test.authorName}</p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <select
                      value={test.status || 'published'}
                      onChange={(e) =>
                        void handleStatusChange(test.id, e.target.value as ContentStatus)
                      }
                      className="text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white outline-none focus:ring-2 focus:ring-[#0D9488]"
                    >
                      <option value="published">Published</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void handleTogglePremium(test)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          test.isPremium
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]'
                        }`}
                      >
                        {test.isPremium ? <Crown className="w-3 h-3" /> : null}
                        {test.isPremium ? `Premium` : 'Free'}
                      </button>
                      {editingPriceId === test.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            value={priceDrafts[test.id] ?? String(test.price ?? 0)}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({ ...prev, [test.id]: e.target.value }))
                            }
                            className="w-16 px-2 py-1 text-xs border border-slate-300 rounded-lg tabular-nums outline-none"
                          />
                          <button
                            onClick={() => void handleSavePrice(test)}
                            className="px-2 py-1 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        test.isPremium && (
                          <button
                            onClick={() => {
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [test.id]: String(test.price ?? 50),
                              }));
                              setEditingPriceId(test.id);
                            }}
                            className="text-xs font-bold text-[#0F172A] hover:text-[#0D9488] tabular-nums underline decoration-dotted"
                          >
                            ৳{test.price ?? 0}
                          </button>
                        )
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <button
                      onClick={() => void handleToggleFeatured(test)}
                      title={test.isFeatured ? 'Remove from featured' : 'Mark as featured'}
                      className={`p-1.5 rounded-lg transition-colors ${
                        test.isFeatured
                          ? 'bg-amber-100 text-amber-600'
                          : 'bg-slate-100 text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${test.isFeatured ? 'fill-current' : ''}`} />
                    </button>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    <div>{test.questions.length} Qs · {test.timeLimit}m</div>
                    <Link
                      to={`/admin/results?testId=${test.id}`}
                      className="text-[#0D9488] font-semibold hover:underline"
                    >
                      {test.submissionCount} submissions
                    </Link>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleCopyLink(test.id)}
                        className={`p-1.5 rounded-lg text-xs font-semibold transition-all ${
                          copiedId === test.id
                            ? 'bg-[#0D9488] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="Copy link"
                      >
                        {copiedId === test.id ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <Link
                        to={`/test/${test.id}`}
                        className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
                        title="View test"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <Link
                        to={`/admin/edit-test/${test.id}`}
                        className="p-1.5 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100"
                        title="Edit test"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(test)}
                        className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 cursor-pointer"
                        title="Delete test"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        title="Delete MCQ Test"
        message={
          <>
            Are you sure you want to delete &ldquo;
            <span className="font-semibold text-[#0F172A]">{pendingDelete?.title}</span>&rdquo;?
            This action cannot be undone.
          </>
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

const ManageBlogs = () => {
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [loading, setLoading] = useState(true);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Blog | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const fetchBlogs = async () => {
      const q = query(collection(db, 'blogs'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      setBlogs(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Blog)));
      setLoading(false);
    };
    void fetchBlogs();
  }, []);

  const flashNotice = (message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'blogs', pendingDelete.id));
      const deletedTitle = pendingDelete.title;
      setBlogs((prev) => prev.filter((b) => b.id !== pendingDelete.id));
      setPendingDelete(null);
      flashNotice(`Deleted study note "${deletedTitle}".`);
    } catch (error) {
      console.error('Error deleting blog:', error);
      setPendingDelete(null);
      flashNotice('Failed to delete study note. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: ContentStatus) => {
    try {
      await updateDoc(doc(db, 'blogs', id), { status: nextStatus });
      setBlogs((prev) => prev.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)));
      flashNotice('Status updated.');
    } catch (error) {
      console.error('Error updating blog status:', error);
      flashNotice('Failed to update status.');
    }
  };

  const handleToggleFeatured = async (blog: Blog) => {
    const nextFeatured = !blog.isFeatured;
    try {
      await updateDoc(doc(db, 'blogs', blog.id), { isFeatured: nextFeatured });
      setBlogs((prev) =>
        prev.map((b) => (b.id === blog.id ? { ...b, isFeatured: nextFeatured } : b))
      );
      flashNotice(nextFeatured ? 'Note marked as featured.' : 'Removed from featured.');
    } catch (error) {
      console.error('Error toggling featured blog:', error);
      flashNotice('Failed to update featured status.');
    }
  };

  const handleTogglePremium = async (blog: Blog) => {
    const nextPremium = !blog.isPremium;
    const nextPrice = nextPremium ? (blog.price && blog.price > 0 ? blog.price : 50) : 0;
    try {
      await updateDoc(doc(db, 'blogs', blog.id), { isPremium: nextPremium, price: nextPrice });
      setBlogs((prev) =>
        prev.map((b) =>
          b.id === blog.id ? { ...b, isPremium: nextPremium, price: nextPrice } : b
        )
      );
      flashNotice(nextPremium ? 'Note set to Premium.' : 'Note set to Free.');
    } catch (error) {
      console.error('Error toggling premium blog:', error);
      flashNotice('Failed to update pricing status.');
    }
  };

  const handleSavePrice = async (blog: Blog) => {
    const raw = Number(priceDrafts[blog.id] ?? blog.price ?? 0);
    const nextPrice = Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : 0;
    try {
      await updateDoc(doc(db, 'blogs', blog.id), {
        isPremium: nextPrice > 0,
        price: nextPrice,
      });
      setBlogs((prev) =>
        prev.map((b) =>
          b.id === blog.id ? { ...b, isPremium: nextPrice > 0, price: nextPrice } : b
        )
      );
      setEditingPriceId(null);
      flashNotice('Price updated.');
    } catch (error) {
      console.error('Error saving blog price:', error);
      flashNotice('Failed to update price.');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#0F172A]">Manage Study Notes</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Control featured placement, free/premium pricing, and publication status
          </p>
        </div>
        <Link
          to="/admin/create-blog"
          className="inline-flex items-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
        >
          <Plus className="w-4 h-4" /> Write New Note
        </Link>
      </div>
      {notice && (
        <div
          role="status"
          className={`mx-5 mt-4 px-4 py-2.5 rounded-xl text-xs font-semibold border ${
            notice.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]'
          }`}
        >
          {notice.message}
        </div>
      )}
      {/* Mobile Card List (<768px) */}
      <div className="block md:hidden w-full min-w-0 p-4 space-y-3">
        {loading ? (
          <div className="py-10 text-center text-slate-500 text-sm">Loading study notes...</div>
        ) : blogs.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-sm">No study notes found.</div>
        ) : (
          blogs.map((blog) => (
            <div
              key={blog.id}
              className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-[#0F172A] break-words leading-snug">
                    {blog.title}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5 break-words">
                    {blog.subject}
                    {blog.authorName ? ` · ${blog.authorName}` : ''}
                  </p>
                </div>
                <button
                  onClick={() => void handleToggleFeatured(blog)}
                  title={blog.isFeatured ? 'Remove from featured' : 'Mark as featured'}
                  className={`shrink-0 p-1.5 rounded-lg transition-colors ${
                    blog.isFeatured
                      ? 'bg-amber-100 text-amber-600'
                      : 'bg-slate-100 text-slate-400 hover:text-amber-500'
                  }`}
                >
                  <Star className={`w-4 h-4 ${blog.isFeatured ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={blog.status || 'published'}
                  onChange={(e) =>
                    void handleStatusChange(blog.id, e.target.value as ContentStatus)
                  }
                  className="text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white outline-none focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="published">Published</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>
                <button
                  onClick={() => void handleTogglePremium(blog)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    blog.isPremium
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]'
                  }`}
                >
                  {blog.isPremium ? <Crown className="w-3 h-3" /> : null}
                  {blog.isPremium ? 'Premium' : 'Free'}
                </button>
                {editingPriceId === blog.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      value={priceDrafts[blog.id] ?? String(blog.price ?? 0)}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({ ...prev, [blog.id]: e.target.value }))
                      }
                      className="w-16 px-2 py-1 text-xs border border-slate-300 rounded-lg tabular-nums outline-none"
                    />
                    <button
                      onClick={() => void handleSavePrice(blog)}
                      className="px-2 py-1 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  blog.isPremium && (
                    <button
                      onClick={() => {
                        setPriceDrafts((prev) => ({
                          ...prev,
                          [blog.id]: String(blog.price ?? 50),
                        }));
                        setEditingPriceId(blog.id);
                      }}
                      className="text-xs font-bold text-[#0F172A] hover:text-[#0D9488] tabular-nums underline decoration-dotted"
                    >
                      ৳{blog.price ?? 0}
                    </button>
                  )
                )}
              </div>

              {(blog.categories || [blog.category]).filter(Boolean).length > 0 && (
                <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-100">
                  {(blog.categories || [blog.category]).filter(Boolean).map((cat, i) => (
                    <span
                      key={i}
                      className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  to={`/blog/${blog.id}`}
                  className="flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-blue-50 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-100"
                >
                  <Eye className="w-3.5 h-3.5" /> View
                </Link>
                <Link
                  to={`/admin/edit-blog/${blog.id}`}
                  className="flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-amber-50 text-amber-700 rounded-lg text-xs font-semibold hover:bg-amber-100"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit
                </Link>
                <button
                  type="button"
                  onClick={() => setPendingDelete(blog)}
                  className="flex-1 min-w-[80px] inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-red-50 text-red-600 rounded-lg text-xs font-semibold hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block w-full overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-5 py-3.5">Title</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Price / Type</th>
              <th className="px-5 py-3.5 text-center">Featured</th>
              <th className="px-5 py-3.5">Category</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                  Loading study notes...
                </td>
              </tr>
            ) : blogs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                  No study notes found.
                </td>
              </tr>
            ) : (
              blogs.map((blog) => (
                <tr key={blog.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-4 max-w-xs">
                    <p className="font-semibold text-[#0F172A] break-words leading-snug">{blog.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {blog.subject}
                      {blog.authorName ? ` · ${blog.authorName}` : ''}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    <select
                      value={blog.status || 'published'}
                      onChange={(e) =>
                        void handleStatusChange(blog.id, e.target.value as ContentStatus)
                      }
                      className="text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white outline-none focus:ring-2 focus:ring-[#0D9488]"
                    >
                      <option value="published">Published</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void handleTogglePremium(blog)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          blog.isPremium
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]'
                        }`}
                      >
                        {blog.isPremium ? <Crown className="w-3 h-3" /> : null}
                        {blog.isPremium ? 'Premium' : 'Free'}
                      </button>
                      {editingPriceId === blog.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            value={priceDrafts[blog.id] ?? String(blog.price ?? 0)}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({ ...prev, [blog.id]: e.target.value }))
                            }
                            className="w-16 px-2 py-1 text-xs border border-slate-300 rounded-lg tabular-nums outline-none"
                          />
                          <button
                            onClick={() => void handleSavePrice(blog)}
                            className="px-2 py-1 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        blog.isPremium && (
                          <button
                            onClick={() => {
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [blog.id]: String(blog.price ?? 50),
                              }));
                              setEditingPriceId(blog.id);
                            }}
                            className="text-xs font-bold text-[#0F172A] hover:text-[#0D9488] tabular-nums underline decoration-dotted"
                          >
                            ৳{blog.price ?? 0}
                          </button>
                        )
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <button
                      onClick={() => void handleToggleFeatured(blog)}
                      title={blog.isFeatured ? 'Remove from featured' : 'Mark as featured'}
                      className={`p-1.5 rounded-lg transition-colors ${
                        blog.isFeatured
                          ? 'bg-amber-100 text-amber-600'
                          : 'bg-slate-100 text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${blog.isFeatured ? 'fill-current' : ''}`} />
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-1">
                      {(blog.categories || [blog.category]).filter(Boolean).map((cat, i) => (
                        <span
                          key={i}
                          className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={`/blog/${blog.id}`}
                        className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
                        title="View note"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <Link
                        to={`/admin/edit-blog/${blog.id}`}
                        className="p-1.5 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100"
                        title="Edit note"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(blog)}
                        className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 cursor-pointer"
                        title="Delete note"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        title="Delete Study Note"
        message={
          <>
            Are you sure you want to delete &ldquo;
            <span className="font-semibold text-[#0F172A]">{pendingDelete?.title}</span>&rdquo;?
            This action cannot be undone.
          </>
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

export default AdminDashboard;
