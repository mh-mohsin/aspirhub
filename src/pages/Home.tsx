import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { Blog, Test } from '../types';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  FileText,
  Lock,
  Search,
  Bookmark,
  Scale,
  Calculator,
  Globe2,
  Languages,
  Landmark,
  PenLine,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { format } from 'date-fns';
import { getBlogPreview } from '../lib/utils';
import { toggleBlogBookmark } from '../lib/bookmarks';

const DEFAULT_SUBJECTS = [
  'Civil Procedure Code',
  'Criminal Law',
  'Constitutional Law',
  'English',
  'Mathematics',
  'General Knowledge',
];

function getSubjectIcon(subject: string) {
  const lower = subject.toLowerCase();
  if (lower.includes('constitution') || lower.includes('bcs') || lower.includes('admin')) {
    return Landmark;
  }
  if (
    lower.includes('civil') ||
    lower.includes('criminal') ||
    lower.includes('law') ||
    lower.includes('penal') ||
    lower.includes('evidence') ||
    lower.includes('contract') ||
    lower.includes('cpc') ||
    lower.includes('crpc') ||
    lower.includes('bjs')
  ) {
    return Scale;
  }
  if (lower.includes('english') || lower.includes('bangla') || lower.includes('grammar') || lower.includes('language')) {
    return Languages;
  }
  if (lower.includes('math') || lower.includes('quant') || lower.includes('algebra') || lower.includes('geometry')) {
    return Calculator;
  }
  if (lower.includes('general knowledge') || lower === 'gk' || lower.includes('affairs') || lower.includes('geography')) {
    return Globe2;
  }
  return BookOpen;
}

