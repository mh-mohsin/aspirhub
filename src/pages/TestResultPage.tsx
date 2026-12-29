import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Test, TestResult } from '../types';
import { CheckCircle2, XCircle, Download, Home, RefreshCw, AlertCircle, BookOpen, Award, Eye, X } from 'lucide-react';
import { format } from 'date-fns';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import {
  CertificateData,
  CertificateTemplate,
  downloadCertificatePdf,
} from '../components/CertificateTemplate';
import { ensureCertificateNo, isPassingScore } from '../utils/certificateNumber';
import Logo from '../components/Logo';

const TestResultPage = () => {
  const { id } = useParams();
  const [result, setResult] = useState<TestResult | null>(null);
  const [test, setTest] = useState<Test | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingCert, setIsGeneratingCert] = useState(false);
  const [showCertPreview, setShowCertPreview] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [previewScale, setPreviewScale] = useState(0.72);
  const resultRef = useRef<HTMLDivElement>(null);
  const certRef = useRef<HTMLDivElement>(null);
  const certPreviewBodyRef = useRef<HTMLDivElement>(null);
  const backfillStartedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!showCertPreview) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowCertPreview(false);
      }
    };

    const updateScale = () => {
      const container = certPreviewBodyRef.current;
      const maxModalWidth = Math.min(window.innerWidth - 32, 1024);
      const availableWidth = container
        ? Math.max(240, container.clientWidth - 32)
        : Math.max(240, maxModalWidth - 32);
      const maxModalHeight = window.innerHeight * 0.9;
      // Reserve ~64px for the top action bar and ~32px for preview padding
      const availableHeight = Math.max(180, maxModalHeight - 96);
      const fitScale = Math.min(availableWidth / 1123, availableHeight / 794, 0.85);
      setPreviewScale(Math.max(0.24, Math.floor(fitScale * 1000) / 1000));
    };

    updateScale();
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updateScale);
    const resizeObserver = typeof ResizeObserver !== 'undefined' && certPreviewBodyRef.current
      ? new ResizeObserver(updateScale)
      : null;
    if (resizeObserver && certPreviewBodyRef.current) {
      resizeObserver.observe(certPreviewBodyRef.current);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updateScale);
      resizeObserver?.disconnect();
    };
  }, [showCertPreview]);

  useEffect(() => {
    if (!id) return;

    setLoading(true);
    setError(null);

    // Use onSnapshot for real-time updates and better reliability 
    // especially right after document creation
    const unsubscribe = onSnapshot(doc(db, 'results', id), 
      async (resultSnap) => {
        if (resultSnap.exists()) {
          const resultData = { id: resultSnap.id, ...resultSnap.data() } as TestResult;
          setResult(resultData);
          
          try {
            const testSnap = await getDoc(doc(db, 'tests', resultData.testId));
            if (testSnap.exists()) {
              setTest(testSnap.data() as Test);
            } else {
              console.error("Associated test not found:", resultData.testId);
              setError("Test data not found.");
            }
          } catch (err) {
            console.error("Error fetching test data:", err);
            setError("Failed to load test details.");
          }
          setLoading(false);
        } else {
          // If it doesn't exist yet, we keep loading for a bit 
          // as it might be a propagation delay
          console.log("Result document doesn't exist yet...");
          // After 5 seconds, if it still doesn't exist, show error
          const timeout = setTimeout(() => {
            if (loading) {
              setLoading(false);
              setError("Result not found.");
            }
          }, 5000);
          return () => clearTimeout(timeout);
        }
      },
      (err) => {
        console.error("Snapshot error:", err);
        setError("Permission denied or connection error.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [id]);

  // Automatically backfill sequential certificateNo for older passing results
  useEffect(() => {
    if (!result || !result.id) return;
    if (!isPassingScore(result.score, result.total)) return;
    if (result.certificateNo && /^AH\d{9}$/.test(result.certificateNo)) return;
    if (backfillStartedForRef.current === result.id) return;

    backfillStartedForRef.current = result.id;
    ensureCertificateNo(result)
      .then((newCertNo) => {
        if (newCertNo) {
          setResult((prev) => (prev && prev.id === result.id ? { ...prev, certificateNo: newCertNo } : prev));
        }
      })
      .catch((err) => {
        console.error('Failed to backfill certificateNo:', err);
        backfillStartedForRef.current = null;
      });
  }, [result]);

  const [isGenerating, setIsGenerating] = useState(false);

  const downloadPDF = async () => {
    const pdfElement = document.getElementById('pdf-content');
    if (!pdfElement || isGenerating) return;
    
    setIsGenerating(true);
    setPdfError(null);
    try {
      // Ensure fonts are loaded
      await document.fonts.ready;
      
      // Temporarily make it visible but off-screen and ensure it's in the layout flow
      pdfElement.style.position = 'fixed';
      pdfElement.style.left = '0';
      pdfElement.style.top = '0';
      pdfElement.style.zIndex = '9999';
      pdfElement.style.visibility = 'visible';
      pdfElement.style.opacity = '1';

      // Wait a bit for the browser to actually paint the element
      await new Promise(resolve => setTimeout(resolve, 500));

      const canvas = await html2canvas(pdfElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 800,
      });
      
      // Hide it again
      pdfElement.style.position = 'fixed';
      pdfElement.style.left = '-9999px';
      pdfElement.style.visibility = 'hidden';
      
      const imgData = canvas.toDataURL('image/jpeg', 0.88);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      let heightLeft = pdfHeight;
      let position = 0;
      const pageHeight = pdf.internal.pageSize.getHeight();

      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight, undefined, 'FAST');
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight, undefined, 'FAST');
        heightLeft -= pageHeight;
      }

      pdf.save(`MCQ_Result_${result?.studentName}_${result?.testTitle}.pdf`);
    } catch (error) {
      console.error("PDF generation error:", error);
      setPdfError("Failed to generate PDF. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
      <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
      <p className="text-gray-500 font-medium">Loading result...</p>
    </div>
  );

  if (!result) return (
    <div className="text-center py-20 bg-white rounded-3xl border border-gray-100 shadow-sm max-w-md mx-auto mt-12">
      <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
      <h2 className="text-xl font-bold text-gray-900 mb-2">Result Not Found</h2>
      <p className="text-gray-500 mb-6">{error || "This result could not be found. It may still be processing or the link may be invalid."}</p>
      <Link to="/" className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-emerald-700 transition-all">
        Go Home
      </Link>
    </div>
  );

  if (!test) return (
    <div className="text-center py-20 bg-white rounded-3xl border border-gray-100 shadow-sm max-w-md mx-auto mt-12">
      <AlertCircle className="w-16 h-16 text-amber-500 mx-auto mb-4" />
      <h2 className="text-xl font-bold text-gray-900 mb-2">Test Data Unavailable</h2>
      <p className="text-gray-500 mb-6">{error || "Your score was found, but the original test questions are no longer available."}</p>
      <Link to="/" className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-emerald-700 transition-all">
        Go Home
      </Link>
    </div>
  );

  const percentage = Math.round((result.score / result.total) * 100);

  const correctCount = result.answers.reduce((acc, ans, i) => {
    return ans === test.questions[i].correctIndex ? acc + 1 : acc;
  }, 0);
  
  const answeredCount = result.answers.filter(ans => ans !== -1).length;
  const incorrectCount = answeredCount - correctCount;
  const resultDocId = id || result.id || 'UNKNOWN';
  const certificateData: CertificateData = {
    id: resultDocId,
    certificateNo: result.certificateNo,
    studentName: result.studentName,
    testTitle: result.testTitle,
    score: result.score,
    total: result.total,
    submittedAt: result.submittedAt,
  };

  const handleDownloadCertificate = async () => {
    if (!certRef.current || isGeneratingCert) return;
    setIsGeneratingCert(true);
    setCertError(null);
    try {
      let resolvedCertNo = result.certificateNo;
      if (!resolvedCertNo || !/^AH\d{9}$/.test(resolvedCertNo)) {
        try {
          const generated = await ensureCertificateNo(result);
          if (generated) {
            resolvedCertNo = generated;
            setResult((prev) => (prev && prev.id === result.id ? { ...prev, certificateNo: generated } : prev));
          }
        } catch (err) {
          console.error('Could not persist certificateNo before PDF export:', err);
        }
      }
      await downloadCertificatePdf(certRef.current, {
        ...certificateData,
        certificateNo: resolvedCertNo,
      });
    } catch (err) {
      console.error('Certificate generation error:', err);
      setCertError('Failed to generate certificate PDF. Please try again.');
    } finally {
      setIsGeneratingCert(false);
    }
  };

  return (
    <div className="w-full min-w-0 max-w-2xl mx-auto space-y-8 px-0 sm:px-4">
      {/* Summary Card */}
      <div className="w-full min-w-0 bg-white p-5 sm:p-8 rounded-3xl border border-gray-100 shadow-sm text-center relative overflow-hidden">
        <div className={`absolute top-0 left-0 w-full h-2 ${percentage >= 50 ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
        
        <div className="flex flex-col items-center min-w-0">
          <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-4 ${percentage >= 50 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
            <span className="text-3xl font-black">{percentage}%</span>
          </div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-6">Passing Score: 50%</p>
          
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 break-words max-w-full">Congratulations, {result.studentName}!</h1>
          <p className="text-gray-500 mt-2 break-words max-w-full">You have completed <span className="font-bold text-gray-700 break-words">{result.testTitle}</span></p>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-10 w-full">
            <div className="text-center p-4 bg-gray-50 rounded-2xl">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Score</p>
              <p className="text-xl font-bold text-gray-900">{result.score} / {result.total}</p>
            </div>
            <div className="text-center p-4 bg-emerald-50 rounded-2xl">
              <p className="text-xs font-bold text-emerald-400 uppercase tracking-widest mb-1">Correct</p>
              <p className="text-xl font-bold text-emerald-600">{correctCount}</p>
            </div>
            <div className="text-center p-4 bg-red-50 rounded-2xl">
              <p className="text-xs font-bold text-red-400 uppercase tracking-widest mb-1">Wrong</p>
              <p className="text-xl font-bold text-red-600">{incorrectCount}</p>
            </div>
            <div className="text-center p-4 bg-gray-50 rounded-2xl">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Status</p>
              <p className={`text-xl font-bold ${percentage >= 50 ? 'text-emerald-600' : 'text-red-600'}`}>
                {percentage >= 50 ? 'Passed' : 'Failed'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 mt-10">
            {percentage >= 50 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleDownloadCertificate()}
                  disabled={isGeneratingCert}
                  className={`flex items-center gap-2 bg-[#0D9488] text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-teal-100 cursor-pointer ${isGeneratingCert ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#0F766E]'}`}
                >
                  {isGeneratingCert ? (
                    <><RefreshCw className="w-4 h-4 animate-spin" /> Preparing Certificate...</>
                  ) : (
                    <><Award className="w-4 h-4" /> Download Certificate</>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCertPreview(true)}
                  className="flex items-center gap-2 bg-[#F0FDFA] text-[#0D9488] border border-[#99F6E4] px-4 py-2.5 rounded-xl font-bold hover:bg-[#CCFBF1] transition-all cursor-pointer"
                >
                  <Eye className="w-4 h-4" /> Preview
                </button>
              </>
            )}
            <button
              onClick={downloadPDF}
              disabled={isGenerating}
              className={`flex items-center gap-2 bg-gray-900 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-gray-200 cursor-pointer ${isGenerating ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-800'}`}
            >
              {isGenerating ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Generating PDF...</>
              ) : (
                <><Download className="w-4 h-4" /> Download Answer Sheet PDF</>
              )}
            </button>
            <Link
              to="/"
              className="flex items-center gap-2 text-gray-500 px-6 py-2.5 rounded-xl font-bold hover:bg-gray-50 transition-all"
            >
              <Home className="w-4 h-4" /> Home
            </Link>
          </div>
          {(certError || pdfError) && (
            <div
              role="alert"
              className="mt-4 w-full max-w-md flex items-center justify-between gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5"
            >
              <span className="flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {certError || pdfError}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCertError(null);
                  setPdfError(null);
                }}
                aria-label="Dismiss error"
                className="text-red-500 hover:text-red-700 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Review Section (Visible to user) */}
      <div ref={resultRef} className="w-full min-w-0 bg-white p-4 md:p-6 rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="w-full min-w-0 max-w-lg mx-auto space-y-5">
          {/* Header and content as before... */}
          <div className="text-center space-y-2.5 pb-5 border-b-2 border-gray-50">
            <div className="flex justify-center">
              <Logo size="sm" showTagline={true} />
            </div>
            <div className="flex flex-col items-center gap-4">
              <h2 className="text-sm md:text-base font-bold text-gray-800 text-center leading-relaxed px-4">{result.testTitle}</h2>
              <div className="flex flex-col md:flex-row items-center gap-1.5 md:gap-3 text-[9px] md:text-[10px] font-medium text-gray-500">
                <span className="bg-gray-100 px-2.5 py-0.5 rounded-full">Student: {result.studentName}</span>
                <span className="bg-gray-100 px-2.5 py-0.5 rounded-full">Date: {format(result.submittedAt, 'PPP p')}</span>
              </div>
            </div>
            
            <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto mt-3">
              <div className="bg-emerald-50 p-1.5 rounded-xl border border-emerald-100">
                <p className="text-[6px] md:text-[7px] font-bold text-emerald-500 uppercase tracking-widest">সঠিক</p>
                <p className="text-xs md:text-sm font-black text-emerald-700">{correctCount}</p>
              </div>
              <div className="bg-red-50 p-1.5 rounded-xl border border-red-100">
                <p className="text-[6px] md:text-[7px] font-bold text-red-500 uppercase tracking-widest">ভুল</p>
                <p className="text-xs md:text-sm font-black text-red-700">{incorrectCount}</p>
              </div>
              <div className="bg-gray-50 p-1.5 rounded-xl border border-gray-100">
                <p className="text-[6px] md:text-[7px] font-bold text-gray-500 uppercase tracking-widest">Score</p>
                <p className="text-xs md:text-sm font-black text-gray-900">{result.score}/{result.total}</p>
              </div>
            </div>
          </div>

          <div className="space-y-4 md:space-y-5">
            {test.questions.map((q, i) => {
              const isCorrect = result.answers[i] === q.correctIndex;
              const selectedAnswer = result.answers[i];
              
              return (
                <div key={q.id} className="bg-gray-50/30 p-2.5 md:p-0 md:bg-transparent rounded-xl border border-gray-100 md:border-none space-y-2.5">
                  <div className="flex items-start gap-2 md:gap-2.5 min-w-0">
                    <div className={`w-4 h-4 md:w-5 md:h-5 rounded flex items-center justify-center flex-shrink-0 mt-0.5 font-bold text-[9px] md:text-[10px] ${isCorrect ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                      {i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-[13px] md:text-[14px] font-semibold text-gray-900 mb-2.5 leading-relaxed break-words">{q.text}</h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                        {q.options.map((option, oIndex) => {
                          const isSelected = selectedAnswer === oIndex;
                          const isCorrectOption = q.correctIndex === oIndex;
                          
                          let borderClass = 'border-gray-100';
                          let bgClass = 'bg-white';
                          let icon = null;

                          if (isCorrectOption) {
                            borderClass = 'border-emerald-500';
                            bgClass = 'bg-emerald-50';
                            icon = <div className="flex items-center gap-1"><span className="text-[9px] font-semibold text-emerald-600 uppercase leading-none">সঠিক</span><CheckCircle2 className="w-3 h-3 text-emerald-600" /></div>;
                          } else if (isSelected && !isCorrect) {
                            borderClass = 'border-red-500';
                            bgClass = 'bg-red-50';
                            icon = <div className="flex items-center gap-1"><span className="text-[9px] font-semibold text-red-600 uppercase leading-none">ভুল</span><XCircle className="w-3 h-3 text-red-600" /></div>;
                          }

                          return (
                            <div 
                              key={oIndex}
                              className={`min-w-0 flex items-center justify-between gap-2 p-2 md:p-2.5 rounded-lg border transition-all ${borderClass} ${bgClass}`}
                            >
                              <span className={`min-w-0 flex-1 text-[12px] md:text-[13px] font-medium leading-relaxed break-words ${isCorrectOption ? 'text-emerald-900' : isSelected ? 'text-red-900' : 'text-gray-700'}`}>
                                {String.fromCharCode(65 + oIndex)}. {option}
                              </span>
                              <div className="flex-shrink-0">
                                {icon}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {q.explanation && (
                        <div className="mt-2.5 p-2.5 bg-blue-50 rounded-lg border border-blue-100">
                          <p className="text-[9px] font-semibold text-blue-500 uppercase tracking-widest mb-1 flex items-center gap-1">
                            <BookOpen className="w-2.5 h-2.5" /> ব্যাখ্যা
                          </p>
                          <p className="text-[11.5px] md:text-[12.5px] text-blue-800 leading-relaxed break-words">
                            {q.explanation}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hidden PDF Content (Always styled for desktop/A4) */}
      <div id="pdf-content" style={{ position: 'fixed', left: '-9999px', top: '0', width: '800px', backgroundColor: 'white', padding: '40px', zIndex: -9999, visibility: 'hidden' }}>
        <div className="text-center space-y-3 pb-6 border-b-2 border-gray-100">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
            <Logo size="md" showTagline={true} />
          </div>
          <div className="flex flex-col items-center gap-4">
            <h2 className="text-xl font-bold text-gray-800 text-center leading-relaxed px-8">{result.testTitle}</h2>
            <div className="flex items-center gap-3 text-xs font-medium text-gray-500">
              <span className="bg-gray-100 px-2.5 py-0.5 rounded-full">Student: {result.studentName}</span>
              <span className="bg-gray-100 px-2.5 py-0.5 rounded-full">Date: {format(result.submittedAt, 'PPP p')}</span>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto mt-4">
            <div className="bg-emerald-50 p-2 rounded-xl border border-emerald-100 text-center">
              <p className="text-[8px] font-bold text-emerald-500 uppercase tracking-widest">Correct</p>
              <p className="text-lg font-black text-emerald-700">{correctCount}</p>
            </div>
            <div className="bg-red-50 p-2 rounded-xl border border-red-100 text-center">
              <p className="text-[8px] font-bold text-red-500 uppercase tracking-widest">Incorrect</p>
              <p className="text-lg font-black text-red-700">{incorrectCount}</p>
            </div>
            <div className="bg-gray-50 p-2 rounded-xl border border-gray-100 text-center">
              <p className="text-[8px] font-bold text-gray-500 uppercase tracking-widest">Score</p>
              <p className="text-lg font-black text-gray-900">{result.score}/{result.total}</p>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-6">
          {test.questions.map((q, i) => {
            const isCorrect = result.answers[i] === q.correctIndex;
            const selectedAnswer = result.answers[i];
            
            return (
              <div key={q.id} className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className={`w-6 h-6 rounded flex items-center justify-center flex-shrink-0 mt-0.5 font-bold text-xs ${isCorrect ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                    {i + 1}
                  </div>
                  <div className="flex-1">
                    <h3 className="text-[15px] font-semibold text-gray-900 mb-3 leading-relaxed">{q.text}</h3>
                    
                    <div className="grid grid-cols-2 gap-2">
                      {q.options.map((option, oIndex) => {
                        const isSelected = selectedAnswer === oIndex;
                        const isCorrectOption = q.correctIndex === oIndex;
                        
                        let borderClass = 'border-gray-100';
                        let bgClass = 'bg-white';
                        let icon = null;

                        if (isCorrectOption) {
                          borderClass = 'border-emerald-500';
                          bgClass = 'bg-emerald-50';
                          icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />;
                        } else if (isSelected && !isCorrect) {
                          borderClass = 'border-red-500';
                          bgClass = 'bg-red-50';
                          icon = <XCircle className="w-3.5 h-3.5 text-red-600" />;
                        }

                        return (
                          <div 
                            key={oIndex}
                            className={`flex items-center justify-between p-2.5 rounded-lg border ${borderClass} ${bgClass}`}
                          >
                            <span className={`text-[12.5px] font-medium leading-relaxed pr-2 ${isCorrectOption ? 'text-emerald-900' : isSelected ? 'text-red-900' : 'text-gray-700'}`}>
                              {String.fromCharCode(65 + oIndex)}. {option}
                            </span>
                            <div className="flex-shrink-0">
                              {icon}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {q.explanation && (
                      <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                        <p className="text-[10px] font-semibold text-blue-500 uppercase tracking-widest mb-1 flex items-center gap-1">
                          <BookOpen className="w-3 h-3" /> ব্যাখ্যা
                        </p>
                        <p className="text-[12px] text-blue-800 leading-relaxed">
                          {q.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-12 pt-8 border-t border-gray-100 text-center text-gray-400 text-xs">
          Generated by AspirHub — A Central Platform for Aspirants • {format(new Date(), 'PPP p')}
        </div>
      </div>

      {/* Off-screen Landscape A4 Certificate Template for PDF Export */}
      {percentage >= 50 && (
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
          <CertificateTemplate ref={certRef} data={certificateData} />
        </div>
      )}

      {/* Certificate Preview Modal */}
      {showCertPreview && percentage >= 50 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-3 sm:p-5 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="certificate-preview-title"
          onClick={() => setShowCertPreview(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative z-50 shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-5 h-5 text-[#0D9488] shrink-0" />
                <h3
                  id="certificate-preview-title"
                  className="text-sm font-bold text-[#0F172A] truncate"
                >
                  Certificate of Achievement Preview
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadCertificate()}
                  disabled={isGeneratingCert}
                  className="inline-flex items-center gap-1.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold px-3.5 py-2 rounded-lg transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {isGeneratingCert ? (
                    <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Exporting...</>
                  ) : (
                    <><Download className="w-3.5 h-3.5" /> Download PDF</>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCertPreview(false)}
                  className="inline-flex items-center justify-center w-9 h-9 text-slate-700 hover:text-[#0F172A] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                  aria-label="Close certificate preview"
                  title="Close (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div
              ref={certPreviewBodyRef}
              className="flex-1 min-h-0 p-4 bg-slate-100 overflow-auto flex items-center justify-center"
            >
              <div
                style={{
                  width: `${Math.round(1123 * previewScale)}px`,
                  height: `${Math.round(794 * previewScale)}px`,
                  position: 'relative',
                  flexShrink: 0,
                  borderRadius: '8px',
                  boxShadow: '0 10px 30px rgba(15, 23, 42, 0.14)',
                  backgroundColor: '#FDFBF7',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top left',
                    width: '1123px',
                    height: '794px',
                  }}
                >
                  <CertificateTemplate data={certificateData} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TestResultPage;
