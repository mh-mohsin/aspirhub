import React, { useEffect, useState } from 'react';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  MessageSquare,
  Send,
  Trash2,
  Shield,
  PenLine,
  LogIn,
  AlertCircle,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { BlogComment } from '../types';

interface BlogCommentsProps {
  blogId: string;
  blogAuthorId?: string;
}

const BlogComments: React.FC<BlogCommentsProps> = ({ blogId, blogAuthorId }) => {
  const { user, profile, isAdmin, isCreator } = useAuth();
  const [comments, setComments] = useState<BlogComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!blogId) return;
    setLoading(true);
    const commentsQuery = query(
      collection(db, 'comments'),
      where('blogId', '==', blogId),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      commentsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as BlogComment))
          .sort((a, b) => b.createdAt - a.createdAt);
        setComments(items);
        setLoading(false);
      },
      (err) => {
        console.error('Error loading comments:', err);
        setError('Could not load discussion comments.');
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [blogId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;

    const trimmed = text.trim();
    if (!trimmed) {
      setError('Please write a question or comment before posting.');
      return;
    }
    if (trimmed.length > 2000) {
      setError('Comments must be 2,000 characters or fewer.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const userName = (
        profile?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Learner'
      ).slice(0, 120);

      const userRole: 'super_admin' | 'admin' | 'creator' | 'user' = isAdmin
        ? profile?.role === 'super_admin'
          ? 'super_admin'
          : 'admin'
        : isCreator
        ? 'creator'
        : 'user';

      await addDoc(collection(db, 'comments'), {
        blogId,
        userId: user.uid,
        userName,
        userRole,
        text: trimmed,
        createdAt: Date.now(),
      });

      setText('');
    } catch (err) {
      console.error('Error posting comment:', err);
      setError('Failed to post your comment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (deletingId) return;
    setDeletingId(commentId);
    setError(null);
    try {
      await deleteDoc(doc(db, 'comments', commentId));
      setConfirmDeleteId(null);
    } catch (err) {
      console.error('Error deleting comment:', err);
      setError('Failed to delete comment. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const canDeleteComment = (comment: BlogComment) => {
    if (!user) return false;
    return (
      isAdmin ||
      user.uid === comment.userId ||
      Boolean(blogAuthorId && user.uid === blogAuthorId)
    );
  };

  const renderRoleBadge = (comment: BlogComment) => {
    if (comment.userRole === 'admin' || comment.userRole === 'super_admin') {
      return (
        <span className="inline-flex items-center gap-1 bg-[#1E3A8A]/10 text-[#1E3A8A] border border-[#1E3A8A]/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
          <Shield className="w-2.5 h-2.5" /> Admin
        </span>
      );
    }
    if (comment.userRole === 'creator' || (blogAuthorId && comment.userId === blogAuthorId)) {
      return (
        <span className="inline-flex items-center gap-1 bg-[#F0FDFA] text-[#0D9488] border border-[#99F6E4] px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
          <PenLine className="w-2.5 h-2.5" /> Creator
        </span>
      );
    }
    return null;
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'L';
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  };

  return (
    <section className="mt-14 pt-8 border-t border-slate-200 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-[#2DD4BF] flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-[#0F172A]">Discussion &amp; Q&amp;A</h3>
            <p className="text-xs text-slate-500">
              Ask questions about this note or share tips with fellow aspirants.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full tabular-nums">
          {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Composer */}
      {user ? (
        profile?.isSuspended ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-800">
            Your account is currently suspended from posting new comments.
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ask a question or leave a helpful comment on this study note..."
              rows={3}
              maxLength={2000}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488] focus:bg-white transition-colors resize-y leading-relaxed"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400 tabular-nums">
                {text.length} / 2000
              </span>
              <button
                type="submit"
                disabled={submitting || !text.trim()}
                className="inline-flex items-center gap-2 bg-[#0D9488] hover:bg-[#0F766E] text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Posting...' : 'Post Comment'}
              </button>
            </div>
          </form>
        )
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-slate-600">
            Have a question or insight about this note? Sign in to join the discussion.
          </p>
          <Link
            to="/login"
            state={{ from: `/blog/${blogId}` }}
            className="inline-flex items-center gap-2 bg-[#0F172A] hover:bg-[#1E3A8A] text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors"
          >
            <LogIn className="w-4 h-4" /> Log in to Post a Comment
          </Link>
        </div>
      )}

      {/* Comments List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-8 text-center">
          <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-600">No comments yet</p>
          <p className="text-xs text-slate-400 mt-1">
            Be the first to ask a question or start the discussion.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {comments.map((comment) => {
            const isStaff =
              comment.userRole === 'admin' ||
              comment.userRole === 'super_admin' ||
              comment.userRole === 'creator' ||
              Boolean(blogAuthorId && comment.userId === blogAuthorId);
            const showDelete = canDeleteComment(comment);
            const isConfirming = confirmDeleteId === comment.id;

            return (
              <div
                key={comment.id}
                className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                  isStaff
                    ? 'bg-[#F0FDFA]/50 border-[#99F6E4]'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        comment.userRole === 'admin' || comment.userRole === 'super_admin'
                          ? 'bg-[#1E3A8A] text-white'
                          : isStaff
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {getInitials(comment.userName || 'L')}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0F172A] truncate">
                          {comment.userName}
                        </span>
                        {renderRoleBadge(comment)}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatDistanceToNow(new Date(comment.createdAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                  </div>

                  {showDelete && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDelete(comment.id)}
                            disabled={deletingId === comment.id}
                            className="text-xs font-semibold text-white bg-red-600 hover:bg-red-700 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {deletingId === comment.id ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs font-medium text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(comment.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          aria-label="Delete comment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="mt-3 text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                  {comment.text}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default BlogComments;