function formatSubjectCount(notesCount: number, testsCount: number): string {
  const parts: string[] = [];
  if (notesCount > 0) {
    parts.push(`${notesCount} ${notesCount === 1 ? 'note' : 'notes'}`);
  }
  if (testsCount > 0) {
    parts.push(`${testsCount} ${testsCount === 1 ? 'test' : 'tests'}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Notes & MCQ tests';
}

const Home = () => {
  const { user, profile, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [blogsLoading, setBlogsLoading] = useState(true);
  const [testsLoading, setTestsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);

  useEffect(() => {
    const fetchBlogs = async () => {
      try {
        const q = query(collection(db, 'blogs'), orderBy('createdAt', 'desc'), limit(24));
        const querySnapshot = await getDocs(q);
        setBlogs(
          querySnapshot.docs
            .map((d) => ({ id: d.id, ...d.data() } as Blog))
            .filter((b) => !b.status || b.status === 'published')
        );
      } catch (error) {
        console.error('Error fetching blogs:', error);
      } finally {
        setBlogsLoading(false);
      }
    };

    const fetchTests = async () => {
      try {
        const q = query(collection(db, 'tests'), orderBy('createdAt', 'desc'), limit(24));
        const querySnapshot = await getDocs(q);
        setTests(
          querySnapshot.docs
            .map((d) => ({ id: d.id, ...d.data() } as Test))
            .filter((t) => !t.status || t.status === 'published')
        );
      } catch (error) {
        console.error('Error fetching tests:', error);
      } finally {
        setTestsLoading(false);
      }
    };

    void fetchBlogs();
    void fetchTests();
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const popularSubjects = useMemo(() => {
    const map = new Map<string, { name: string; notesCount: number; testsCount: number }>();

    const record = (raw: unknown, kind: 'blog' | 'test') => {
      if (typeof raw !== 'string') return;
      const clean = raw.trim().replace(/\s+/g, ' ');
      if (!clean) return;
      const key = clean.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        if (kind === 'blog') existing.notesCount += 1;
        else existing.testsCount += 1;
      } else {
        map.set(key, {
          name: clean,
          notesCount: kind === 'blog' ? 1 : 0,
          testsCount: kind === 'test' ? 1 : 0,
        });
      }
    };

    blogs.forEach((b) => record(b.subject, 'blog'));
    tests.forEach((t) => record(t.subject, 'test'));

    if (map.size === 0) {
      return DEFAULT_SUBJECTS.map((name) => ({
        name,
        notesCount: 0,
        testsCount: 0,
        icon: getSubjectIcon(name),
      }));
    }

    return Array.from(map.values())
      .sort((a, b) => {
        const totalDiff = b.notesCount + b.testsCount - (a.notesCount + a.testsCount);
        if (totalDiff !== 0) return totalDiff;
        return a.name.localeCompare(b.name);
      })
      .map((entry) => ({
        ...entry,
        icon: getSubjectIcon(entry.name),
      }));
  }, [blogs, tests]);

  const sortedBlogs = useMemo(() => {
    return [...blogs].sort((a, b) => {
      const af = a.isFeatured ? 1 : 0;
      const bf = b.isFeatured ? 1 : 0;
      if (bf !== af) return bf - af;
      return b.createdAt - a.createdAt;
    });
  }, [blogs]);

  const sortedTests = useMemo(() => {
    return [...tests].sort((a, b) => {
      const af = a.isFeatured ? 1 : 0;
      const bf = b.isFeatured ? 1 : 0;
      if (bf !== af) return bf - af;
      return b.createdAt - a.createdAt;
    });
  }, [tests]);

  const filteredBlogs = useMemo(() => {
    if (!normalizedQuery) return sortedBlogs.slice(0, 6);
    return sortedBlogs.filter(
      (b) =>
        b.title.toLowerCase().includes(normalizedQuery) ||
        (b.subject || '').toLowerCase().includes(normalizedQuery) ||
        (b.topic || '').toLowerCase().includes(normalizedQuery) ||
        (b.categories || []).some((c) => c.toLowerCase().includes(normalizedQuery))
    );
  }, [sortedBlogs, normalizedQuery]);

  const filteredTests = useMemo(() => {
    if (!normalizedQuery) return sortedTests.slice(0, 6);
    return sortedTests.filter(
      (t) =>
        t.title.toLowerCase().includes(normalizedQuery) ||
        (t.subject || '').toLowerCase().includes(normalizedQuery) ||
        (t.description || '').toLowerCase().includes(normalizedQuery)
    );
  }, [sortedTests, normalizedQuery]);

  const handleBookmarkBlog = async (e: React.MouseEvent, blogId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate('/login', { state: { from: '/' } });
      return;
    }
    setBookmarkError(null);
    const isSaved = Boolean(profile?.bookmarkedBlogs?.includes(blogId));
    try {
      await toggleBlogBookmark(user.uid, blogId, isSaved);
    } catch (err) {
      console.error('Error toggling blog bookmark:', err);
      setBookmarkError('Could not update bookmark. Please try again.');
    }
  };

  return (
    <div className="space-y-16 pb-8">
      <Helmet>
        <title>AspirHub — A Central Platform for Aspirants</title>
        <meta
          name="description"
          content="AspirHub — A Central Platform for Aspirants. Modern preparation platform for BJS, BCS, and Law exams with study notes, MCQ mock tests, and leaderboards."
        />
      </Helmet>

      {/* 1. Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1E3A8A] text-white px-6 py-14 sm:px-10 md:px-14 md:py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative z-10 w-full min-w-0 max-w-3xl space-y-6">
          <p className="text-sm font-semibold tracking-wide text-[#5EEAD4]">
            A Central Platform for Aspirants
          </p>
          <h1
            className="text-3xl sm:text-5xl md:text-[52px] font-bold tracking-tight leading-[1.15] text-white"
            style={{ textWrap: 'balance' }}
          >
            Modern preparation for BJS, BCS &amp; Law exams
          </h1>
          <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
            Curated study notes, timed MCQ mock tests, and real-time leaderboards—all in one place.
          </p>

          {/* Instant Global Search Bar */}
          <div className="max-w-2xl pt-2">
            <div className="relative flex items-center bg-white rounded-xl border border-slate-200 overflow-hidden shadow-lg shadow-slate-950/20">
              <Search className="w-5 h-5 text-slate-400 ml-4 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search study notes, subjects, or MCQ tests..."
                className="w-full px-3.5 py-3.5 text-sm sm:text-base text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                aria-label="Search study notes and MCQ tests"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-2 mr-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {normalizedQuery && (
              <p className="text-xs text-slate-300 mt-2.5 tabular-nums break-words">
                Found {filteredBlogs.length} study note{filteredBlogs.length === 1 ? '' : 's'} and {filteredTests.length} MCQ test{filteredTests.length === 1 ? '' : 's'} for “{searchQuery.trim()}”
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/tests"
              className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-6 py-3 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors whitespace-nowrap"
            >
              Start MCQ Practice <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/blogs"
              className="inline-flex items-center gap-2 bg-white/10 text-white border border-white/20 px-6 py-3 rounded-xl text-sm font-semibold hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              Browse Study Notes
            </Link>
            <Link
              to="/become-creator"
              className="inline-flex items-center gap-2 bg-[#0F172A]/60 text-[#5EEAD4] border border-[#2DD4BF]/50 px-6 py-3 rounded-xl text-sm font-semibold hover:bg-[#0D9488]/20 hover:border-[#5EEAD4] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" /> Become a Creator <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {bookmarkError && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {bookmarkError}
        </div>
      )}

      {/* 2. Popular Subjects Grid */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              Popular Subjects
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Explore curated study notes and MCQ tests by subject.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {popularSubjects.map((subj) => {
            const Icon = subj.icon;
            return (
              <Link
                key={subj.name}
                to={`/blogs?subject=${encodeURIComponent(subj.name)}`}
                className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-[#0D9488] transition-colors flex items-start gap-3.5"
              >
                <div className="bg-slate-100 group-hover:bg-[#F0FDFA] text-[#1E3A8A] group-hover:text-[#0D9488] p-2.5 rounded-xl transition-colors shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-[#0F172A] text-sm sm:text-base group-hover:text-[#0D9488] transition-colors whitespace-normal break-words leading-snug">
                    {subj.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 whitespace-normal break-words tabular-nums">
                    {formatSubjectCount(subj.notesCount, subj.testsCount)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Featured & Latest Study Notes */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              {normalizedQuery ? 'Matching Study Notes' : 'Featured & Latest Study Notes'}
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Structured guides, legal summaries, and high-yield articles.
            </p>
          </div>
          <Link
            to="/blogs"
            className="text-sm font-semibold text-[#0D9488] hover:text-[#0F766E] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {blogsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-6 h-56 animate-pulse border border-slate-200" />
            ))}
          </div>
        ) : filteredBlogs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredBlogs.map((blog) => {
              const isPremium = Boolean(blog.isPremium);
              const isBookmarked = Boolean(profile?.bookmarkedBlogs?.includes(blog.id));
              const isUnlocked =
                !isPremium ||
                isAdmin ||
                Boolean(profile?.isFullMember) ||
                Boolean(profile?.paidBlogs?.includes(blog.id));

              return (
                <div
                  key={blog.id}
                  className="group min-w-0 bg-white rounded-2xl border border-slate-200 hover:border-[#1E3A8A]/40 transition-colors flex flex-col p-6"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-3">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      {blog.isFeatured && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <Star className="w-3 h-3 fill-current" /> Featured
                        </span>
                      )}
                      <span className="text-slate-600 font-medium whitespace-normal break-words leading-snug">
                        {blog.subject || blog.categories?.[0] || 'Study Note'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={`font-semibold whitespace-nowrap tabular-nums inline-flex items-center gap-1 ${
                          isPremium && !isUnlocked
                            ? 'text-amber-700'
                            : 'text-[#0D9488]'
                        }`}
                      >
                        {isPremium && !isUnlocked ? (
                          <>
                            <Lock className="w-3 h-3" /> Premium ৳{blog.price || 0}
                          </>
                        ) : isPremium ? (
                          'Unlocked'
                        ) : (
                          'Free'
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => void handleBookmarkBlog(e, blog.id)}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                        isBookmarked
                          ? 'text-[#0D9488] bg-[#F0FDFA]'
                          : 'text-slate-400 hover:text-[#0F172A] hover:bg-slate-100'
                      }`}
                      aria-label={isBookmarked ? 'Remove bookmark' : 'Save note'}
                      title={isBookmarked ? 'Saved' : 'Save'}
                    >
                      <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <Link to={`/blog/${blog.id}`} className="flex-1 flex flex-col">
                    <h3 className="text-lg font-bold text-[#0F172A] group-hover:text-[#1E3A8A] transition-colors leading-relaxed break-words mb-2">
                      {blog.title}
                    </h3>
                    <p className="text-slate-600 text-sm leading-relaxed line-clamp-3 mb-5 flex-1">
                      {getBlogPreview(blog.content, blog.contentType, 130)}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4 border-t border-slate-100 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        <span className="inline-flex items-center gap-1 text-slate-600 font-medium break-words">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          By {blog.authorName || 'Admin'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">•</span>
                        <span className="tabular-nums whitespace-nowrap">{format(blog.createdAt, 'MMM dd, yyyy')}</span>
                      </div>
                      <span className="font-semibold text-[#0D9488] inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                        {isPremium && !isUnlocked ? 'Unlock note' : 'Read note'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-14 bg-white rounded-2xl border border-slate-200">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">
              {normalizedQuery ? 'No study notes match your search.' : 'No study notes published yet.'}
            </p>
          </div>
        )}
      </section>

      {/* 4. MCQ Practice & Mock Tests */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              {normalizedQuery ? 'Matching MCQ Tests' : 'MCQ Practice & Mock Tests'}
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Timed mock exams with instant results and detailed explanations.
            </p>
          </div>
          <Link
            to="/tests"
            className="text-sm font-semibold text-[#0D9488] hover:text-[#0F766E] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {testsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-6 h-52 animate-pulse border border-slate-200" />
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
                Boolean(profile?.paidTests?.includes(test.id));

              return (
                <Link
                  key={test.id}
                  to={`/test/${test.id}`}
                  className="group min-w-0 bg-white rounded-2xl border border-slate-200 hover:border-[#0D9488] transition-colors flex flex-col p-6"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-3">
                    <div className="flex items-center gap-2">
                      {test.isFeatured && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <Star className="w-3 h-3 fill-current" /> Featured
                        </span>
                      )}
                      <span
                        className={`font-semibold inline-flex items-center gap-1 tabular-nums ${
                          isPremium && !isUnlocked ? 'text-amber-700' : 'text-[#0D9488]'
                        }`}
                      >
                        {isPremium && !isUnlocked ? (
                          <>
                            <Lock className="w-3 h-3" /> Premium ৳{test.price || 0}
                          </>
                        ) : isPremium ? (
                          'Unlocked'
                        ) : (
                          'Free'
                        )}
                      </span>
                    </div>
                    <span className="text-slate-500 inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" /> {test.timeLimit} min
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-[#0F172A] group-hover:text-[#0D9488] transition-colors leading-relaxed break-words mb-2">
                    {test.title}
                  </h3>
                  <p className="text-slate-600 text-sm leading-relaxed line-clamp-2 mb-5 flex-1">
                    {test.description || 'Test your preparation with timed MCQ practice.'}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4 border-t border-slate-100 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 text-slate-500">
                      <span className="inline-flex items-center gap-1 text-slate-600 font-medium break-words">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        By {test.authorName || 'Admin'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">•</span>
                      <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                        <FileText className="w-3.5 h-3.5 shrink-0" /> {test.questions.length} questions
                      </span>
                    </div>
                    <span
                      className={`font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${
                        isPremium && !isUnlocked ? 'text-[#1E3A8A]' : 'text-[#0D9488]'
                      }`}
                    >
                      {isPremium && !isUnlocked ? 'Unlock & Start' : 'Take test'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-14 bg-white rounded-2xl border border-slate-200">
            <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">
              {normalizedQuery ? 'No MCQ tests match your search.' : 'No MCQ tests published yet.'}
            </p>
          </div>
        )}
      </section>

      {/* 5. Become a Creator CTA Banner */}
      <section className="rounded-3xl bg-[#0F172A] text-white p-8 sm:p-10 md:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="space-y-3 max-w-2xl">
          <p className="text-sm font-semibold text-[#5EEAD4] inline-flex items-center gap-2">
            <PenLine className="w-4 h-4" /> Become a Creator
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Share your expertise. Publish study notes and MCQ tests to earn.
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Educators, lawyers, and subject-matter experts can publish Free or Premium notes and mock tests, reach thousands of aspirants, and earn 80% revenue share.
          </p>
        </div>
        <div className="shrink-0">
          <Link
            to="/become-creator"
            className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-7 py-3.5 rounded-xl font-semibold text-sm hover:bg-[#0F766E] transition-colors whitespace-nowrap"
          >
            Apply as Creator <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
};

export default Home;
