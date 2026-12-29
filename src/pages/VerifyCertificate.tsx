import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { format } from 'date-fns';
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
  Award,
} from 'lucide-react';
import { db } from '../firebase';
import { TestResult } from '../types';
import Logo from '../components/Logo';
import { isPassingScore } from '../utils/certificateNumber';

const VerifyCertificate: React.FC = () => {
  const { certNo } = useParams<{ certNo: string }>();
  const normalizedCertNo = decodeURIComponent(certNo || '')
    .replace(/\/+$/, '')
    .trim()
    .toUpperCase();

  const [loading, setLoading] = useState(true);
  const [verifiedResult, setVerifiedResult] = useState<TestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const verify = async () => {
      if (!normalizedCertNo) {
        setVerifiedResult(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMessage(null);

      try {
        // Primary lookup: sequential certificateNo (AH{YYYY}{00001})
        const q = query(
          collection(db, 'results'),
          where('certificateNo', '==', normalizedCertNo),
          limit(5)
        );
        const snap = await getDocs(q);

        if (cancelled) return;

        const matchingDoc = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as TestResult))
          .find((r) => isPassingScore(Number(r.score || 0), Number(r.total || 0)));

        setVerifiedResult(matchingDoc || null);
      } catch (err) {
        console.error('Certificate verification failed:', err);
        if (!cancelled) {
          setErrorMessage('Could not verify certificate right now. Please try again shortly.');
          setVerifiedResult(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void verify();

    return () => {
      cancelled = true;
    };
  }, [normalizedCertNo]);

  const percentage =
    verifiedResult && verifiedResult.total > 0
      ? Math.round((verifiedResult.score / verifiedResult.total) * 100)
      : 0;

  const formattedDate = verifiedResult
    ? format(new Date(verifiedResult.submittedAt || Date.now()), 'MMMM dd, yyyy')
    : '';

  return (
    <div className="w-full min-w-0 max-w-lg mx-auto py-2 sm:py-4 space-y-3">
      <Helmet>
        <title>
          {normalizedCertNo
            ? `Verify Certificate ${normalizedCertNo} | AspirHub`
            : 'Certificate Verification | AspirHub'}
        </title>
      </Helmet>

      <div className="flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-500 hover:text-[#0A2558] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Verification Portal
        </span>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-xs space-y-3">
          <RefreshCw className="w-7 h-7 text-[#0D9488] animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">
            Verifying certificate <span className="font-mono font-bold text-[#0A2558]">{normalizedCertNo}</span>...
          </p>
        </div>
      ) : verifiedResult ? (
        <div className="w-full min-w-0 bg-white border border-emerald-200 rounded-2xl shadow-sm overflow-hidden">
          {/* Top Accent Strip */}
          <div className="h-1.5 bg-gradient-to-r from-[#0A2558] via-[#0D9488] to-[#C5A059]" />

          {/* Compact Verified Header */}
          <div className="py-4 px-5 text-center bg-gradient-to-b from-emerald-50/70 to-white border-b border-emerald-100 space-y-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0A2558] tracking-tight leading-snug">
                Certificate Verified Successfully!
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-snug">
                This certificate is authentic and has been officially issued by AspirHub.
              </p>
            </div>

            {/* Compact Inline Certificate Number Pill */}
            <div className="pt-1">
              <span className="inline-flex flex-wrap items-center justify-center gap-1.5 bg-[#FDFBF7] border border-[#C5A059] rounded-full px-3.5 py-1 text-sm">
                <span className="text-[10px] font-bold text-[#A6823B] uppercase tracking-wider">
                  Certificate No:
                </span>
                <span className="font-mono font-bold text-[#0A2558] tracking-wide">
                  {verifiedResult.certificateNo || normalizedCertNo}
                </span>
              </span>
            </div>
          </div>

          {/* Compact 2-Column Information | Details Table */}
          <div className="p-4 sm:p-5">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-[#0A2558] text-white text-[11px] font-bold uppercase tracking-wider">
                <div className="py-2 px-4 border-r border-white/15">Information</div>
                <div className="py-2 px-4">Details</div>
              </div>

              <div className="divide-y divide-slate-200 text-sm">
                <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-white">
                  <div className="py-2.5 px-4 font-semibold text-slate-600 border-r border-slate-200 bg-slate-50/70">
                    Student Name
                  </div>
                  <div className="py-2.5 px-4 font-bold text-[#0A2558] break-words min-w-0">
                    {verifiedResult.studentName}
                  </div>
                </div>

                <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-white">
                  <div className="py-2.5 px-4 font-semibold text-slate-600 border-r border-slate-200 bg-slate-50/70">
                    Examination
                  </div>
                  <div className="py-2.5 px-4 font-semibold text-slate-900 break-words min-w-0 leading-snug">
                    {verifiedResult.testTitle}
                  </div>
                </div>

                <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-white">
                  <div className="py-2.5 px-4 font-semibold text-slate-600 border-r border-slate-200 bg-slate-50/70">
                    Exam Type
                  </div>
                  <div className="py-2.5 px-4 font-medium text-slate-800">
                    Online MCQ Assessment
                  </div>
                </div>

                <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-white">
                  <div className="py-2.5 px-4 font-semibold text-slate-600 border-r border-slate-200 bg-slate-50/70">
                    Marks Obtained
                  </div>
                  <div className="py-2.5 px-4 font-bold text-[#0D9488] tabular-nums">
                    {verifiedResult.score} / {verifiedResult.total} ({percentage}%)
                  </div>
                </div>

                <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-white">
                  <div className="py-2.5 px-4 font-semibold text-slate-600 border-r border-slate-200 bg-slate-50/70">
                    Result
                  </div>
                  <div className="py-2.5 px-4">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Passed
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-[minmax(115px,39%)_1fr] bg-white">
                  <div className="py-2.5 px-4 font-semibold text-slate-600 border-r border-slate-200 bg-slate-50/70">
                    Issue Date
                  </div>
                  <div className="py-2.5 px-4 font-medium text-slate-900">
                    {formattedDate}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Compact Footer Verification Seal */}
          <div className="px-5 py-3.5 bg-[#FDFBF7] border-t border-[#E6DAC2] text-center space-y-2.5">
            <div className="inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#0A2558]">
              <Award className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
              <span>Authentic Certificate — Verified by AspirHub Certificate Verification System</span>
            </div>
            <div className="flex justify-center">
              <Logo size="sm" showTagline={true} variant="dark" />
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full min-w-0 bg-white border border-red-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="h-1.5 bg-red-600" />
          <div className="px-5 py-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-red-700">
              Invalid or Unverified Certificate Number
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
              {errorMessage ||
                'We could not find an authentic passing certificate matching this certificate number in our records.'}
            </p>
            {normalizedCertNo && (
              <div className="inline-block px-3.5 py-1 rounded-full bg-red-50 border border-red-200 font-mono text-sm font-bold text-red-700 break-all">
                {normalizedCertNo}
              </div>
            )}
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex items-center gap-2 bg-[#0A2558] text-white px-5 py-2 rounded-xl text-sm font-bold hover:bg-[#0F172A] transition-colors"
              >
                Return to AspirHub
              </Link>
            </div>
          </div>
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-center">
            <Logo size="sm" showTagline={true} variant="dark" />
          </div>
        </div>
      )}
    </div>
  );
};

export default VerifyCertificate;
