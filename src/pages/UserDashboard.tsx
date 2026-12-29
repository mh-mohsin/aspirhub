import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, where, getDocs, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { Blog, Test, TestResult } from '../types';
import { format } from 'date-fns';
import {
  ClipboardCheck,
  Calendar,
  ArrowRight,
  Award,
  LayoutDashboard,
  ShoppingBag,
  Bookmark,
  BarChart3,
  BookOpen,
  Flame,
  Trophy,
  Trash2,
  Unlock,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toggleBlogBookmark, toggleTestBookmark } from '../lib/bookmarks';
import {
  CertificateData,
  CertificateTemplate,
  downloadCertificatePdf,
} from '../components/CertificateTemplate';
import { ensureCertificateNo } from '../utils/certificateNumber';

type DashboardTab = 'overview' | 'purchases' | 'bookmarks' | 'history';

const SUBJECT_KEYWORDS: Array<{ label: string; patterns: string[] }> = [
  { label: 'BJS & Law', patterns: ['bjs', 'law', 'cpc', 'crpc', 'penal', 'evidence', 'constitution', 'contract', 'আইন', 'সংবিধান', 'বিজিএস'] },
  { label: 'BCS & GK', patterns: ['bcs', 'gk', 'general knowledge', 'bangladesh', 'international', 'বিসিএস', 'সাধারণ জ্ঞান', 'বাংলাদেশ'] },
  { label: 'English', patterns: ['english', 'grammar', 'vocabulary', 'literature', 'ইংরেজি'] },
  { label: 'Mathematics', patterns: ['math', 'algebra', 'geometry', 'গণিত'] },
  { label: 'Bangla', patterns: ['bangla', 'bengali', 'বাংলা', 'ব্যাকরণ', 'সাহিত্য'] },
  { label: 'BBC Series', patterns: ['bbc'] },
];

function inferSubjectBucket(title: string): string {
  const lower = title.toLowerCase();
  for (const entry of SUBJECT_KEYWORDS) {
    if (entry.patterns.some((p) => lower.includes(p))) {
      return entry.label;
    }
  }
  return 'General Practice';
}

function toLocalDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function calculateStudyStreak(results: TestResult[]): number {
  if (results.length === 0) return 0;
  const uniqueDays = new Set(results.map((r) => toLocalDateKey(r.submittedAt)));
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  // Allow streak to remain active if student submitted today or yesterday
  const todayKey = toLocalDateKey(cursor.getTime());
  if (!uniqueDays.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(toLocalDateKey(cursor.getTime()))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDays.has(toLocalDateKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const UserDashboard = () => {
  const { user, profile, isCreator, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [results, setResults] = useState<TestResult[]>([]);
  const [allTests, setAllTests] = useState<Test[]>([]);
  const [allBlogs, setAllBlogs] = useState<Blog[]>([]);
  const [approvedTestIds, setApprovedTestIds] = useState<Set<string>>(new Set());
  const [approvedBlogIds, setApprovedBlogIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeCertData, setActiveCertData] = useState<CertificateData | null>(null);
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);
  const certTemplateRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;

    const loadDashboardData = async () => {
      try {
        const [resultsSnap, testsSnap, blogsSnap] = await Promise.all([
          getDocs(query(collection(db, 'results'), where('studentId', '==', user.uid), limit(300))),
          getDocs(query(collection(db, 'tests'), limit(300))),
          getDocs(query(collection(db, 'blogs'), limit(300))),
        ]);

        const resultsData = resultsSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as TestResult))
          .sort((a, b) => b.submittedAt - a.submittedAt);

        setResults(resultsData);
        setAllTests(testsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Test)));
        setAllBlogs(blogsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Blog)));
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    void loadDashboardData();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const reqQuery = query(
      collection(db, 'paymentRequests'),
      where('userId', '==', user.uid),
      where('status', '==', 'approved'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      reqQuery,
      (snap) => {
        const testIds = new Set<string>();
        const blogIds = new Set<string>();
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const targetId = typeof data.itemId === 'string' ? data.itemId : data.testId;
          if (typeof targetId !== 'string') return;
          if (data.itemType === 'blog') {
            blogIds.add(targetId);
          } else {
            testIds.add(targetId);
          }
        });
        setApprovedTestIds(testIds);
        setApprovedBlogIds(blogIds);
      },
      (err) => {
        console.error('Error listening to approved purchases:', err);
      }
    );

    return unsubscribe;
  }, [user]);

  const unlockedTestIds = useMemo(() => {
    const ids = new Set<string>(profile?.paidTests || []);
    approvedTestIds.forEach((id) => ids.add(id));
    return ids;
  }, [profile?.paidTests, approvedTestIds]);

  const unlockedBlogIds = useMemo(() => {
    const ids = new Set<string>(profile?.paidBlogs || []);
    approvedBlogIds.forEach((id) => ids.add(id));
    return ids;
  }, [profile?.paidBlogs, approvedBlogIds]);

  const purchasedTests = useMemo(
    () => allTests.filter((t) => unlockedTestIds.has(t.id)),
    [allTests, unlockedTestIds]
  );

  const purchasedBlogs = useMemo(
    () => allBlogs.filter((b) => unlockedBlogIds.has(b.id)),
    [allBlogs, unlockedBlogIds]
  );

  const bookmarkedTests = useMemo(() => {
    const saved = new Set(profile?.bookmarkedTests || []);
    return allTests.filter((t) => saved.has(t.id));
  }, [allTests, profile?.bookmarkedTests]);

  const bookmarkedBlogs = useMemo(() => {
    const saved = new Set(profile?.bookmarkedBlogs || []);
    return allBlogs.filter((b) => saved.has(b.id));
  }, [allBlogs, profile?.bookmarkedBlogs]);

  const averageScore = useMemo(() => {
    const valid = results.filter((r) => r.total > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, r) => acc + (r.score / r.total) * 100, 0);
    return Math.round(sum / valid.length);
  }, [results]);

  const studyStreak = useMemo(() => calculateStudyStreak(results), [results]);

  const totalUnlockedCount = unlockedTestIds.size + unlockedBlogIds.size;
  const totalBookmarksCount = bookmarkedBlogs.length + bookmarkedTests.length;

  const subjectAnalysis = useMemo(() => {
    const buckets = new Map<string, { label: string; attempts: number; scoreSum: number; totalSum: number }>();

    results.forEach((res) => {
      if (res.total <= 0) return;
      const label = inferSubjectBucket(res.testTitle || '');
      const existing = buckets.get(label) || { label, attempts: 0, scoreSum: 0, totalSum: 0 };
      existing.attempts += 1;
      existing.scoreSum += res.score;
      existing.totalSum += res.total;
      buckets.set(label, existing);
    });

    return Array.from(buckets.values())
      .map((item) => ({
        ...item,
        accuracy: Math.round((item.scoreSum / item.totalSum) * 100),
      }))
      .sort((a, b) => a.accuracy - b.accuracy); // Weakest topics first
  }, [results]);

  const handleRemoveBlogBookmark = async (blogId: string) => {
    if (!user) return;
    setActionError(null);
    try {
      await toggleBlogBookmark(user.uid, blogId, true);
    } catch (err) {
      console.error('Failed to remove blog bookmark:', err);
      setActionError('Could not remove bookmark. Please try again.');
    }
  };

  const handleRemoveTestBookmark = async (testId: string) => {
    if (!user) return;
    setActionError(null);
    try {
      await toggleTestBookmark(user.uid, testId, true);
    } catch (err) {
      console.error('Failed to remove test bookmark:', err);
      setActionError('Could not remove bookmark. Please try again.');
    }
  };

  const handleDownloadCertificate = async (result: TestResult) => {
    if (downloadingCertId) return;
    setActionError(null);
    setDownloadingCertId(result.id);

    try {
      let resolvedCertNo = result.certificateNo;
      if (!resolvedCertNo || !/^AH\d{9}$/.test(resolvedCertNo)) {
        try {
          const generated = await ensureCertificateNo(result);
          if (generated) {
            resolvedCertNo = generated;
            setResults((prev) =>
              prev.map((r) => (r.id === result.id ? { ...r, certificateNo: generated } : r))
            );
          }
        } catch (err) {
          console.error('Could not assign certificateNo from dashboard:', err);
        }
      }

      const certData: CertificateData = {
        id: result.id,
        certificateNo: resolvedCertNo,
        studentName: result.studentName,
        testTitle: result.testTitle,
        score: result.score,
        total: result.total,
        submittedAt: result.submittedAt,
      };
      setActiveCertData(certData);

      // Wait a tick for the off-screen certificate template to render with the selected result
      await new Promise((resolve) => setTimeout(resolve, 160));
      if (!certTemplateRef.current) {
        throw new Error('Certificate template unavailable');
      }
      await downloadCertificatePdf(certTemplateRef.current, certData);
    } catch (err) {
      console.error('Failed to download certificate:', err);
      setActionError('Could not generate certificate PDF. Please try again.');
    } finally {
      setDownloadingCertId(null);
    }
  };

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'purchases', label: 'My Purchases', icon: ShoppingBag, count: totalUnlockedCount },
    { id: 'bookmarks', label: 'My Bookmarks', icon: Bookmark, count: totalBookmarksCount },
    { id: 'history', label: 'Test History', icon: BarChart3, count: results.length },
  ];

  const displayName = profile?.displayName || user?.displayName || 'Learner';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'L';

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0F172A] text-[#5EEAD4] font-bold text-lg flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              Welcome, {displayName}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Track your exam progress, unlocked content, and study streak here.
            </p>
          </div>
        </div>
        <Link
          to="/leaderboard"
          className="inline-flex items-center justify-center gap-2 bg-[#F0FDFA] text-[#0D9488] border border-[#99F6E4] px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#CCFBF1] transition-colors whitespace-nowrap self-start sm:self-center"
        >
          <Trophy className="w-4 h-4" /> View Leaderboard
        </Link>
      </div>

      {actionError && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {actionError}
        </div>
      )}

      {/* Main Sidebar + Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start min-w-0 w-full">
        <aside className="w-full max-w-full min-w-0 bg-white border border-slate-200 rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      active ? 'text-[#5EEAD4]' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <section className="space-y-6 min-w-0">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-white h-28 rounded-2xl animate-pulse border border-slate-200" />
              ))}
            </div>
          ) : activeTab === 'overview' ? (
            <>
              {/* 4 KPI Summary Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Total Tests</p>
                  <p className="text-3xl font-bold text-[#0F172A] mt-2 tabular-nums">
                    {results.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Average Score</p>
                  <p className="text-3xl font-bold text-[#0D9488] mt-2 tabular-nums">
                    {averageScore}%
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Unlocked Items</p>
                  <p className="text-3xl font-bold text-[#1E3A8A] mt-2 tabular-nums">
                    {totalUnlockedCount}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500 inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-amber-500" /> Study Streak
                  </p>
                  <p className="text-3xl font-bold text-[#0F172A] mt-2 tabular-nums">
                    {studyStreak} <span className="text-sm font-medium text-slate-500">days</span>
                  </p>
                </div>
              </div>

              {/* Become a Creator Prompt for Regular Learners */}
              {!isCreator && !isAdmin && (
                <div className="bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white/10 text-[#5EEAD4] flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold text-white">
                        Become a Creator on AspirHub
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-200 mt-0.5 leading-relaxed">
                        Want to publish notes or MCQ tests and earn 80% revenue? Apply to become a Creator.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/become-creator"
                    className="inline-flex items-center justify-center gap-1.5 bg-[#0D9488] hover:bg-[#0F766E] text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    Apply Now <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}

              {/* Recent Tests */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-lg font-bold text-[#0F172A]">Recent Tests</h2>
                  {results.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                    >
                      View full history
                    </button>
                  )}
                </div>

                {results.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {results.slice(0, 5).map((result) => {
                      const pct = result.total > 0 ? Math.round((result.score / result.total) * 100) : 0;
                      return (
                        <Link
                          key={result.id}
                          to={`/test-result/${result.id}`}
                          className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] text-sm break-words leading-snug">
                              {result.testTitle}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              {format(result.submittedAt, 'MMM dd, yyyy')} · {result.score} / {result.total}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-sm font-bold tabular-nums ${
                                pct >= 50 ? 'text-[#0D9488]' : 'text-red-600'
                              }`}
                            >
                              {pct}%
                            </span>
                            <ArrowRight className="w-4 h-4 text-slate-400" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-10">
                    <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm text-slate-500 mb-4">You haven&apos;t taken any MCQ tests yet.</p>
                    <Link
                      to="/tests"
                      className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
                    >
                      Take Your First Test <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>
            </>
          ) : activeTab === 'purchases' ? (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
                  <Unlock className="w-5 h-5 text-[#0D9488]" /> Unlocked Premium Tests ({purchasedTests.length})
                </h2>
                {purchasedTests.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {purchasedTests.map((test) => (
                      <div key={test.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-[#0F172A] text-sm leading-relaxed">
                            {test.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {test.timeLimit} min · {test.questions.length} questions
                          </p>
                        </div>
                        <Link
                          to={`/test/${test.id}`}
                          className="inline-flex items-center justify-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0"
                        >
                          Start Test <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-4">
                    No premium tests unlocked yet.{' '}
                    <Link to="/tests?filter=premium" className="text-[#0D9488] font-semibold hover:underline">
                      Browse Premium Tests
                    </Link>
                  </p>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#1E3A8A]" /> Unlocked Premium Notes ({purchasedBlogs.length})
                </h2>
                {purchasedBlogs.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {purchasedBlogs.map((blog) => (
                      <div key={blog.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-[#0F172A] text-sm leading-relaxed">
                            {blog.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {blog.subject || 'Study Note'}
                          </p>
                        </div>
                        <Link
                          to={`/blog/${blog.id}`}
                          className="inline-flex items-center justify-center gap-1.5 bg-[#1E3A8A] text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#0F172A] transition-colors whitespace-nowrap shrink-0"
                        >
                          Read Note <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-4">
                    No premium study notes unlocked yet.{' '}
                    <Link to="/blogs?filter=premium" className="text-[#0D9488] font-semibold hover:underline">
                      Browse Premium Notes
                    </Link>
                  </p>
                )}
              </div>
            </div>
          ) : activeTab === 'bookmarks' ? (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#0D9488]" /> Saved Study Notes ({bookmarkedBlogs.length})
                </h2>
                {bookmarkedBlogs.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {bookmarkedBlogs.map((blog) => (
                      <div key={blog.id} className="py-3.5 flex items-center justify-between gap-3">
                        <Link to={`/blog/${blog.id}`} className="min-w-0 flex-1 group">
                          <h3 className="font-semibold text-[#0F172A] text-sm group-hover:text-[#0D9488] transition-colors leading-relaxed">
                            {blog.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {blog.subject || 'Study Note'} · {blog.isPremium ? `Premium ৳${blog.price || 0}` : 'Free'}
                          </p>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleRemoveBlogBookmark(blog.id)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                          aria-label="Remove bookmark"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-4">
                    No saved study notes yet. Click the bookmark icon on any note for quick revision later.
                  </p>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-[#1E3A8A]" /> Saved MCQ Tests ({bookmarkedTests.length})
                </h2>
                {bookmarkedTests.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {bookmarkedTests.map((test) => (
                      <div key={test.id} className="py-3.5 flex items-center justify-between gap-3">
                        <Link to={`/test/${test.id}`} className="min-w-0 flex-1 group">
                          <h3 className="font-semibold text-[#0F172A] text-sm group-hover:text-[#0D9488] transition-colors leading-relaxed">
                            {test.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {test.timeLimit} min · {test.questions.length} questions
                          </p>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleRemoveTestBookmark(test.id)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                          aria-label="Remove bookmark"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-4">
                    No saved MCQ tests yet. Bookmark tests to practice them later.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Weak-Topic Analysis */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-[#1E3A8A]" /> Subject Accuracy &amp; Weak-Topic Analysis
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Sorted from lowest to highest accuracy so you know which subjects to revise first.
                  </p>
                </div>

                {subjectAnalysis.length > 0 ? (
                  <div className="space-y-4 pt-1">
                    {subjectAnalysis.map((bucket) => {
                      const statusLabel =
                        bucket.accuracy < 50
                          ? 'Needs Focus'
                          : bucket.accuracy < 75
                          ? 'Improving'
                          : 'Strong';
                      const barColor =
                        bucket.accuracy < 50
                          ? 'bg-red-500'
                          : bucket.accuracy < 75
                          ? 'bg-amber-500'
                          : 'bg-[#0D9488]';
                      const textColor =
                        bucket.accuracy < 50
                          ? 'text-red-700'
                          : bucket.accuracy < 75
                          ? 'text-amber-700'
                          : 'text-[#0D9488]';

                      return (
                        <div key={bucket.label} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-semibold text-[#0F172A]">
                              {bucket.label}
                              <span className="text-xs font-normal text-slate-400 ml-2 tabular-nums">
                                ({bucket.attempts} {bucket.attempts === 1 ? 'attempt' : 'attempts'})
                              </span>
                            </span>
                            <span className={`text-xs font-semibold tabular-nums ${textColor}`}>
                              {bucket.accuracy}% · {statusLabel}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(100, Math.max(2, bucket.accuracy))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-4">
                    Complete at least one MCQ test to see your subject-level analysis.
                  </p>
                )}
              </div>

              {/* Chronological Exam History */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#0D9488]" /> Complete Test History
                </h2>

                {results.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {results.map((result) => {
                      const pct = result.total > 0 ? Math.round((result.score / result.total) * 100) : 0;
                      const isExporting = downloadingCertId === result.id;
                      return (
                        <div
                          key={result.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors"
                        >
                          <Link
                            to={`/test-result/${result.id}`}
                            className="flex items-center gap-3.5 min-w-0 flex-1"
                          >
                            <div className="bg-[#F0FDFA] p-2.5 rounded-xl text-[#0D9488] shrink-0">
                              <ClipboardCheck className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-semibold text-[#0F172A] text-sm break-words leading-snug">
                                {result.testTitle}
                              </h3>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                <span>{format(result.submittedAt, 'MMM dd, yyyy')}</span>
                                <span>·</span>
                                <span>{result.score} / {result.total}</span>
                              </div>
                            </div>
                          </Link>
                          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto shrink-0">
                            {pct >= 50 && (
                              <button
                                type="button"
                                onClick={() => void handleDownloadCertificate(result)}
                                disabled={Boolean(downloadingCertId)}
                                className="inline-flex items-center gap-1.5 bg-[#F0FDFA] text-[#0D9488] border border-[#99F6E4] hover:bg-[#CCFBF1] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                              >
                                {isExporting ? (
                                  <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Exporting...</>
                                ) : (
                                  <><Award className="w-3.5 h-3.5" /> Download Certificate</>
                                )}
                              </button>
                            )}
                            <div className="flex items-center gap-2 ml-auto sm:ml-0">
                              <span
                                className={`text-base font-bold tabular-nums min-w-[44px] text-right ${
                                  pct >= 50 ? 'text-[#0D9488]' : 'text-red-600'
                                }`}
                              >
                                {pct}%
                              </span>
                              <Link
                                to={`/test-result/${result.id}`}
                                className="p-1 text-slate-400 hover:text-[#0F172A]"
                                aria-label="View result details"
                              >
                                <ArrowRight className="w-4 h-4" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm text-slate-500 mb-4">No test history yet.</p>
                    <Link
                      to="/tests"
                      className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
                    >
                      Browse MCQ Tests
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Off-screen Certificate Template for Dashboard PDF Export */}
      {activeCertData && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-10000px',
            top: '0',
            width: '1123px',
            height: '794px',
            zIndex: -9999,
            pointerEvents: 'none',
            overflow: 'hidden',
          }}
        >
          <CertificateTemplate ref={certTemplateRef} data={activeCertData} />
        </div>
      )}
    </div>
  );
};

export default UserDashboard;
