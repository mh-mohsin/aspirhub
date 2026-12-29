import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { doc, getDoc, collection, query, where, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { Blog } from '../types';
import {
  Calendar,
  Tag,
  ArrowLeft,
  User,
  Share2,
  Lock,
  Unlock,
  ArrowRight,
  Bookmark,
  Clock,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  RotateCcw,
} from 'lucide-react';
import { format } from 'date-fns';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSlug from 'rehype-slug';
import { Helmet } from 'react-helmet-async';
import { getBlogPreview, calculateReadingTimeMinutes } from '../lib/utils';
import { toggleBlogBookmark } from '../lib/bookmarks';
import BlogComments from '../components/BlogComments';

const BlogDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const [blog, setBlog] = useState<Blog | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasApprovedPayment, setHasApprovedPayment] = useState(false);
  const [verifiedPaymentKey, setVerifiedPaymentKey] = useState<string | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const articleRef = useRef<HTMLElement>(null);

  const isPremium = Boolean(blog?.isPremium);
  const profileHasAccess =
    !isPremium ||
    isAdmin ||
    Boolean(profile?.isFullMember) ||
    Boolean(blog && profile?.paidBlogs?.includes(blog.id));

  const currentCheckKey = user && blog ? `${user.uid}:${blog.id}` : null;
  const needsPaymentCheck = Boolean(isPremium && user && blog && !profileHasAccess);
  const isCheckingPayment = needsPaymentCheck && verifiedPaymentKey !== currentCheckKey;

  const isUnlocked =
    !isPremium ||
    profileHasAccess ||
    (verifiedPaymentKey === currentCheckKey && hasApprovedPayment);

  useEffect(() => {
    const fetchBlog = async () => {
      if (!id) return;
      try {
        const snap = await getDoc(doc(db, 'blogs', id));
        if (snap.exists()) {
          setBlog({ id: snap.id, ...snap.data() } as Blog);
        }
      } catch (err) {
        console.error('Error fetching blog:', err);
      } finally {
        setLoading(false);
      }
    };
    void fetchBlog();
  }, [id]);

  useEffect(() => {
    if (loading || authLoading || !isPremium || !user || !blog) return;
    if (profileHasAccess) {
      setHasApprovedPayment(true);
      setVerifiedPaymentKey(`${user.uid}:${blog.id}`);
      return;
    }

    const checkKey = `${user.uid}:${blog.id}`;
    const reqQuery = query(
      collection(db, 'paymentRequests'),
      where('userId', '==', user.uid),
      where('status', '==', 'approved'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      reqQuery,
      (snap) => {
        const approved = snap.docs.some((docSnap) => {
          const data = docSnap.data();
          if (data.itemType !== 'blog') return false;
          const targetId = typeof data.itemId === 'string' ? data.itemId : data.testId;
          return targetId === blog.id;
        });
        setHasApprovedPayment(approved);
        setVerifiedPaymentKey(checkKey);
      },
      (err) => {
        console.error('Error checking blog payment approval:', err);
        setHasApprovedPayment(false);
        setVerifiedPaymentKey(checkKey);
      }
    );

    return unsubscribe;
  }, [loading, authLoading, isPremium, user, blog, profileHasAccess]);

  useEffect(() => {
    if (blog?.contentType === 'html' && isUnlocked && iframeRef.current) {
      const iframe = iframeRef.current;
      const docRef = iframe.contentDocument || iframe.contentWindow?.document;
      if (docRef) {
        docRef.open();
        docRef.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <style>
                html, body { 
                  margin: 0; 
                  padding: 4px;
                  font-family: 'Inter', 'Noto Sans Bengali', 'Hind Siliguri', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                  line-height: 1.7;
                  color: #374151;
                  max-width: 100%;
                  overflow-x: hidden;
                  word-wrap: break-word;
                  word-break: break-word;
                  box-sizing: border-box;
                  height: auto !important;
                  min-height: 0 !important;
                }
                * {
                  box-sizing: border-box;
                }
                img, video, iframe, table, div, p, span, h1, h2, h3, h4, h5, h6, pre, code, svg {
                  max-width: 100% !important;
                }
                img { 
                  height: auto; 
                }
                pre {
                  overflow-x: auto;
                  -webkit-overflow-scrolling: touch;
                  white-space: pre-wrap;
                  word-break: break-word;
                }
                .aspirhub-rte-table-wrap {
                  width: 100%;
                  max-width: 100%;
                  overflow-x: auto;
                  -webkit-overflow-scrolling: touch;
                  margin: 1rem 0;
                }
                h1 {
                  font-size: 1.85rem;
                  font-weight: 800;
                  color: #0f172a;
                  line-height: 1.25;
                  margin: 1.25rem 0 0.7rem;
                  border-bottom: 2px solid #e5e7eb;
                  padding-bottom: 0.35rem;
                }
                h2 {
                  font-size: 1.45rem;
                  font-weight: 700;
                  color: #0f172a;
                  line-height: 1.3;
                  margin: 1.15rem 0 0.55rem;
                }
                h3 {
                  font-size: 1.2rem;
                  font-weight: 700;
                  color: #065f46;
                  line-height: 1.35;
                  margin: 1rem 0 0.45rem;
                }
                p {
                  margin: 0 0 0.85rem;
                }
                ul {
                  list-style-type: disc;
                  padding-left: 1.5rem;
                  margin: 0.5rem 0 0.9rem;
                }
                ol {
                  list-style-type: decimal;
                  padding-left: 1.5rem;
                  margin: 0.5rem 0 0.9rem;
                }
                li {
                  margin: 0.25rem 0;
                }
                blockquote {
                  border-left: 4px solid #059669;
                  background-color: #ecfdf5;
                  color: #065f46;
                  padding: 0.75rem 1rem;
                  margin: 1rem 0;
                  border-radius: 0 0.5rem 0.5rem 0;
                  font-style: italic;
                }
                a {
                  color: #059669;
                  text-decoration: underline;
                  text-underline-offset: 2px;
                }
                hr {
                  border: none;
                  border-top: 1px solid #d1d5db;
                  margin: 1.35rem 0;
                }
                table {
                  display: block;
                  width: 100% !important;
                  max-width: 100% !important;
                  border-collapse: collapse;
                  overflow-x: auto;
                  -webkit-overflow-scrolling: touch;
                  margin: 1rem 0;
                  font-size: 0.95rem;
                }
                th, td {
                  border: 1px solid #d1d5db;
                  padding: 0.6rem 0.85rem;
                  text-align: left;
                  vertical-align: top;
                }
                th {
                  background-color: #f3f4f6;
                  font-weight: 700;
                  color: #111827;
                }
                tr:nth-child(even) td {
                  background-color: #f9fafb;
                }
                /* Prevent height feedback loops by overriding dynamic height/min-height properties on containers */
                html, body, #root, #__next, .app, .layout, main, section, div, article {
                  height: auto !important;
                  min-height: 0 !important;
                }
                [style*="vh"], [style*="VH"], [class*="vh"], [class*="VH"], [style*="min-height: 100vh"], [style*="height: 100vh"] {
                  height: auto !important;
                  min-height: 0 !important;
                }
              </style>
            </head>
            <body>
              ${blog.content}
              <script>
                const sendHeight = () => {
                  const body = document.body;
                  const html = document.documentElement;
                  const height = Math.max(
                    body.scrollHeight,
                    body.offsetHeight,
                    html.clientHeight,
                    html.scrollHeight,
                    html.offsetHeight
                  );
                  window.parent.postMessage({ 
                    type: 'iframe-resize', 
                    height: height,
                    blogId: '${blog.id}'
                  }, '*');
                };

                window.onload = sendHeight;
                
                let lastHeight = 0;
                const resizeObserver = new ResizeObserver(() => {
                  const body = document.body;
                  const html = document.documentElement;
                  const height = Math.max(
                    body.scrollHeight,
                    body.offsetHeight,
                    html.clientHeight,
                    html.scrollHeight,
                    html.offsetHeight
                  );
                  if (Math.abs(height - lastHeight) > 2) {
                    lastHeight = height;
                    window.parent.postMessage({ 
                      type: 'iframe-resize', 
                      height: height,
                      blogId: '${blog.id}'
                    }, '*');
                  }
                });
                resizeObserver.observe(document.body);
              </script>
            </body>
          </html>
        `);
        docRef.close();
      }
    }
  }, [blog, isUnlocked]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'iframe-resize' && event.data.blogId === blog?.id) {
        if (iframeRef.current) {
          iframeRef.current.style.height = `${event.data.height}px`;
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [blog?.id]);

  useEffect(() => {
    setQuizAnswers({});
    setSummaryOpen(true);
  }, [id]);

  useEffect(() => {
    const updateProgress = () => {
      const el = articleRef.current;
      if (!el) {
        const scrollTop = window.scrollY;
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        setReadProgress(docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0);
        return;
      }
      const rect = el.getBoundingClientRect();
      const totalScrollable = el.offsetHeight - window.innerHeight;
      if (totalScrollable <= 0) {
        setReadProgress(rect.top <= 0 ? 100 : 0);
        return;
      }
      const scrolled = Math.min(totalScrollable, Math.max(0, -rect.top));
      setReadProgress((scrolled / totalScrollable) * 100);
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [blog, isUnlocked]);

  const handleUnlockClick = () => {
    if (!blog) return;
    if (!user) {
      navigate('/login', { state: { from: `/blog/${blog.id}` } });
      return;
    }
    navigate(`/payment/blog/${blog.id}`);
  };

  const isBookmarked = Boolean(blog && profile?.bookmarkedBlogs?.includes(blog.id));

  const handleToggleBookmark = async () => {
    if (!blog) return;
    if (!user) {
      navigate('/login', { state: { from: `/blog/${blog.id}` } });
      return;
    }
    try {
      await toggleBlogBookmark(user.uid, blog.id, isBookmarked);
    } catch (err) {
      console.error('Error toggling blog bookmark:', err);
    }
  };

  if (loading || (isPremium && (authLoading || isCheckingPayment))) {
    return <div className="flex items-center justify-center min-h-[400px] text-slate-500">Loading study note...</div>;
  }
  if (!blog) return <div className="text-center py-20 text-slate-500">Study note not found.</div>;

  const metaDescription = getBlogPreview(blog.content, blog.contentType, 160);
  const paywallExcerpt = getBlogPreview(blog.content, blog.contentType, 220);
  const readingTimeMinutes =
    typeof blog.readingTimeMinutes === 'number' && blog.readingTimeMinutes > 0
      ? blog.readingTimeMinutes
      : calculateReadingTimeMinutes(blog.content, blog.contentType);
  const summaryPoints = Array.isArray(blog.summaryPoints)
    ? blog.summaryPoints.filter((p) => typeof p === 'string' && p.trim().length > 0)
    : [];
  const practiceQuestions = Array.isArray(blog.practiceQuestions)
    ? blog.practiceQuestions.filter(
        (q) => q && typeof q.text === 'string' && Array.isArray(q.options) && q.options.length >= 2
      )
    : [];

  const answeredCount = Object.keys(quizAnswers).length;
  const correctCount = practiceQuestions.reduce((acc, q, idx) => {
    return quizAnswers[idx] === q.correctIndex ? acc + 1 : acc;
  }, 0);

  return (
    <article ref={articleRef} className="w-full min-w-0 max-w-3xl mx-auto">
      {/* Top reading progress bar */}
      <div
        className="fixed top-0 left-0 right-0 h-1 bg-transparent z-50 pointer-events-none"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 transition-[width] duration-150 ease-out"
          style={{ width: `${readProgress}%` }}
        />
      </div>

      <Helmet>
        <title>{blog.title} | AspirHub</title>
        <meta name="description" content={metaDescription} />
        <meta property="og:title" content={blog.title} />
        <meta property="og:description" content={metaDescription} />
      </Helmet>
      <button 
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-gray-500 hover:text-emerald-600 font-medium mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Study Notes
      </button>

      <header className="mb-12">
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {isPremium ? (
            isUnlocked ? (
              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                <Unlock className="w-3 h-3" /> Unlocked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                <Lock className="w-3 h-3" /> Premium (৳{blog.price || 0})
              </span>
            )
          ) : (
            <span className="inline-flex items-center bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
              Free
            </span>
          )}
          {(blog.categories || [blog.category]).filter(Boolean).map((cat, i) => (
            <span key={i} className="bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
              {cat}
            </span>
          ))}
          <span className="text-gray-300 mx-1">•</span>
          <span className="text-emerald-600 text-sm font-bold">{blog.subject}</span>
        </div>
        
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-gray-900 leading-tight mb-8 break-words">
          {blog.title}
        </h1>

        <div className="flex flex-wrap items-center gap-6 text-sm text-gray-500 border-y border-gray-100 py-6">
          <div className="flex items-center gap-2 min-w-0">
            <div className="bg-gray-100 p-1.5 rounded-full shrink-0">
              <User className="w-4 h-4" />
            </div>
            <span className="break-words">
              By{' '}
              {blog.authorId ? (
                <Link
                  to={`/blogs?author=${encodeURIComponent(blog.authorId)}`}
                  className="font-bold text-gray-800 hover:text-[#0D9488] transition-colors"
                >
                  {blog.authorName || 'Admin'}
                </Link>
              ) : (
                <span className="font-bold text-gray-800">{blog.authorName || 'Admin'}</span>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            {format(blog.createdAt, 'MMMM dd, yyyy')}
          </div>
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4" />
            {blog.topic}
          </div>
          <div className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            <Clock className="w-3.5 h-3.5" />
            {readingTimeMinutes} min read
          </div>
          <button
            type="button"
            onClick={() => void handleToggleBookmark()}
            className={`ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              isBookmarked
                ? 'bg-[#F0FDFA] text-[#0D9488] border-[#99F6E4]'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#0D9488] hover:text-[#0D9488]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
            {isBookmarked ? 'Saved' : 'Save Note'}
          </button>
        </div>
      </header>

      {isPremium && !isUnlocked ? (
        <section className="space-y-6">
          {paywallExcerpt && (
            <div className="relative overflow-hidden rounded-2xl border border-gray-100 bg-white p-6 md:p-8">
              <p className="text-gray-600 text-base leading-relaxed">
                {paywallExcerpt}...
              </p>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" />
            </div>
          )}

          <div className="bg-white p-8 md:p-10 rounded-3xl border border-amber-200 shadow-sm text-center space-y-5">
            <div className="bg-amber-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto">
              <Lock className="w-8 h-8 text-amber-600" />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold tracking-wide">
                PREMIUM BLOG
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-gray-900 leading-relaxed">
                {blog.title}
              </h2>
              <p className="text-gray-600 text-sm md:text-base leading-relaxed max-w-lg mx-auto">
                এই প্রিমিয়াম আর্টিকেলটির সম্পূর্ণ অংশ পড়তে বিকাশের মাধ্যমে নির্ধারিত ফি পরিশোধ করে আনলক করুন।
              </p>
            </div>

            <div className="inline-block bg-amber-50 border border-amber-200 rounded-2xl px-8 py-4">
              <p className="text-[11px] font-bold text-amber-700 uppercase tracking-widest">
                Article Fee
              </p>
              <p className="text-3xl font-black text-amber-800 mt-1">
                ৳{blog.price || 0}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleUnlockClick}
                className="inline-flex items-center justify-center gap-2 bg-[#1E3A8A] hover:bg-[#0F172A] text-white px-8 py-3.5 rounded-xl font-bold text-base transition-colors shadow-lg shadow-[#1E3A8A]/15 cursor-pointer"
              >
                Proceed to Payment <ArrowRight className="w-4 h-4" />
              </button>
              {!user && (
                <p className="text-xs text-gray-500 mt-3 leading-relaxed">
                  You will be asked to log in before proceeding to payment, then brought right back here.
                </p>
              )}
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-8">
          {summaryPoints.length > 0 && (
            <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/60 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setSummaryOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-emerald-50/70 transition-colors cursor-pointer"
                aria-expanded={summaryOpen}
              >
                <span className="flex items-center gap-2 text-sm sm:text-base font-bold text-gray-900">
                  <span aria-hidden="true">📌</span>
                  Key Takeaways (Quick Revision)
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                    {summaryPoints.length} points
                  </span>
                </span>
                {summaryOpen ? (
                  <ChevronUp className="w-5 h-5 text-emerald-700 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-emerald-700 shrink-0" />
                )}
              </button>
              {summaryOpen && (
                <ul className="px-5 pb-5 pt-1 space-y-2.5 border-t border-emerald-100/80">
                  {summaryPoints.map((point, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-sm sm:text-[15px] text-gray-800 leading-relaxed"
                    >
                      <span className="mt-1 w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className={blog.contentType === 'markdown' ? "w-full min-w-0 overflow-x-hidden prose prose-emerald max-w-none break-words prose-headings:scroll-mt-20 prose-a:text-emerald-600 prose-a:no-underline hover:prose-a:underline prose-pre:max-w-full prose-pre:overflow-x-auto prose-img:max-w-full prose-img:h-auto" : "w-full min-w-0 overflow-hidden"}>
            {blog.contentType === 'html' ? (
              <iframe
                ref={iframeRef}
                title={blog.title}
                className="w-full max-w-full border-none overflow-hidden block"
                sandbox="allow-scripts allow-same-origin"
                style={{ minHeight: '400px' }}
              />
            ) : (
              <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSlug]}>
                {blog.content}
              </ReactMarkdown>
            )}
          </div>
        </div>
      )}

      <footer className="mt-16 pt-8 border-t border-gray-100">
        <div className="bg-slate-50 p-8 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6 border border-slate-100">
          <div>
            <h4 className="font-bold text-[#0F172A]">Found this note helpful?</h4>
            <p className="text-sm text-slate-500 mt-1">Share it with your fellow aspirants.</p>
          </div>
          <button 
            onClick={() => {
              void navigator.clipboard.writeText(window.location.href);
            }}
            className="flex items-center gap-2 bg-white text-[#0F172A] px-6 py-3 rounded-xl font-semibold border border-slate-200 hover:bg-slate-100 transition-all shadow-xs cursor-pointer"
          >
            <Share2 className="w-4 h-4" /> Copy Link
          </button>
        </div>
      </footer>

      {(!isPremium || isUnlocked) && practiceQuestions.length > 0 && (
        <section className="mt-12 rounded-3xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-slate-50 via-emerald-50/60 to-teal-50/60 px-6 py-5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
                <span aria-hidden="true">🧠</span> Test Your Understanding
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                Quick inline self-check based on this study note.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-700 text-xs sm:text-sm font-bold shadow-xs">
                Score: {correctCount} / {practiceQuestions.length}
              </span>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={() => setQuizAnswers({})}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {practiceQuestions.map((q, qIdx) => {
              const selectedIdx = quizAnswers[qIdx];
              const isAnswered = selectedIdx !== undefined;
              const isCorrectChoice = isAnswered && selectedIdx === q.correctIndex;

              return (
                <div
                  key={q.id || qIdx}
                  className="space-y-3 pb-6 border-b border-gray-100 last:border-b-0 last:pb-0"
                >
                  <p className="text-sm sm:text-base font-bold text-gray-900 leading-snug">
                    <span className="text-emerald-700 mr-1.5">Q{qIdx + 1}.</span>
                    {q.text}
                  </p>

                  <div className="grid grid-cols-1 gap-2">
                    {q.options.map((option, optIdx) => {
                      const isThisSelected = selectedIdx === optIdx;
                      const isThisCorrect = optIdx === q.correctIndex;

                      let btnStyle =
                        'bg-gray-50/70 border-gray-200 text-gray-800 hover:border-emerald-400 hover:bg-emerald-50/40';
                      if (isAnswered) {
                        if (isThisCorrect) {
                          btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold';
                        } else if (isThisSelected) {
                          btnStyle = 'bg-red-50 border-red-400 text-red-900 font-semibold';
                        } else {
                          btnStyle = 'bg-gray-50/40 border-gray-200 text-gray-500 opacity-80';
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() =>
                            setQuizAnswers((prev) => ({
                              ...prev,
                              [qIdx]: optIdx,
                            }))
                          }
                          className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-left text-sm transition-all ${btnStyle} ${
                            isAnswered ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          <span className="flex items-start gap-2.5">
                            <span className="font-bold text-xs mt-0.5 opacity-75 shrink-0">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span>{option}</span>
                          </span>
                          {isAnswered && isThisCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          {isAnswered && isThisSelected && !isThisCorrect && (
                            <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isAnswered && (
                    <div
                      className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed border ${
                        isCorrectChoice
                          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                          : 'bg-red-50/80 border-red-200 text-red-900'
                      }`}
                    >
                      <span className="font-bold mr-1">
                        {isCorrectChoice ? 'Correct!' : 'Not quite.'}
                      </span>
                      {q.explanation ? (
                        <span>{q.explanation}</span>
                      ) : (
                        <span>
                          Correct answer: {String.fromCharCode(65 + q.correctIndex)}.{' '}
                          {q.options[q.correctIndex]}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {answeredCount === practiceQuestions.length && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-emerald-900">
                    Self-Check Complete! You scored {correctCount} out of {practiceQuestions.length} (
                    {Math.round((correctCount / practiceQuestions.length) * 100)}%).
                  </p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    {correctCount === practiceQuestions.length
                      ? 'Excellent mastery of this study note!'
                      : 'Review the explanations above and retry anytime.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuizAnswers({})}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Try Again
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {(!isPremium || isUnlocked) && (
        <BlogComments blogId={blog.id} blogAuthorId={blog.authorId} />
      )}
    </article>
  );
};

export default BlogDetail;
