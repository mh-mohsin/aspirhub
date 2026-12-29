import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  PenLine,
  Send,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { format } from 'date-fns';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { CreatorApplication } from '../types';
import SubjectAutocomplete from '../components/SubjectAutocomplete';

const BecomeCreator = () => {
  const { user, profile, isAdmin, isCreator, loading: authLoading } = useAuth();

  const [applications, setApplications] = useState<CreatorApplication[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (profile?.displayName || user?.displayName) {
      setFullName((prev) => prev || profile?.displayName || user?.displayName || '');
    }
  }, [profile?.displayName, user?.displayName]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAppsLoading(false);
      return;
    }

    const q = query(
      collection(db, 'creatorApplications'),
      where('userId', '==', user.uid),
      limit(10)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as CreatorApplication))
          .sort((a, b) => b.createdAt - a.createdAt);
        setApplications(list);
        setAppsLoading(false);
      },
      (err) => {
        console.error('Error loading creator applications:', err);
        setAppsLoading(false);
      }
    );

    return unsubscribe;
  }, [user, authLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;

    const cleanName = fullName.trim();
    const cleanBio = bio.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (cleanBio.length < 10) {
      setError('Please write at least 10 characters about your qualifications and experience.');
      return;
    }
    if (selectedSubjects.length === 0) {
      setError('Please select at least one expertise subject.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await addDoc(collection(db, 'creatorApplications'), {
        userId: user.uid,
        userEmail: (user.email || profile?.email || '').trim().slice(0, 200),
        fullName: cleanName.slice(0, 120),
        bio: cleanBio.slice(0, 1500),
        expertiseSubjects: selectedSubjects.slice(0, 15),
        status: 'pending',
        createdAt: Date.now(),
      });
      setSubmittedSuccess(true);
      setBio('');
      setSelectedSubjects([]);
    } catch (err) {
      console.error('Error submitting creator application:', err);
      try {
        handleFirestoreError(err, OperationType.CREATE, 'creatorApplications');
      } catch {
        setError('Failed to submit application. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const latestApplication = applications[0] || null;
  const pendingApplication = applications.find((a) => a.status === 'pending') || null;
  const canAccessStudio = isCreator || isAdmin;

  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-12">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#0F172A] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
        <Link
          to="/creators"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D9488] hover:text-[#0F766E] transition-colors"
        >
          Verified Creators <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Hero */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1E3A8A] text-white p-8 sm:p-12 space-y-4">
        <p className="text-sm font-semibold text-[#5EEAD4] inline-flex items-center gap-2">
          <PenLine className="w-4 h-4" /> Creator Program · 80% Revenue Share
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
          Become a Creator on AspirHub
        </h1>
        <p className="text-slate-200 text-base leading-relaxed max-w-2xl">
          Educators, lawyers, and BCS/BJS experts can publish high-quality study notes and MCQ mock tests, help thousands of aspirants prepare smarter, and earn 80% on every sale.
        </p>
      </div>

      {/* Value props */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <BookOpen className="w-5 h-5 text-[#0D9488]" />
          <h2 className="font-bold text-[#0F172A]">Publish Notes &amp; MCQs</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Easily publish Markdown or HTML study notes and timed MCQ mock tests (with HTML upload support).
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <Users className="w-5 h-5 text-[#1E3A8A]" />
          <h2 className="font-bold text-[#0F172A]">Dedicated Creator Profile</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Showcase your bio, expertise, notes, and tests in our verified creators directory.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <Wallet className="w-5 h-5 text-[#0D9488]" />
          <h2 className="font-bold text-[#0F172A]">Earn 80% via bKash</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Keep 80% of every premium sale directly in your balance and request withdrawals via bKash.
          </p>
        </div>
      </div>

      {/* Status / Application Area */}
      {authLoading || appsLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin mx-auto mb-2" />
          <p className="text-sm text-slate-500">Checking your creator status...</p>
        </div>
      ) : canAccessStudio ? (
        <div className="bg-white border border-[#99F6E4] rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 bg-[#F0FDFA] text-[#0D9488] rounded-2xl flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold text-[#0F172A]">
            Your Creator Studio Access Is Active
          </h2>
          <p className="text-slate-600 text-sm leading-relaxed max-w-lg mx-auto">
            Your account is already active as {isAdmin ? 'an Admin' : 'a Verified Creator'}. Open your studio dashboard to publish study notes and MCQ tests.
          </p>
          <div className="pt-2">
            <Link
              to="/creator/dashboard"
              className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-7 py-3 rounded-xl font-semibold text-sm hover:bg-[#0F766E] transition-colors"
            >
              Go to Creator Studio <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : pendingApplication ? (
        <div className="bg-white border border-amber-200 rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center shrink-0">
              <Clock className="w-7 h-7" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full mb-1.5">
                Under Review
              </span>
              <h2 className="text-2xl font-bold text-[#0F172A]">Application Pending Review</h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Your application has been submitted successfully. Once an Admin approves it, Creator Studio will be enabled on your account.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200 p-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Applicant</span>
              <span className="font-semibold text-[#0F172A]">{pendingApplication.fullName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Submitted</span>
              <span className="text-slate-700 tabular-nums">
                {format(pendingApplication.createdAt, 'MMM dd, yyyy • p')}
              </span>
            </div>
            <div className="space-y-1.5 pt-1 border-t border-slate-200">
              <span className="text-slate-500 text-xs font-medium">Expertise Subjects</span>
              <div className="flex flex-wrap gap-1.5">
                {pendingApplication.expertiseSubjects.map((subj) => (
                  <span
                    key={subj}
                    className="px-2.5 py-0.5 bg-white border border-slate-200 text-[#1E3A8A] rounded-md text-xs font-medium"
                  >
                    {subj}
                  </span>
                ))}
              </div>
            </div>
            {pendingApplication.sampleTopic?.trim() && (
              <div className="space-y-1 pt-1 border-t border-slate-200">
                <span className="text-slate-500 text-xs font-medium">Sample Topic</span>
                <p className="text-slate-700 leading-relaxed">{pendingApplication.sampleTopic}</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">Creator Application Form</h2>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              Fill out the form below to apply. Once approved, you can publish content and earn 80% revenue share.
            </p>
          </div>

          {latestApplication?.status === 'rejected' && !submittedSuccess && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Previous application was not approved</p>
                <p className="text-xs mt-1 leading-relaxed">
                  You are welcome to re-apply with more details about your qualifications and expertise.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">Account Email</label>
              <input
                type="email"
                readOnly
                value={user?.email || profile?.email || ''}
                className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 text-slate-500 rounded-xl text-sm outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">Bio &amp; Qualifications</label>
            <textarea
              rows={3}
              required
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Briefly describe your academic background, teaching, or exam preparation experience..."
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm leading-relaxed focus:ring-2 focus:ring-[#0D9488] outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="creator-expertise-subjects" className="text-sm font-semibold text-slate-700">
              Expertise Subjects
            </label>
            <SubjectAutocomplete
              id="creator-expertise-subjects"
              multiple={true}
              value={selectedSubjects}
              onChange={setSelectedSubjects}
              maxItems={15}
              placeholder="Type a subject (e.g. Civil Procedure Code) or select from suggestions..."
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 bg-[#0D9488] text-white px-7 py-3 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</>
            ) : (
              <><Send className="w-4 h-4" /> Submit Application</>
            )}
          </button>
        </form>
      )}
    </div>
  );
};

export default BecomeCreator;
