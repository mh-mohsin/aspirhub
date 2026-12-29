import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, getDocs, addDoc, collection, query, where, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Test, TestResult } from '../types';
import { Clock, AlertCircle, ChevronRight, ChevronLeft, Send, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { generateNextCertificateNo, isPassingScore } from '../utils/certificateNumber';

const TakeTest = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin, isSuspended, loading: authLoading } = useAuth();
  
  const [test, setTest] = useState<Test | null>(null);
  const [loading, setLoading] = useState(true);
  const [studentName, setStudentName] = useState('');
  const [isStarted, setIsStarted] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const questionsPerPage = 5;
  const [answers, setAnswers] = useState<number[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasApprovedPayment, setHasApprovedPayment] = useState(false);
  const [verifiedPaymentKey, setVerifiedPaymentKey] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTest = async () => {
      if (!id) return;
      try {
        const snap = await getDoc(doc(db, 'tests', id));
        if (snap.exists()) {
          const testData = { ...(snap.data() as Test), id: snap.id };
          setTest(testData);
          setAnswers(new Array(testData.questions.length).fill(-1));
          setTimeLeft(testData.timeLimit * 60);
        } else {
          console.error("Test not found with ID:", id);
        }
      } catch (error) {
        console.error("Error fetching test:", error);
        try {
          handleFirestoreError(error, OperationType.GET, `tests/${id}`);
        } catch (e) {
          // Error already logged
        }
      } finally {
        setLoading(false);
      }
    };
    fetchTest();
  }, [id]);

  useEffect(() => {
    let timer: any;
    if (isStarted && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            handleSubmit();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isStarted, timeLeft]);

  const resolvedAccountName = user
    ? profile?.displayName?.trim() ||
      user.displayName?.trim() ||
      user.email?.split('@')[0]?.trim() ||
      'Student'
    : '';

  const handleStart = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSuspended) return;
    if (!user && !studentName.trim()) return;
    setIsStarted(true);
  };

  const handleAnswerSelect = (optionIndex: number) => {
    const newAnswers = [...answers];
    newAnswers[currentQuestionIndex] = optionIndex;
    setAnswers(newAnswers);
  };

  const handleSubmit = async () => {
    if (!test || isSubmitting || isSuspended) return;
    setIsSubmitting(true);
    setSubmitError(null);

    let score = 0;
    test.questions.forEach((q, i) => {
      if (answers[i] === q.correctIndex) {
        score++;
      } else if (answers[i] !== -1 && test.negativeMarking && test.negativeMarkValue) {
        score -= test.negativeMarkValue;
      }
    });

    // Ensure score doesn't go below 0 if that's preferred, 
    // but usually negative marking can result in negative total scores.
    // However, for display, we might want to round it or keep it as is.
    score = Math.max(0, parseFloat(score.toFixed(2)));

    const submittedAt = Date.now();
    const finalStudentName = user
      ? resolvedAccountName
      : studentName.trim() || 'Anonymous';
    const result: any = {
      testId: id!,
      testTitle: test.title,
      studentName: finalStudentName,
      studentId: user?.uid || null,
      score,
      total: test.questions.length,
      answers,
      submittedAt,
    };

    try {
      if (isPassingScore(score, test.questions.length)) {
        try {
          result.certificateNo = await generateNextCertificateNo(submittedAt);
        } catch (certErr) {
          // Do not block test submission if serial generation transiently fails;
          // TestResultPage will backfill certificateNo automatically on load.
          console.error('Error generating certificate number during submit:', certErr);
        }
      }
      const docRef = await addDoc(collection(db, 'results'), result);
      navigate(`/test-result/${docRef.id}`);
    } catch (error) {
      console.error("Error submitting test:", error);
      try {
        handleFirestoreError(error, OperationType.CREATE, 'results');
      } catch (err: any) {
        // The error is already logged by handleFirestoreError
        setSubmitError('Failed to submit test. Please try again.');
      }
      setIsSubmitting(false);
    }
  };

  const requiresPaymentCheck = Boolean(test?.isPremium);
  const profileHasAccess =
    !requiresPaymentCheck ||
    isAdmin ||
    Boolean(profile?.isFullMember) ||
    Boolean(id && profile?.paidTests?.includes(id));

  const currentCheckKey = user && id ? `${user.uid}:${id}` : null;
  const needsPaymentQuery = Boolean(requiresPaymentCheck && user && id && !profileHasAccess);
  const isCheckingPayment = needsPaymentQuery && verifiedPaymentKey !== currentCheckKey;

  useEffect(() => {
    if (loading || authLoading || !test?.isPremium || !user || !id) return;
    if (profileHasAccess) {
      setHasApprovedPayment(true);
      setVerifiedPaymentKey(`${user.uid}:${id}`);
      return;
    }

    let cancelled = false;
    const checkKey = `${user.uid}:${id}`;

    const verifyApprovedPayment = async () => {
      try {
        const reqQuery = query(
          collection(db, 'paymentRequests'),
          where('userId', '==', user.uid),
          where('testId', '==', id),
          where('status', '==', 'approved'),
          limit(10)
        );
        const snap = await getDocs(reqQuery);
        if (!cancelled) {
          const hasApprovedTestPayment = snap.docs.some(
            (docSnap) => docSnap.data().itemType !== 'blog'
          );
          setHasApprovedPayment(hasApprovedTestPayment);
          setVerifiedPaymentKey(checkKey);
        }
      } catch (err) {
        console.error('Error verifying approved payment request:', err);
        if (!cancelled) {
          setHasApprovedPayment(false);
          setVerifiedPaymentKey(checkKey);
        }
      }
    };

    void verifyApprovedPayment();

    return () => {
      cancelled = true;
    };
  }, [loading, authLoading, test?.isPremium, user, id, profileHasAccess]);

  const hasPremiumAccess =
    profileHasAccess || (verifiedPaymentKey === currentCheckKey && hasApprovedPayment);

  useEffect(() => {
    if (loading || authLoading || !test || !id) return;
    if (!test.isPremium) return;

    if (!user) {
      navigate('/login', { replace: true, state: { from: `/test/${id}` } });
      return;
    }

    if (isCheckingPayment) return;

    if (!hasPremiumAccess) {
      navigate(`/payment/${id}`, { replace: true });
    }
  }, [loading, authLoading, test, id, user, isCheckingPayment, hasPremiumAccess, navigate]);

  if (loading || (requiresPaymentCheck && (authLoading || isCheckingPayment))) {
    return <div className="flex items-center justify-center min-h-[400px] text-slate-500">Loading test...</div>;
  }
  if (!test) return <div className="text-center py-20 text-slate-500">MCQ test not found.</div>;
  if (isSuspended) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
        <h2 className="text-xl font-bold text-[#0F172A]">Account Suspended</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your account has been temporarily suspended. Please contact an administrator for assistance.
        </p>
      </div>
    );
  }
  if (requiresPaymentCheck && (!user || !hasPremiumAccess)) {
    return <div className="flex items-center justify-center min-h-[400px] text-slate-500">Redirecting to payment page...</div>;
  }

  if (!isStarted) {
    return (
      <div className="max-w-md mx-auto mt-12">
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
          <div className="bg-emerald-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Clock className="text-emerald-600 w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 leading-relaxed mb-2">{test.title}</h1>
          <p className="text-gray-500 text-sm tabular-nums">
            {test.questions.length} Questions · {test.timeLimit} Mins
          </p>
          <p className="mt-1.5 mb-6 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 break-words">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            Created by <span className="font-semibold text-slate-700">{test.authorName || 'Admin'}</span>
          </p>

          {user ? (
            <div className="space-y-5">
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-4 text-left space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Ready to Start
                </div>
                <p className="text-sm text-gray-700">
                  Taking test as:{' '}
                  <span className="font-bold text-gray-900">{resolvedAccountName}</span>
                </p>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-100 text-xs text-gray-600 tabular-nums">
                  <div>
                    <span className="block text-gray-400">Questions</span>
                    <span className="font-semibold text-gray-900">{test.questions.length} MCQs</span>
                  </div>
                  <div>
                    <span className="block text-gray-400">Duration</span>
                    <span className="font-semibold text-gray-900">{test.timeLimit} Mins</span>
                  </div>
                  <div className="col-span-2 pt-1">
                    <span className="block text-gray-400">Negative Marking</span>
                    <span className="font-semibold text-gray-900">
                      {test.negativeMarking && test.negativeMarkValue
                        ? `-${test.negativeMarkValue} per wrong answer`
                        : 'No negative marking'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleStart()}
                className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 cursor-pointer"
              >
                Start Exam Now
              </button>
            </div>
          ) : (
            <form onSubmit={handleStart} className="space-y-4">
              <div className="text-left">
                <label className="text-sm font-bold text-gray-700 mb-1 block">Your Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    placeholder="Enter your name"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 cursor-pointer"
              >
                Start Test
              </button>
            </form>
          )}

          <div className="mt-8 p-4 bg-amber-50 rounded-xl flex items-start gap-3 text-left">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700 leading-relaxed">
              The timer starts immediately after you click Start. Do not refresh or leave this page during the exam.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const totalPages = Math.ceil(test.questions.length / questionsPerPage);
  const currentQuestions = test.questions.slice(
    currentPage * questionsPerPage,
    (currentPage + 1) * questionsPerPage
  );

  return (
    <div className="w-full min-w-0 max-w-3xl mx-auto px-0 sm:px-4 pb-20">
      {/* Header */}
      <div className="bg-white p-3 md:p-4 rounded-2xl border border-gray-100 shadow-sm mb-6 flex items-center justify-between gap-2 sticky top-16 z-40">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="bg-emerald-50 px-2.5 py-1 rounded-lg text-emerald-600 font-bold text-xs md:text-sm tabular-nums whitespace-nowrap shrink-0">
            Page {currentPage + 1} / {totalPages}
          </div>
          <h2 className="font-bold text-gray-900 hidden sm:block min-w-0 break-words leading-snug text-sm md:text-base">{test.title}</h2>
        </div>
        
        <div className={`flex items-center gap-2 px-2.5 py-1 rounded-lg font-mono font-bold text-sm md:text-base ${timeLeft < 60 ? 'bg-red-50 text-red-600 animate-pulse' : 'bg-gray-50 text-gray-600'}`}>
          <Clock className="w-4 h-4" />
          {formatTime(timeLeft)}
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {submitError}
          </span>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            aria-label="Dismiss error"
            className="text-red-500 hover:text-red-700 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Questions Area */}
      <div className="space-y-4">
        {currentQuestions.map((question, qIdx) => {
          const actualIndex = currentPage * questionsPerPage + qIdx;
          return (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              key={actualIndex}
              className="bg-white p-5 md:p-6 rounded-2xl border border-gray-100 shadow-sm"
            >
              <div className="flex gap-3 mb-4 min-w-0">
                <span className="flex-shrink-0 w-6 h-6 bg-gray-900 text-white rounded flex items-center justify-center font-bold text-xs">
                  {actualIndex + 1}
                </span>
                <h3 className="flex-1 min-w-0 text-[16px] md:text-[18px] font-semibold text-gray-900 leading-relaxed break-words">
                  {question.text}
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {question.options.map((option, oIdx) => (
                  <button
                    key={oIdx}
                    onClick={() => {
                      const newAnswers = [...answers];
                      newAnswers[actualIndex] = oIdx;
                      setAnswers(newAnswers);
                    }}
                    className={`w-full min-w-0 flex items-center gap-3 p-3 md:p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                      answers[actualIndex] === oIdx
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm'
                        : 'border-gray-50 hover:border-emerald-200 hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <div className={`w-4 h-4 md:w-5 md:h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                      answers[actualIndex] === oIdx
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-gray-300'
                    }`}>
                      <span className="text-[10px] md:text-xs">{String.fromCharCode(65 + oIdx)}</span>
                    </div>
                    <span className="flex-1 min-w-0 font-medium text-[14px] md:text-[15px] leading-relaxed break-words">{option}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Navigation */}
      <div className="flex flex-col md:flex-row items-center justify-between mt-12 gap-4">
        <button
          onClick={() => {
            setCurrentPage(prev => Math.max(0, prev - 1));
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          disabled={currentPage === 0}
          className="w-full md:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold text-gray-500 hover:bg-gray-50 disabled:opacity-30 transition-colors border border-gray-100 md:border-none"
        >
          <ChevronLeft className="w-5 h-5" /> Previous Page
        </button>

        <div className="flex items-center gap-2">
          {Array.from({ length: totalPages }).map((_, i) => (
            <button
              key={i}
              onClick={() => {
                setCurrentPage(i);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`w-2 h-2 rounded-full transition-all ${
                i === currentPage ? 'bg-emerald-600 w-6' : 'bg-gray-300'
              }`}
            />
          ))}
        </div>

        {currentPage === totalPages - 1 ? (
          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full md:w-auto flex items-center justify-center gap-2 bg-emerald-600 text-white px-10 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50"
          >
            <Send className="w-4 h-4" /> {isSubmitting ? 'Submitting...' : 'Submit Test'}
          </button>
        ) : (
          <button
            onClick={() => {
              setCurrentPage(prev => Math.min(totalPages - 1, prev + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="w-full md:w-auto flex items-center justify-center gap-2 bg-gray-900 text-white px-10 py-3 rounded-xl font-bold hover:bg-gray-800 transition-all"
          >
            Next Page <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};

export default TakeTest;
