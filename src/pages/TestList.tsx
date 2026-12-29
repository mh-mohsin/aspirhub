import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, orderBy, getDocs, where, onSnapshot, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { Test } from '../types';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ClipboardCheck,
  Clock,
  FileText,
  ArrowRight,
  BookOpen,
  Lock,
  Unlock,
  Bookmark,
  Search,
  User,
} from 'lucide-react';
import { toggleTestBookmark } from '../lib/bookmarks';

type AccessFilter = 'all' | 'free' | 'premium';

const TestList = () => {
  const { user, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tests, setTests] = useState<Test[]>([]);
  const [approvedTestIds, setApprovedTestIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);

  const rawFilter = searchParams.get('filter');
  const activeFilter: AccessFilter =
    rawFilter === 'free' || rawFilter === 'premium' ? rawFilter : 'all';
  const authorFilter = searchParams.get('author') || '';

  const setFilter = (next: AccessFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', next);
    }
    setSearchParams(params, { replace: true });
  };

  const clearAuthorFilter = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('author');
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    const fetchTests = async () => {
      try {
        const q = query(collection(db, 'tests'), orderBy('createdAt', 'desc'));
        const snap = await getDocs(q);
        setTests(
          snap.docs
            .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Test))
            .filter((t) => !t.status || t.status === 'published')
        );
      } catch (err) {
        console.error('Error fetching tests:', err);
      } finally {
        setLoading(false);
      }
    };
    void fetchTests();
  }, []);

  useEffect(() => {
    if (!user) {
      setApprovedTestIds(new Set());
      return;
    }

    const approvedQuery = query(
      collection(db, 'paymentRequests'),
      where('userId', '==', user.uid),
      where('status', '==', 'approved'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      approvedQuery,
      (snap) => {
        const ids = new Set<string>();
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.itemType === 'blog') return;
          const targetId = typeof data.itemId === 'string' ? data.itemId : data.testId;
          if (typeof targetId === 'string') {
            ids.add(targetId);
          }
        });
        setApprovedTestIds(ids);
      },
      (error) => {
        console.error('Error loading approved payment requests:', error);
      }
    );

    return unsubscribe;
  }, [user]);

  const handleToggleBookmark = async (e: React.MouseEvent, testId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate('/login', { state: { from: `/tests${activeFilter !== 'all' ? `?filter=${activeFilter}` : ''}` } });
      return;
    }
    setBookmarkError(null);
    const isSaved = Boolean(profile?.bookmarkedTests?.includes(testId));
    try {
      await toggleTestBookmark(user.uid, testId, isSaved);
    } catch (err) {
      console.error('Error updating bookmark:', err);
      setBookmarkError('Could not update bookmark. Please try again.');
    }
  };

  const availableSubjects = useMemo(() => {
    const map = new Map<string, string>();
    tests.forEach((t) => {
      const clean = (t.subject || '').trim().replace(/\s+/g, ' ');
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, clean);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [tests]);

  const term = searchTerm.trim().toLowerCase();
  const filteredTests = tests.filter((t) => {
    if (authorFilter && t.authorId !== authorFilter && t.createdBy !== authorFilter) return false;
    const isPremium = Boolean(t.isPremium);
    if (activeFilter === 'free' && isPremium) return false;
    if (activeFilter === 'premium' && !isPremium) return false;
    if (selectedSubject !== 'all') {
      const testSubj = (t.subject || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (testSubj !== selectedSubject.toLowerCase()) return false;
    }
    if (!term) return true;
    return (
      t.title.toLowerCase().includes(term) ||
      (t.subject || '').toLowerCase().includes(term) ||
      (t.description || '').toLowerCase().includes(term)
    );
  });

  const activeAuthorName = authorFilter
    ? filteredTests[0]?.authorName || 'Selected Creator'
    : '';

  return (
    <div className="w-full min-w-0 space-y-8 pb-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 min-w-0">
        <div className="max-w-xl min-w-0">
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight break-words">
            {activeFilter === 'premium'
              ? 'Premium MCQ Tests'
              : activeFilter === 'free'
              ? 'Free MCQ Tests'
              : 'All MCQ Tests'}
          </h1>
          <p className="text-slate-500 mt-3 text-base leading-relaxed">
            Practice with timed mock exams, negative marking, and instant result breakdowns.
          </p>
        </div>

        <div className="w-full lg:w-auto min-w-0 flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap items-stretch sm:items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
            {([
              { id: 'all', label: 'All' },
              { id: 'free', label: 'Free' },
              { id: 'premium', label: 'Premium' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  activeFilter === tab.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by Subject"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full sm:w-48 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D9488] focus:border-transparent outline-none text-sm text-[#0F172A] cursor-pointer"
          >
            <option value="all">All Subjects</option>
            {availableSubjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search tests..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0D9488] focus:border-transparent outline-none text-sm"
            />
          </div>
        </div>
      </div>

      {authorFilter && (
        <div className="flex items-center justify-between gap-3 bg-[#F0FDFA] border border-[#99F6E4] rounded-xl px-4 py-2.5 text-sm text-[#0F172A]">
          <span>
            Showing MCQ tests by <strong className="text-[#0D9488]">{activeAuthorName}</strong>
          </span>
          <button
            type="button"
            onClick={clearAuthorFilter}
            className="text-xs font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
          >
            View all creators
          </button>
        </div>
      )}

      {bookmarkError && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {bookmarkError}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-6 h-60 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : filteredTests.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTests.map((test) => {
            const isPremium = Boolean(test.isPremium);
            const isUnlocked =
              !isPremium ||
              isAdmin ||
              Boolean(profile?.isFullMember) ||
              Boolean(profile?.paidTests?.includes(test.id)) ||
              approvedTestIds.has(test.id);
            const isLockedPremium = isPremium && !isUnlocked;
            const isBookmarked = Boolean(profile?.bookmarkedTests?.includes(test.id));

            return (
              <div
                key={test.id}
                className="group bg-white rounded-2xl border border-slate-200 hover:border-[#0D9488] transition-colors p-6 flex flex-col"
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isLockedPremium
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-[#F0FDFA] text-[#0D9488]'
                      }`}
                    >
                      {isLockedPremium ? (
                        <Lock className="w-5 h-5" />
                      ) : isPremium ? (
                        <Unlock className="w-5 h-5" />
                      ) : (
                        <ClipboardCheck className="w-5 h-5" />
                      )}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span
                        className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                          isLockedPremium ? 'text-amber-700' : 'text-[#0D9488]'
                        }`}
                      >
                        {isLockedPremium
                          ? `Premium · ৳${test.price || 0}`
                          : isPremium
                          ? 'Unlocked'
                          : 'Free'}
                      </span>
                      {test.subject?.trim() && (
                        <span className="text-[11px] font-medium text-slate-500 whitespace-normal break-words leading-snug mt-0.5">
                          {test.subject.trim()}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => void handleToggleBookmark(e, test.id)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      isBookmarked
                        ? 'text-[#0D9488] bg-[#F0FDFA]'
                        : 'text-slate-400 hover:text-[#0F172A] hover:bg-slate-100'
                    }`}
                    aria-label={isBookmarked ? 'Remove bookmark' : 'Save test'}
                    title={isBookmarked ? 'Saved' : 'Save'}
                  >
                    <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <h3 className="text-lg font-bold text-[#0F172A] leading-relaxed break-words mb-2">
                  {test.title}
                </h3>
                <p className="text-slate-600 text-sm line-clamp-3 leading-relaxed mb-6 flex-1">
                  {test.description || 'Take this mock test to evaluate your preparation.'}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-5 text-xs font-medium text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 break-words">
                    <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    By {test.authorName || 'Admin'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    {test.timeLimit} min
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    {test.questions.length} questions
                  </span>
                </div>

                <Link
                  to={`/test/${test.id}`}
                  className={`w-full text-white py-2.5 px-4 rounded-xl text-sm font-semibold text-center transition-colors inline-flex items-center justify-center gap-2 ${
                    isLockedPremium
                      ? 'bg-[#1E3A8A] hover:bg-[#0F172A]'
                      : 'bg-[#0D9488] hover:bg-[#0F766E]'
                  }`}
                >
                  {isLockedPremium ? (
                    <>Unlock &amp; Start <ArrowRight className="w-4 h-4" /></>
                  ) : (
                    <>Start Test <ArrowRight className="w-4 h-4" /></>
                  )}
                </Link>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">No MCQ tests found for this filter.</p>
        </div>
      )}
    </div>
  );
};

export default TestList;
