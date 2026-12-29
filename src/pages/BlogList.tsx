import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, orderBy, getDocs, where, onSnapshot, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { Blog } from '../types';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, BookOpen, ArrowRight, Search, Lock, Unlock, Bookmark, User } from 'lucide-react';
import { format } from 'date-fns';
import { getBlogPreview } from '../lib/utils';
import { toggleBlogBookmark } from '../lib/bookmarks';

type AccessFilter = 'all' | 'free' | 'premium';

const BlogList = () => {
  const { user, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [approvedBlogIds, setApprovedBlogIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);

  const rawFilter = searchParams.get('filter');
  const activeFilter: AccessFilter =
    rawFilter === 'free' || rawFilter === 'premium' ? rawFilter : 'all';
  const authorFilter = searchParams.get('author') || '';
  const rawSubject = (searchParams.get('subject') || '').trim().replace(/\s+/g, ' ');
  const selectedSubject = rawSubject || 'all';

  const setFilter = (next: AccessFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', next);
    }
    setSearchParams(params, { replace: true });
  };

  const setSubjectFilter = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (!next || next === 'all') {
      params.delete('subject');
    } else {
      params.set('subject', next);
    }
    setSearchParams(params, { replace: true });
  };

  const clearAuthorFilter = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('author');
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    const fetchBlogs = async () => {
      try {
        const q = query(collection(db, 'blogs'), orderBy('createdAt', 'desc'));
        const snap = await getDocs(q);
        setBlogs(
          snap.docs
            .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Blog))
            .filter((b) => !b.status || b.status === 'published')
        );
      } catch (err) {
        console.error('Error fetching blogs:', err);
      } finally {
        setLoading(false);
      }
    };
    void fetchBlogs();
  }, []);

  useEffect(() => {
    if (!user) {
      setApprovedBlogIds(new Set());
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
          if (data.itemType === 'blog') {
            const targetId = typeof data.itemId === 'string' ? data.itemId : data.testId;
            if (typeof targetId === 'string') {
              ids.add(targetId);
            }
          }
        });
        setApprovedBlogIds(ids);
      },
      (error) => {
        console.error('Error loading approved blog payment requests:', error);
      }
    );

    return unsubscribe;
  }, [user]);

  const handleToggleBookmark = async (e: React.MouseEvent, blogId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate('/login', { state: { from: `/blogs${activeFilter !== 'all' ? `?filter=${activeFilter}` : ''}` } });
      return;
    }
    setBookmarkError(null);
    const isSaved = Boolean(profile?.bookmarkedBlogs?.includes(blogId));
    try {
      await toggleBlogBookmark(user.uid, blogId, isSaved);
    } catch (err) {
      console.error('Error updating bookmark:', err);
      setBookmarkError('Could not update bookmark. Please try again.');
    }
  };

  const availableSubjects = useMemo(() => {
    const map = new Map<string, string>();
    blogs.forEach((b) => {
      const clean = (b.subject || '').trim().replace(/\s+/g, ' ');
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, clean);
      }
    });
    if (rawSubject && !map.has(rawSubject.toLowerCase())) {
      map.set(rawSubject.toLowerCase(), rawSubject);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [blogs, rawSubject]);

  const matchedSelectValue =
    selectedSubject === 'all'
      ? 'all'
      : availableSubjects.find((s) => s.toLowerCase() === selectedSubject.toLowerCase()) ||
        selectedSubject;

  const term = searchTerm.trim().toLowerCase();
  const filteredBlogs = blogs.filter((b) => {
    if (authorFilter && b.authorId !== authorFilter && b.createdBy !== authorFilter) return false;
    const isPremium = Boolean(b.isPremium);
    if (activeFilter === 'free' && isPremium) return false;
    if (activeFilter === 'premium' && !isPremium) return false;
    if (selectedSubject !== 'all') {
      const blogSubj = (b.subject || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (blogSubj !== selectedSubject.toLowerCase()) return false;
    }
    if (!term) return true;
    return (
      b.title.toLowerCase().includes(term) ||
      (b.subject || '').toLowerCase().includes(term) ||
      (b.topic || '').toLowerCase().includes(term)
    );
  });

  const activeAuthorName = authorFilter
    ? filteredBlogs[0]?.authorName || 'Selected Creator'
    : '';

  return (
    <div className="w-full min-w-0 space-y-8 pb-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 min-w-0">
        <div className="max-w-xl min-w-0">
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight break-words">
            {activeFilter === 'free'
              ? 'Free Study Notes'
              : activeFilter === 'premium'
              ? 'Premium Study Notes'
              : 'Study Notes & Articles'}
          </h1>
          <p className="text-slate-500 mt-3 text-base leading-relaxed">
            Curated notes on law, general knowledge, and exam strategy for BJS, BCS, and BBC aspirants.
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
            value={matchedSelectValue}
            onChange={(e) => setSubjectFilter(e.target.value)}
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
              placeholder="Search notes..."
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
            Showing study notes by <strong className="text-[#0D9488]">{activeAuthorName}</strong>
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
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-6 h-64 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : filteredBlogs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredBlogs.map((blog) => {
            const isPremium = Boolean(blog.isPremium);
            const isUnlocked =
              !isPremium ||
              isAdmin ||
              Boolean(profile?.isFullMember) ||
              Boolean(profile?.paidBlogs?.includes(blog.id)) ||
              approvedBlogIds.has(blog.id);
            const isLockedPremium = isPremium && !isUnlocked;
            const isBookmarked = Boolean(profile?.bookmarkedBlogs?.includes(blog.id));

            return (
              <div
                key={blog.id}
                className="group bg-white rounded-2xl border border-slate-200 hover:border-[#1E3A8A]/40 transition-colors flex flex-col p-6"
              >
                <div className="flex items-center justify-between gap-2 mb-3 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold tabular-nums whitespace-nowrap ${
                        isLockedPremium ? 'text-amber-700' : 'text-[#0D9488]'
                      }`}
                    >
                      {isLockedPremium ? (
                        <>
                          <Lock className="w-3 h-3" /> Premium ৳{blog.price || 0}
                        </>
                      ) : isPremium ? (
                        <>
                          <Unlock className="w-3 h-3" /> Unlocked
                        </>
                      ) : (
                        'Free'
                      )}
                    </span>
                    {(blog.categories?.[0] || blog.category || blog.subject) && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-500 whitespace-normal break-words leading-snug">
                          {blog.subject || blog.categories?.[0] || blog.category}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => void handleToggleBookmark(e, blog.id)}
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
                  <h3 className="text-lg font-bold text-[#0F172A] group-hover:text-[#1E3A8A] transition-colors break-words mb-2.5 leading-relaxed">
                    {blog.title}
                  </h3>

                  <p className="text-slate-600 text-sm line-clamp-3 mb-6 leading-relaxed flex-1">
                    {getBlogPreview(blog.content, blog.contentType, 150)}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4 border-t border-slate-100 text-xs">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 text-slate-500">
                      <span className="inline-flex items-center gap-1 text-slate-600 font-medium break-words">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        By {blog.authorName || 'Admin'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">•</span>
                      <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        {format(blog.createdAt, 'MMM dd, yyyy')}
                      </span>
                    </div>
                    <span
                      className={`font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${
                        isLockedPremium ? 'text-[#1E3A8A]' : 'text-[#0D9488]'
                      }`}
                    >
                      {isLockedPremium ? 'Unlock to read' : 'Read note'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">No study notes found for this filter.</p>
        </div>
      )}
    </div>
  );
};

export default BlogList;
