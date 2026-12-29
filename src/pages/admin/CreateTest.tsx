import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { collection, addDoc, doc, getDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ContentStatus, Question, Test } from '../../types';
import {
  Plus,
  Trash2,
  Save,
  ArrowLeft,
  Clock,
  FileText,
  BookOpen,
  Upload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import SubjectAutocomplete from '../../components/SubjectAutocomplete';
import mammoth from 'mammoth';

interface CreateTestProps {
  mode?: 'admin' | 'creator';
  returnPath?: string;
}

const CreateTest: React.FC<CreateTestProps> = ({ mode = 'admin', returnPath }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin, isSuspended } = useAuth();
  const isEditing = !!id;
  const resolvedReturnPath = returnPath || (mode === 'creator' ? '/creator/tests' : '/admin/tests');

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [timeLimit, setTimeLimit] = useState(30);
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [negativeMarkValue, setNegativeMarkValue] = useState(0.25);
  const [isPremium, setIsPremium] = useState(false);
  const [price, setPrice] = useState<number>(50);
  const [status, setStatus] = useState<ContentStatus>('published');
  const [originalCreatedBy, setOriginalCreatedBy] = useState<string>('');
  const [originalAuthorId, setOriginalAuthorId] = useState<string>('');
  const [originalAuthorName, setOriginalAuthorName] = useState<string>('');
  const [questions, setQuestions] = useState<Question[]>([
    { id: '1', text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }
  ]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEditing);
  const [createdTestId, setCreatedTestId] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [extractSuccess, setExtractSuccess] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      const fetchTest = async () => {
        try {
          const docRef = doc(db, 'tests', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data() as Test;
            const ownerUid = data.authorId || data.createdBy;
            if (mode === 'creator' && !isAdmin && user && ownerUid !== user.uid) {
              navigate(resolvedReturnPath);
              return;
            }
            setTitle(data.title);
            setSubject(data.subject || '');
            setDescription(data.description);
            setTimeLimit(data.timeLimit);
            setNegativeMarking(data.negativeMarking);
            setNegativeMarkValue(data.negativeMarkValue || 0.25);
            setIsPremium(Boolean(data.isPremium));
            setPrice(typeof data.price === 'number' && data.price > 0 ? data.price : 50);
            setStatus(data.status || 'published');
            setOriginalCreatedBy(data.createdBy || '');
            setOriginalAuthorId(data.authorId || data.createdBy || '');
            setOriginalAuthorName(data.authorName || '');
            setQuestions(data.questions.map(q => ({
              ...q,
              explanation: q.explanation || ''
            })));
          } else {
            navigate(resolvedReturnPath);
          }
        } catch (error) {
          console.error("Error fetching test:", error);
          setFormError('Failed to load test details.');
        } finally {
          setFetching(false);
        }
      };
      fetchTest();
    }
  }, [id, isEditing, navigate, mode, isAdmin, user, resolvedReturnPath]);

  const addQuestion = () => {
    setQuestions([...questions, { 
      id: Date.now().toString(), 
      text: '', 
      options: ['', '', '', ''], 
      correctIndex: 0,
      explanation: ''
    }]);
  };

  const removeQuestion = (index: number) => {
    if (questions.length > 1) {
      setQuestions(questions.filter((_, i) => i !== index));
    }
  };

  const updateQuestion = (index: number, field: keyof Question, value: any) => {
    const newQuestions = [...questions];
    newQuestions[index] = { ...newQuestions[index], [field]: value };
    setQuestions(newQuestions);
  };

  const updateOption = (qIndex: number, oIndex: number, value: string) => {
    const newQuestions = [...questions];
    newQuestions[qIndex].options = [...newQuestions[qIndex].options];
    newQuestions[qIndex].options[oIndex] = value;
    setQuestions(newQuestions);
  };

  const hasExistingFilledQuestions = questions.some(
    (q) => q.text.trim() !== '' || q.options.some((opt) => opt.trim() !== '')
  );

  const processQuestionFile = async (file: File) => {
    setExtractError(null);
    setExtractSuccess(null);

    const lowerName = file.name.toLowerCase();
    const isHtmlFile =
      file.type === 'text/html' || lowerName.endsWith('.html') || lowerName.endsWith('.htm');
    const isDocxFile =
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      lowerName.endsWith('.docx');

    if (!isHtmlFile && !isDocxFile) {
      setExtractError('Please upload a valid .html, .htm, or .docx file.');
      return;
    }

    if (file.size === 0) {
      setExtractError('The selected file is empty.');
      return;
    }

    const maxBytes = isDocxFile ? 5_000_000 : 2_500_000;
    if (file.size > maxBytes) {
      setExtractError(
        isDocxFile
          ? 'Word file is too large. Please upload a .docx file under 5 MB.'
          : 'HTML file is too large. Please upload a file under 2.5 MB.'
      );
      return;
    }

    if (!user) {
      setExtractError('Please sign in to import questions.');
      return;
    }

    setUploadedFileName(file.name);
    setIsExtracting(true);

    try {
      let extractedContent = '';

      if (isDocxFile) {
        const arrayBuffer = await file.arrayBuffer();
        const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
        extractedContent = (htmlResult.value || '').trim();

        if (!extractedContent) {
          const rawResult = await mammoth.extractRawText({ arrayBuffer });
          extractedContent = (rawResult.value || '').trim();
        }

        if (!extractedContent) {
          setExtractError('No readable content found in the uploaded Word (.docx) file.');
          return;
        }

        if (extractedContent.length > 2_500_000) {
          setExtractError('Extracted Word content is too large. Please split the document into smaller parts.');
          return;
        }
      } else {
        extractedContent = await file.text();
        if (!extractedContent.trim()) {
          setExtractError('No readable content found in the uploaded HTML file.');
          return;
        }
      }

      // Immediately extract a fallback title from <title> or <h1> if the title input is empty
      const domDoc = new DOMParser().parseFromString(extractedContent, 'text/html');
      const docTitle =
        domDoc.querySelector('title')?.textContent?.trim() ||
        domDoc.querySelector('h1')?.textContent?.trim() ||
        '';

      let currentTitle = title.trim();
      if (!currentTitle && docTitle) {
        setTitle(docTitle);
        currentTitle = docTitle;
      }

      const idToken = await user.getIdToken();
      const response = await fetch('/api/extract-mcqs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ html: extractedContent, fileName: file.name }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errorText =
          payload?.error ||
          `Could not extract MCQ questions from the ${isDocxFile ? 'Word (.docx)' : 'HTML'} file.`;
        const detail =
          typeof payload?.reason === 'string' && payload.reason && !errorText.includes(payload.reason)
            ? `${errorText} (${payload.reason})`
            : errorText;
        console.warn('MCQ extraction API error:', {
          status: response.status,
          error: payload?.error,
          reason: payload?.reason,
        });
        setExtractError(detail);
        return;
      }

      const rawExtracted = Array.isArray(payload?.questions) ? payload.questions : [];
      const extractedQuestions: Question[] = rawExtracted
        .map((q: any, idx: number) => {
          const text = typeof q?.text === 'string' ? q.text.trim() : '';
          const options = Array.isArray(q?.options)
            ? q.options.slice(0, 4).map((o: any) => String(o ?? '').trim())
            : [];
          if (!text || options.length !== 4 || options.some((o: string) => !o)) {
            return null;
          }
          const idxNum = Number(q?.correctIndex);
          const correctIndex =
            Number.isInteger(idxNum) && idxNum >= 0 && idxNum <= 3 ? idxNum : 0;
          return {
            id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
            text,
            options,
            correctIndex,
            explanation: typeof q?.explanation === 'string' ? q.explanation.trim() : '',
          };
        })
        .filter((q: Question | null): q is Question => q !== null);

      if (extractedQuestions.length === 0) {
        setExtractError(
          `No 4-option MCQ questions were found in this ${isDocxFile ? 'Word (.docx)' : 'HTML'} file.`
        );
        return;
      }

      if (!currentTitle && typeof payload?.title === 'string' && payload.title.trim()) {
        setTitle(payload.title.trim());
      }
      if (!subject.trim() && typeof payload?.subject === 'string' && payload.subject.trim()) {
        setSubject(payload.subject.trim());
      }
      if (
        !description.trim() &&
        typeof payload?.description === 'string' &&
        payload.description.trim()
      ) {
        setDescription(payload.description.trim());
      }

      if (hasExistingFilledQuestions && importMode === 'append') {
        setQuestions((prev) => [...prev, ...extractedQuestions]);
        setExtractSuccess(
          `Appended ${extractedQuestions.length} questions from "${file.name}". Please review and edit before saving.`
        );
      } else {
        setQuestions(extractedQuestions);
        setExtractSuccess(
          `Extracted ${extractedQuestions.length} questions from "${file.name}". Please review and edit before saving.`
        );
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error('MCQ extraction failed:', error);
      setExtractError(
        `Could not process the ${isDocxFile ? 'Word (.docx)' : 'HTML'} file right now: ${reason}`
      );
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processQuestionFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isExtracting) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processQuestionFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (isSuspended) {
      setFormError('Your account is temporarily suspended. You cannot create or edit tests right now.');
      return;
    }
    if (!title || questions.some(q => !q.text || q.options.some(o => !o))) {
      setFormError('Please enter a test title and fill out all questions and options.');
      return;
    }

    if (isPremium && (!price || isNaN(price) || price <= 0)) {
      setFormError('Please enter a valid price (৳) greater than 0 for a premium test.');
      return;
    }

    setLoading(true);
    try {
      const safeStatus: ContentStatus =
        isAdmin ? status : status === 'pending' ? 'pending' : 'published';
      const createdByValue = isEditing && originalCreatedBy ? originalCreatedBy : user?.uid || '';
      const authorIdValue = isEditing && originalAuthorId ? originalAuthorId : user?.uid || '';
      const authorNameValue =
        isEditing && originalAuthorName
          ? originalAuthorName
          : profile?.displayName?.trim() || user?.displayName?.trim() || 'Admin';

      const testData = {
        title,
        subject: subject.trim(),
        description,
        timeLimit,
        negativeMarking,
        negativeMarkValue: negativeMarking ? negativeMarkValue : 0,
        isPremium,
        price: isPremium ? Number(price) : 0,
        status: safeStatus,
        questions,
        updatedAt: Date.now(),
        createdBy: createdByValue,
        authorId: authorIdValue,
        authorName: authorNameValue,
      };

      if (isEditing) {
        await updateDoc(doc(db, 'tests', id), testData);
        navigate(resolvedReturnPath);
      } else {
        const docRef = await addDoc(collection(db, 'tests'), {
          ...testData,
          createdAt: Date.now(),
        });
        setCreatedTestId(docRef.id);
      }
    } catch (error) {
      console.error("Error saving test:", error);
      try {
        handleFirestoreError(error, isEditing ? OperationType.UPDATE : OperationType.CREATE, 'tests');
      } catch (err) {
        setFormError(isEditing ? 'Failed to update test.' : 'Failed to create test.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  if (createdTestId) {
    const baseUrl = process.env.APP_URL || window.location.origin;
    const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    const testLink = `${cleanBaseUrl}/test/${createdTestId}`;
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm text-center">
          <div className="bg-emerald-100 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Save className="text-emerald-600 w-10 h-10" />
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">MCQ Test Created!</h2>
          <p className="text-gray-500 mb-8">Your MCQ test is now live. Share the link below with your students.</p>
          
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex items-center justify-between gap-4 mb-8">
            <code className="text-sm text-emerald-700 font-mono truncate flex-1 text-left">
              {testLink}
            </code>
            <button
              onClick={() => {
                navigator.clipboard.writeText(testLink);
                setLinkCopied(true);
                setTimeout(() => setLinkCopied(false), 2000);
              }}
              className="bg-white px-3 py-2 rounded-lg border border-gray-200 hover:bg-emerald-50 hover:text-emerald-600 transition-all shadow-sm text-xs font-bold whitespace-nowrap"
              title="Copy link"
            >
              {linkCopied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <button
              onClick={() => navigate(resolvedReturnPath)}
              className="flex-1 bg-gray-900 text-white py-3 rounded-xl font-bold hover:bg-gray-800 transition-all"
            >
              View All Tests
            </button>
            <button
              onClick={() => {
                setCreatedTestId(null);
                setTitle('');
                setSubject('');
                setDescription('');
                setIsPremium(false);
                setPrice(50);
                setQuestions([{ id: '1', text: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }]);
              }}
              className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all"
            >
              Create Another Test
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-gray-500 hover:text-emerald-600 font-medium">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <h2 className="text-2xl font-bold text-gray-900">{isEditing ? 'Edit MCQ Test' : 'Create New MCQ Test'}</h2>
      </div>

      {isSuspended && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
          Your account is temporarily suspended. You cannot create or edit MCQ tests right now.
        </div>
      )}

      {formError && (
        <div className="mb-6 flex items-center justify-between gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
          <span>{formError}</span>
          <button type="button" onClick={() => setFormError(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="bg-white p-6 md:p-8 rounded-2xl border border-gray-100 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-600" />
                Import MCQs from HTML or Word (.docx)
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Upload a <span className="font-mono">.html</span>, <span className="font-mono">.htm</span>, or <span className="font-mono">.docx</span> question sheet to automatically extract title, subject, description, and questions.
              </p>
            </div>
            {hasExistingFilledQuestions && (
              <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-bold self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  disabled={isExtracting}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    importMode === 'replace'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('append')}
                  disabled={isExtracting}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    importMode === 'append'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Append
                </button>
              </div>
            )}
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              if (!isExtracting) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-2 w-full px-6 py-7 border-2 border-dashed rounded-2xl transition-all text-center ${
              isExtracting
                ? 'border-emerald-300 bg-emerald-50/70 cursor-wait'
                : isDragging
                ? 'border-emerald-500 bg-emerald-50 cursor-copy'
                : 'border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/50 cursor-pointer'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".html,.htm,.docx,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileUpload}
              disabled={isExtracting}
              className="hidden"
            />
            {isExtracting ? (
              <>
                <Loader2 className="w-7 h-7 text-emerald-600 animate-spin" />
                <span className="text-sm font-bold text-emerald-800">
                  Extracting questions from {uploadedFileName?.toLowerCase().endsWith('.docx') ? 'Word' : 'HTML'} file...
                </span>
                {uploadedFileName && (
                  <span className="text-xs text-emerald-600">{uploadedFileName}</span>
                )}
              </>
            ) : (
              <>
                <div className="bg-emerald-50 p-3 rounded-xl">
                  <FileText className="w-6 h-6 text-emerald-600" />
                </div>
                <span className="text-sm font-bold text-emerald-700">
                  Upload HTML or Word (.docx) File
                </span>
                <span className="text-xs text-gray-500">
                  Click or drag and drop a .html, .htm, or .docx file
                </span>
              </>
            )}
          </label>

          {extractSuccess && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span className="flex-1">{extractSuccess}</span>
              <button
                type="button"
                onClick={() => setExtractSuccess(null)}
                className="text-emerald-600 hover:text-emerald-800"
                aria-label="Dismiss message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {extractError && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span className="flex-1">{extractError}</span>
              <button
                type="button"
                onClick={() => setExtractError(null)}
                className="text-red-500 hover:text-red-700"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-bold text-gray-700">Test Title</label>
              <div className="relative">
                <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="e.g. BJS Preliminary Model Test"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="test-subject" className="text-sm font-bold text-gray-700">Subject</label>
              <SubjectAutocomplete
                id="test-subject"
                fieldType="subject"
                multiple={false}
                value={subject}
                onChange={setSubject}
                placeholder="e.g. Civil Procedure Code"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-700">Time Limit (minutes)</label>
              <div className="relative">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="number"
                  required
                  min="1"
                  value={isNaN(timeLimit) ? '' : timeLimit}
                  onChange={(e) => setTimeLimit(parseInt(e.target.value))}
                  className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-700">Negative Marking</label>
              <div className="flex items-center gap-4 py-2">
                <button
                  type="button"
                  onClick={() => setNegativeMarking(!negativeMarking)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                    negativeMarking ? 'bg-emerald-600' : 'bg-gray-200'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      negativeMarking ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span className="text-sm text-gray-600">{negativeMarking ? 'Enabled' : 'Disabled'}</span>
              </div>
            </div>
            {negativeMarking && (
              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700">Deduction per Wrong Answer</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={isNaN(negativeMarkValue) ? '' : negativeMarkValue}
                  onChange={(e) => setNegativeMarkValue(parseFloat(e.target.value))}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-700 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                Premium Test
              </label>
              <div className="flex items-center gap-4 py-2">
                <button
                  type="button"
                  onClick={() => setIsPremium(!isPremium)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                    isPremium ? 'bg-amber-500' : 'bg-gray-200'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      isPremium ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span className={`text-sm font-medium ${isPremium ? 'text-amber-700' : 'text-gray-600'}`}>
                  {isPremium ? 'Paid / Premium' : 'Free for Everyone'}
                </span>
              </div>
            </div>
            {isPremium && (
              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700">Price (BDT ৳)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-600 font-bold text-sm">
                    ৳
                  </span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={isNaN(price) ? '' : price}
                    onChange={(e) => setPrice(parseFloat(e.target.value))}
                    className="w-full pl-9 pr-4 py-2 border border-amber-200 bg-amber-50/40 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-semibold"
                    placeholder="e.g. 100"
                  />
                </div>
              </div>
            )}
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-bold text-gray-700">Publication Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ContentStatus)}
                className="w-full sm:w-64 px-3.5 py-2 border border-gray-200 rounded-lg bg-white text-sm font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                <option value="published">Published (Visible to everyone)</option>
                <option value="pending">Pending Review (Hidden)</option>
                {isAdmin && <option value="rejected">Rejected (Hidden)</option>}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-700">Description & Instructions</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none h-24 resize-none"
              placeholder="Add helpful instructions for students..."
            />
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-gray-900">Questions ({questions.length})</h3>
            <button
              type="button"
              onClick={addQuestion}
              className="flex items-center gap-2 bg-emerald-50 text-emerald-600 px-4 py-2 rounded-lg text-sm font-bold hover:bg-emerald-100 transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Question
            </button>
          </div>

          {questions.map((q, qIndex) => (
            <div key={q.id} className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-6 relative">
              <button
                type="button"
                onClick={() => removeQuestion(qIndex)}
                className="absolute top-6 right-6 text-gray-300 hover:text-red-500 transition-colors"
              >
                <Trash2 className="w-5 h-5" />
              </button>

              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700">Question {qIndex + 1}</label>
                <input
                  type="text"
                  required
                  value={q.text}
                  onChange={(e) => updateQuestion(qIndex, 'text', e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="Enter your question here..."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {q.options.map((option, oIndex) => (
                  <div key={oIndex} className="flex items-center gap-3">
                    <input
                      type="radio"
                      name={`correct-${q.id}`}
                      checked={q.correctIndex === oIndex}
                      onChange={() => updateQuestion(qIndex, 'correctIndex', oIndex)}
                      className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
                    />
                    <input
                      type="text"
                      required
                      value={option}
                      onChange={(e) => updateOption(qIndex, oIndex, e.target.value)}
                      className={`flex-1 p-2 border rounded-lg outline-none transition-all ${
                        q.correctIndex === oIndex 
                          ? 'border-emerald-500 bg-emerald-50' 
                          : 'border-gray-200 focus:border-emerald-500'
                      }`}
                      placeholder={`Option ${oIndex + 1}`}
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700 flex items-center gap-2">
                  <BookOpen className="w-4 h-4" /> Explanation (Optional)
                </label>
                <textarea
                  value={q.explanation || ''}
                  onChange={(e) => updateQuestion(qIndex, 'explanation', e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none h-20 resize-none text-sm"
                  placeholder="Add a brief explanation for the correct answer..."
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={loading || isExtracting || isSuspended}
            className="flex items-center gap-2 bg-emerald-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50"
          >
            <Save className="w-5 h-5" />
            {loading ? (isEditing ? 'Updating...' : 'Saving...') : (isEditing ? 'Update Test' : 'Save Test')}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateTest;
