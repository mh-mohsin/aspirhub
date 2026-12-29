import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { collection, addDoc, doc, getDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { Blog, ContentStatus, Question } from '../../types';
import {
  Save,
  ArrowLeft,
  FileText,
  Layers,
  Bold,
  List,
  ListOrdered,
  Hash,
  Eye,
  X,
  Lock,
  Loader2,
  Sparkles,
  Trash2,
  Plus,
  CheckCircle2,
  BookOpen,
  Code,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import mammoth from 'mammoth';
import SubjectAutocomplete from '../../components/SubjectAutocomplete';
import RichTextEditor from '../../components/RichTextEditor';
import { calculateReadingTimeMinutes, getBlogPreview } from '../../lib/utils';

function isStandaloneHtmlDocument(html: string): boolean {
  return /<!doctype\s+html|<html\b|<script\b/i.test(html);
}

const MAX_CONTENT_LENGTH = 500_000;
const MAX_DOCX_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_HTML_SIZE_BYTES = 2.5 * 1024 * 1024;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface CreateBlogProps {
  mode?: 'admin' | 'creator';
  returnPath?: string;
}

const CreateBlog: React.FC<CreateBlogProps> = ({ mode = 'admin', returnPath }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin, isSuspended } = useAuth();
  const isEditing = !!id;
  const resolvedReturnPath = returnPath || (mode === 'creator' ? '/creator/notes' : '/admin/blogs');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [contentType, setContentType] = useState<'markdown' | 'html'>('html');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [price, setPrice] = useState<number>(50);
  const [status, setStatus] = useState<ContentStatus>('published');
  const [originalAuthorId, setOriginalAuthorId] = useState<string>('');
  const [originalAuthorName, setOriginalAuthorName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEditing);
  const [showPreview, setShowPreview] = useState(false);
  const [useRawSource, setUseRawSource] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [summaryPoints, setSummaryPoints] = useState<string[]>([]);
  const [practiceQuestions, setPracticeQuestions] = useState<Question[]>([]);
  const [isGeneratingCompanion, setIsGeneratingCompanion] = useState(false);
  const [formMessage, setFormMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showPreview && contentType === 'html' && previewIframeRef.current) {
      const iframe = previewIframeRef.current;
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <style>
                html, body { 
                  margin: 0; 
                  padding: 4px;
                  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                  line-height: 1.6;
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
                img, video, iframe, table, div, p, span, h1, h2, h3, h4, h5, h6 {
                  max-width: 100% !important;
                }
                img { 
                  height: auto; 
                }
                table {
                  display: block;
                  width: 100% !important;
                  border-collapse: collapse;
                  overflow-x: auto;
                  -webkit-overflow-scrolling: touch;
                  margin: 1rem 0;
                }
                th, td {
                  border: 1px solid #d1d5db;
                  padding: 0.55rem 0.75rem;
                  text-align: left;
                  vertical-align: top;
                }
                th {
                  background-color: #f3f4f6;
                  font-weight: 700;
                  color: #111827;
                }
                blockquote {
                  border-left: 4px solid #059669;
                  background-color: #ecfdf5;
                  color: #065f46;
                  padding: 0.65rem 1rem;
                  margin: 1rem 0;
                  border-radius: 0 0.5rem 0.5rem 0;
                }
                ul { list-style-type: disc; padding-left: 1.5rem; margin: 0.5rem 0 0.9rem; }
                ol { list-style-type: decimal; padding-left: 1.5rem; margin: 0.5rem 0 0.9rem; }
                h1 { font-size: 1.75rem; font-weight: 800; color: #0f172a; margin: 1.1rem 0 0.65rem; border-bottom: 2px solid #e5e7eb; padding-bottom: 0.35rem; }
                h2 { font-size: 1.4rem; font-weight: 700; color: #0f172a; margin: 1rem 0 0.5rem; }
                h3 { font-size: 1.15rem; font-weight: 700; color: #065f46; margin: 0.9rem 0 0.45rem; }
                hr { border: none; border-top: 1px solid #d1d5db; margin: 1.25rem 0; }
                a { color: #059669; text-decoration: underline; }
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
              ${content}
              <script>
                const updateHeight = () => {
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
                    type: 'preview-resize', 
                    height: height
                  }, '*');
                };
                window.onload = updateHeight;
                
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
                      type: 'preview-resize', 
                      height: height
                    }, '*');
                  }
                });
                resizeObserver.observe(document.body);
              </script>
            </body>
          </html>
        `);
        doc.close();
      }
    }
  }, [showPreview, contentType, content]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'preview-resize' && previewIframeRef.current) {
        previewIframeRef.current.style.height = `${event.data.height}px`;
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (isEditing) {
      const fetchBlog = async () => {
        try {
          const docRef = doc(db, 'blogs', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data() as Blog;
            if (mode === 'creator' && !isAdmin && user && data.authorId !== user.uid) {
              navigate(resolvedReturnPath);
              return;
            }
            setTitle(data.title);
            setContent(data.content);
            setContentType(data.contentType || 'markdown');
            const initialCats = Array.isArray(data.categories) && data.categories.length > 0
              ? data.categories
              : data.category
              ? [data.category]
              : [];
            setSelectedCategories(
              Array.from(
                new Set(
                  initialCats
                    .map((c) => (typeof c === 'string' ? c.trim().replace(/\s+/g, ' ').toUpperCase() : ''))
                    .filter(Boolean)
                )
              )
            );
            setSubject(data.subject);
            setTopic(data.topic);
            setIsPremium(Boolean(data.isPremium));
            setPrice(typeof data.price === 'number' && data.price > 0 ? data.price : 50);
            setStatus(data.status || 'published');
            setOriginalAuthorId(data.authorId || '');
            setOriginalAuthorName(data.authorName || '');
            setSummaryPoints(Array.isArray(data.summaryPoints) ? data.summaryPoints.filter(Boolean) : []);
            setPracticeQuestions(
              Array.isArray(data.practiceQuestions)
                ? data.practiceQuestions.map((q, idx) => ({
                    id: q.id || `pq-${idx}-${Date.now()}`,
                    text: q.text || '',
                    options: Array.isArray(q.options)
                      ? [...q.options, '', '', '', ''].slice(0, 4)
                      : ['', '', '', ''],
                    correctIndex:
                      typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
                        ? q.correctIndex
                        : 0,
                    explanation: q.explanation || '',
                  }))
                : []
            );
          } else {
            navigate(resolvedReturnPath);
          }
        } catch (error) {
          console.error("Error fetching blog:", error);
          setFormMessage({ type: 'error', text: 'Failed to load study note details.' });
        } finally {
          setFetching(false);
        }
      };
      fetchBlog();
    }
  }, [id, isEditing, navigate, mode, isAdmin, user, resolvedReturnPath]);

  const insertText = (before: string, after: string = '') => {
    const textarea = document.getElementById('blog-content') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);
    const newText = text.substring(0, start) + before + selectedText + after + text.substring(end);
    
    setContent(newText);
    
    // Reset focus and selection
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, end + before.length);
    }, 0);
  };

  const generateTOC = () => {
    const lines = content.split('\n');
    const headers = lines.filter(line => line.startsWith('#'));
    if (headers.length === 0) {
      setFormMessage({ type: 'error', text: 'No headings found for TOC. Prefix headings with # first.' });
      return;
    }
    
    const toc = '## Table of Contents\n' + headers.map(h => {
      const level = h.match(/^#+/)?.[0].length || 1;
      const text = h.replace(/^#+\s*/, '');
      const link = text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
      return `${'  '.repeat(level - 1)}- [${text}](#${link})`;
    }).join('\n') + '\n\n';
    
    setContent(toc + content);
    setFormMessage({ type: 'success', text: 'Table of Contents added.' });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isHtml =
      file.type === 'text/html' || lowerName.endsWith('.html') || lowerName.endsWith('.htm');
    const isDocx =
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      lowerName.endsWith('.docx');

    if (!isHtml && !isDocx) {
      setFormMessage({ type: 'error', text: 'Please upload a valid .html, .htm, or .docx file.' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size === 0) {
      setFormMessage({ type: 'error', text: 'The selected file is empty.' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (isDocx && file.size > MAX_DOCX_SIZE_BYTES) {
      setFormMessage({ type: 'error', text: 'Word (.docx) file must be 5 MB or smaller.' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (isHtml && file.size > MAX_HTML_SIZE_BYTES) {
      setFormMessage({ type: 'error', text: 'HTML file must be 2.5 MB or smaller.' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setFormMessage(null);
    setIsUploadingFile(true);

    try {
      if (isDocx) {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        let bodyHtml = result.value?.trim() || '';

        if (!bodyHtml) {
          const rawResult = await mammoth.extractRawText({ arrayBuffer });
          const rawText = rawResult.value?.trim() || '';
          if (!rawText) {
            setFormMessage({ type: 'error', text: 'No readable content found in this Word document.' });
            return;
          }
          bodyHtml = rawText
            .split(/\n{2,}/)
            .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br />')}</p>`)
            .join('\n');
        }

        const cleanDocxHtml = bodyHtml.trim();
        if (cleanDocxHtml.length > MAX_CONTENT_LENGTH) {
          setFormMessage({
            type: 'error',
            text: 'Converted Word document is too large to save (embedded images may exceed the 500 KB limit). Please compress images or shorten the note.',
          });
          return;
        }

        setContent(cleanDocxHtml);
        setContentType('html');
        setUseRawSource(false);
        setShowPreview(false);

        if (!title.trim()) {
          const parsedDoc = new DOMParser().parseFromString(cleanDocxHtml, 'text/html');
          const extractedTitle =
            parsedDoc.querySelector('h1')?.textContent?.trim() ||
            parsedDoc.querySelector('h2')?.textContent?.trim() ||
            file.name.replace(/\.docx$/i, '').replace(/_/g, ' ').trim();
          if (extractedTitle) setTitle(extractedTitle);
        }

        setFormMessage({
          type: 'success',
          text: `Imported "${file.name}" into the Rich Text Editor. You can edit formatting directly or click Show Preview.`,
        });
      } else {
        const text = await file.text();
        if (text.length > MAX_CONTENT_LENGTH) {
          setFormMessage({
            type: 'error',
            text: 'HTML content exceeds the 500 KB storage limit. Please reduce the file size.',
          });
          return;
        }

        setContent(text);
        setContentType('html');
        setShowPreview(true);

        if (!title.trim()) {
          const parsedDoc = new DOMParser().parseFromString(text, 'text/html');
          const htmlTitle =
            parsedDoc.querySelector('title')?.textContent?.trim() ||
            parsedDoc.querySelector('h1')?.textContent?.trim() ||
            parsedDoc.querySelector('h2')?.textContent?.trim() ||
            file.name.replace(/\.html?$/i, '').replace(/_/g, ' ').trim();
          if (htmlTitle) setTitle(htmlTitle);
        }

        setFormMessage({
          type: 'success',
          text: `Loaded "${file.name}" successfully.`,
        });
      }
    } catch (error) {
      console.error('Error importing file:', error);
      setFormMessage({
        type: 'error',
        text: isDocx
          ? 'Failed to read this Word (.docx) file. Please make sure it is a valid, unencrypted .docx document.'
          : 'Failed to read the uploaded HTML file.',
      });
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerateStudyCompanion = async () => {
    if (!content.trim()) {
      setFormMessage({ type: 'error', text: 'Please add study note content first before generating summary and quiz.' });
      return;
    }
    if (!user) {
      setFormMessage({ type: 'error', text: 'Please sign in again to use the AI Study Companion generator.' });
      return;
    }

    setFormMessage(null);
    setIsGeneratingCompanion(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/generate-study-companion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          title,
          content,
          contentType,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errorText = data?.error || 'Failed to generate smart summary and practice quiz.';
        const detail =
          typeof data?.reason === 'string' && data.reason && !errorText.includes(data.reason)
            ? `${errorText} (${data.reason})`
            : errorText;
        console.warn('Study companion API error:', {
          status: response.status,
          error: data?.error,
          reason: data?.reason,
        });
        setFormMessage({
          type: 'error',
          text: detail,
        });
        return;
      }

      const nextSummary = Array.isArray(data?.summaryPoints)
        ? data.summaryPoints.map((p: unknown) => String(p ?? '').trim()).filter(Boolean)
        : [];
      const nextQuestions: Question[] = Array.isArray(data?.practiceQuestions)
        ? data.practiceQuestions.map((q: any, idx: number) => ({
            id: `pq-${Date.now()}-${idx}`,
            text: String(q?.text ?? '').trim(),
            options: Array.isArray(q?.options)
              ? [...q.options.map((o: any) => String(o ?? '').trim()), '', '', '', ''].slice(0, 4)
              : ['', '', '', ''],
            correctIndex:
              Number.isInteger(Number(q?.correctIndex)) && Number(q?.correctIndex) >= 0 && Number(q?.correctIndex) <= 3
                ? Number(q.correctIndex)
                : 0,
            explanation: String(q?.explanation ?? '').trim(),
          }))
        : [];

      setSummaryPoints(nextSummary);
      setPracticeQuestions(nextQuestions);
      setFormMessage({
        type: 'success',
        text: `Generated ${nextSummary.length} key takeaways and ${nextQuestions.length} practice MCQs. Review or edit them below before saving.`,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error('Error generating study companion:', error);
      setFormMessage({
        type: 'error',
        text: `Network error while generating smart summary and quiz: ${reason}`,
      });
    } finally {
      setIsGeneratingCompanion(false);
    }
  };

  const updateSummaryPoint = (index: number, value: string) => {
    setSummaryPoints((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const removeSummaryPoint = (index: number) => {
    setSummaryPoints((prev) => prev.filter((_, i) => i !== index));
  };

  const addSummaryPoint = () => {
    if (summaryPoints.length >= 10) return;
    setSummaryPoints((prev) => [...prev, '']);
  };

  const updatePracticeQuestion = (index: number, patch: Partial<Question>) => {
    setPracticeQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const updatePracticeOption = (qIndex: number, optIndex: number, value: string) => {
    setPracticeQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const nextOptions = [...q.options];
        nextOptions[optIndex] = value;
        return { ...q, options: nextOptions };
      })
    );
  };

  const removePracticeQuestion = (index: number) => {
    setPracticeQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const addPracticeQuestion = () => {
    if (practiceQuestions.length >= 10) return;
    setPracticeQuestions((prev) => [
      ...prev,
      {
        id: `pq-${Date.now()}-${prev.length}`,
        text: '',
        options: ['', '', '', ''],
        correctIndex: 0,
        explanation: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMessage(null);
    if (isSuspended) {
      setFormMessage({ type: 'error', text: 'Your account is temporarily suspended. You cannot publish or edit notes right now.' });
      return;
    }
    const hasMeaningfulContent =
      Boolean(getBlogPreview(content, contentType, 10).trim()) ||
      /<img\b|<table\b|<hr\b/i.test(content);
    if (!title.trim() || !hasMeaningfulContent) {
      setFormMessage({ type: 'error', text: 'Please enter a title and content.' });
      return;
    }

    if (isPremium && (!price || isNaN(price) || price <= 0)) {
      setFormMessage({ type: 'error', text: 'Please enter a valid price (৳) greater than 0 for a premium note.' });
      return;
    }

    setLoading(true);
    try {
      const safeStatus: ContentStatus =
        isAdmin ? status : status === 'pending' ? 'pending' : 'published';
      const authorIdValue = isEditing && originalAuthorId ? originalAuthorId : user?.uid || '';
      const authorNameValue =
        isEditing && originalAuthorName
          ? originalAuthorName
          : profile?.displayName?.trim() || user?.displayName?.trim() || 'Admin';

      const cleanedSummaryPoints = summaryPoints
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 10);

      const cleanedPracticeQuestions: Question[] = practiceQuestions
        .map((q, idx) => ({
          id: q.id || `pq-${idx}-${Date.now()}`,
          text: q.text.trim(),
          options: q.options.map((opt) => opt.trim()),
          correctIndex: q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
          explanation: (q.explanation || '').trim(),
        }))
        .filter((q) => q.text.length > 0 && q.options.every((opt) => opt.length > 0))
        .slice(0, 10);

      const readingTimeMinutes = calculateReadingTimeMinutes(content, contentType);

      const blogData = {
        title,
        content,
        contentType,
        categories: selectedCategories.map(cat => cat.toUpperCase()),
        subject,
        topic,
        isPremium,
        price: isPremium ? Number(price) : 0,
        status: safeStatus,
        updatedAt: Date.now(),
        authorId: authorIdValue,
        authorName: authorNameValue,
        summaryPoints: cleanedSummaryPoints,
        practiceQuestions: cleanedPracticeQuestions,
        readingTimeMinutes,
      };

      if (isEditing) {
        await updateDoc(doc(db, 'blogs', id), blogData);
      } else {
        await addDoc(collection(db, 'blogs'), {
          ...blogData,
          createdAt: Date.now(),
          views: 0,
        });
      }
      navigate(resolvedReturnPath);
    } catch (error) {
      console.error("Error saving blog:", error);
      try {
        handleFirestoreError(error, isEditing ? OperationType.UPDATE : OperationType.CREATE, 'blogs');
      } catch (err) {
        setFormMessage({ type: 'error', text: isEditing ? 'Failed to update study note.' : 'Failed to publish study note.' });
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

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-gray-500 hover:text-emerald-600 font-medium">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <h2 className="text-2xl font-bold text-gray-900">{isEditing ? 'Edit Study Note' : 'Write New Study Note'}</h2>
      </div>

      {isSuspended && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
          Your account is temporarily suspended. You cannot publish or edit study notes right now.
        </div>
      )}

      {formMessage && (
        <div
          className={`mb-6 flex items-center justify-between gap-3 p-4 rounded-xl border text-sm font-medium ${
            formMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          <span>{formMessage.text}</span>
          <button type="button" onClick={() => setFormMessage(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1 space-y-2">
              <label className="text-sm font-bold text-gray-700">Note Title</label>
              <div className="relative">
                <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-lg font-bold"
                  placeholder="Enter a clear, engaging title..."
                />
              </div>
            </div>
            <div className="md:w-72 space-y-2">
              <label className="text-sm font-bold text-gray-700">Upload HTML or Word (.docx) File</label>
              <label
                className={`flex items-center justify-center gap-2 w-full px-4 py-3 border-2 border-dashed border-emerald-200 rounded-xl transition-all group ${
                  isUploadingFile
                    ? 'opacity-70 cursor-wait bg-emerald-50/60'
                    : 'cursor-pointer hover:border-emerald-500 hover:bg-emerald-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".html,.htm,.docx,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  disabled={isUploadingFile}
                  onChange={handleFileUpload}
                  className="hidden"
                />
                {isUploadingFile ? (
                  <>
                    <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
                    <span className="text-sm font-bold text-emerald-700">Converting...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5 text-emerald-600 group-hover:scale-110 transition-transform" />
                    <span className="text-sm font-bold text-emerald-700">Choose HTML or .docx</span>
                  </>
                )}
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="blog-subject" className="text-sm font-bold text-gray-700">Subject</label>
              <SubjectAutocomplete
                id="blog-subject"
                multiple={false}
                value={subject}
                onChange={setSubject}
                placeholder="e.g. Civil Procedure Code"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-700">Topic</label>
              <div className="relative">
                <Layers className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                  placeholder="e.g. Res Judicata"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-700 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-500" />
                Premium Note
              </label>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPremium}
                  onClick={() => setIsPremium(!isPremium)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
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
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-700 font-bold">৳</span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={isNaN(price) ? '' : price}
                    onChange={(e) => setPrice(parseFloat(e.target.value))}
                    className="w-full pl-9 pr-4 py-2 border border-amber-200 bg-amber-50/40 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none font-semibold"
                    placeholder="50"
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
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm">
          <div className="bg-gray-50 px-4 sm:px-6 py-3 border-b border-gray-100 rounded-t-2xl flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {contentType === 'markdown' ? (
                <>
                  <button
                    type="button"
                    onClick={() => insertText('**', '**')}
                    className="p-2 hover:bg-white rounded-lg text-gray-600 transition-colors cursor-pointer"
                    title="Bold"
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertText('- ')}
                    className="p-2 hover:bg-white rounded-lg text-gray-600 transition-colors cursor-pointer"
                    title="Bullet List"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertText('1. ')}
                    className="p-2 hover:bg-white rounded-lg text-gray-600 transition-colors cursor-pointer"
                    title="Numbered List"
                  >
                    <ListOrdered className="w-4 h-4" />
                  </button>
                  <div className="w-px h-6 bg-gray-200 mx-1" />
                  <button
                    type="button"
                    onClick={() => insertText('### ')}
                    className="p-2 hover:bg-white rounded-lg text-gray-600 transition-colors cursor-pointer"
                    title="Heading"
                  >
                    <Hash className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={generateTOC}
                    className="px-3 py-1.5 hover:bg-white rounded-lg text-xs font-bold text-emerald-600 transition-colors cursor-pointer"
                  >
                    Generate TOC
                  </button>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg">
                    <FileText className="w-4 h-4" />
                    {showPreview
                      ? 'Document Preview'
                      : useRawSource || isStandaloneHtmlDocument(content)
                      ? 'HTML Source'
                      : 'Rich Text Editor'}
                    {showPreview && (
                      <button
                        type="button"
                        onClick={() => {
                          setContentType('markdown');
                          setUseRawSource(false);
                          setShowPreview(false);
                        }}
                        className="ml-1 text-gray-400 hover:text-red-500 cursor-pointer"
                        title="Switch back to Markdown"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {!showPreview && !isStandaloneHtmlDocument(content) && (
                    <button
                      type="button"
                      onClick={() => setUseRawSource((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-emerald-700 bg-white border border-gray-200 hover:border-emerald-200 transition-colors cursor-pointer"
                      title={useRawSource ? 'Switch to visual Rich Text Editor' : 'View/edit raw HTML source'}
                    >
                      <Code className="w-3.5 h-3.5" />
                      {useRawSource ? 'Visual Editor' : 'HTML Source'}
                    </button>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowPreview(!showPreview)}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                showPreview ? 'bg-emerald-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-emerald-300 hover:text-emerald-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {showPreview ? 'Edit Source' : 'Show Preview'}
            </button>
          </div>

          <div className="p-0 rounded-b-2xl">
            {showPreview ? (
              <div className={contentType === 'markdown' ? "p-6 sm:p-8 prose prose-emerald max-w-none min-h-[320px] bg-white rounded-b-2xl" : "bg-white rounded-b-2xl overflow-hidden"}>
                {contentType === 'markdown' ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{content || '*Nothing to preview yet*'}</ReactMarkdown>
                ) : (
                  <iframe
                    ref={previewIframeRef}
                    title="Document Preview"
                    className="w-full border-none overflow-hidden block"
                    sandbox="allow-scripts allow-same-origin"
                    style={{ minHeight: '320px' }}
                  />
                )}
              </div>
            ) : contentType === 'html' && !useRawSource && !isStandaloneHtmlDocument(content) ? (
              <RichTextEditor
                value={content}
                onChange={setContent}
                placeholder="Write your study note here — format headings, colors, highlights, lists, and tables directly..."
              />
            ) : (
              <textarea
                id="blog-content"
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full p-6 sm:p-8 min-h-[320px] focus:outline-none text-gray-800 leading-relaxed font-mono text-sm rounded-b-2xl"
                placeholder={contentType === 'markdown' ? "Write your study note here using Markdown..." : "Paste or edit your HTML code here..."}
              />
            )}
          </div>
        </div>

        {/* Summary & Practice Quiz Generator */}
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
          <div className={`px-6 py-4 flex items-center justify-center sm:justify-start ${
            summaryPoints.length > 0 || practiceQuestions.length > 0
              ? 'border-b border-emerald-100 bg-emerald-50/40'
              : ''
          }`}>
            <button
              type="button"
              onClick={handleGenerateStudyCompanion}
              disabled={!content.trim() || isGeneratingCompanion || isUploadingFile || isSuspended}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isGeneratingCompanion ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Summary &amp; Practice Quiz
                </>
              )}
            </button>
          </div>

          {(summaryPoints.length > 0 || practiceQuestions.length > 0) && (
          <div className="p-6 space-y-8">
            {/* Key Takeaways Editor */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  Key Takeaways (Quick Revision)
                  <span className="text-xs font-semibold text-gray-400">({summaryPoints.length})</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addSummaryPoint}
                    disabled={summaryPoints.length >= 10}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Point
                  </button>
                  {summaryPoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSummaryPoints([])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 px-2.5 py-1 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear
                    </button>
                  )}
                </div>
              </div>

              {summaryPoints.length === 0 ? (
                <p className="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-xl px-4 py-3">
                  No key takeaways added yet. Click the generate button above or add bullet points manually.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {summaryPoints.map((point, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="mt-2.5 w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <textarea
                        rows={2}
                        value={point}
                        onChange={(e) => updateSummaryPoint(idx, e.target.value)}
                        placeholder={`Key takeaway #${idx + 1}...`}
                        className="flex-1 px-3.5 py-2 border border-gray-200 rounded-xl text-sm text-gray-800 focus:ring-2 focus:ring-emerald-500 outline-none resize-y"
                      />
                      <button
                        type="button"
                        onClick={() => removeSummaryPoint(idx)}
                        className="mt-2 p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        title="Remove point"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Practice Quiz Editor */}
            <div className="space-y-3 pt-6 border-t border-gray-100">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-600" />
                  Inline Practice Quiz MCQs
                  <span className="text-xs font-semibold text-gray-400">({practiceQuestions.length})</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addPracticeQuestion}
                    disabled={practiceQuestions.length >= 10}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Question
                  </button>
                  {practiceQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPracticeQuestions([])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 px-2.5 py-1 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear All
                    </button>
                  )}
                </div>
              </div>

              {practiceQuestions.length === 0 ? (
                <p className="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-xl px-4 py-3">
                  No practice quiz questions added yet. Click the generate button above or add questions manually.
                </p>
              ) : (
                <div className="space-y-4">
                  {practiceQuestions.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className="p-4 sm:p-5 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                          Q{qIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={q.text}
                          onChange={(e) => updatePracticeQuestion(qIdx, { text: e.target.value })}
                          placeholder="Enter practice question..."
                          className="flex-1 px-3 py-2 border border-gray-200 bg-white rounded-lg text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removePracticeQuestion(qIdx)}
                          className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer shrink-0"
                          title="Remove question"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = q.correctIndex === optIdx;
                          return (
                            <div
                              key={optIdx}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-colors ${
                                isCorrect
                                  ? 'bg-emerald-50 border-emerald-300'
                                  : 'bg-white border-gray-200'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`correct-${q.id}`}
                                checked={isCorrect}
                                onChange={() => updatePracticeQuestion(qIdx, { correctIndex: optIdx })}
                                className="accent-emerald-600 cursor-pointer"
                                title="Mark as correct answer"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => updatePracticeOption(qIdx, optIdx, e.target.value)}
                                placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                className="flex-1 text-sm bg-transparent text-gray-800 outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={q.explanation || ''}
                        onChange={(e) => updatePracticeQuestion(qIdx, { explanation: e.target.value })}
                        placeholder="Brief explanation (shown after answering)..."
                        className="w-full px-3 py-1.5 border border-gray-200 bg-white rounded-lg text-xs text-gray-700 focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          )}
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={loading || isSuspended || isUploadingFile || isGeneratingCompanion}
            className="flex items-center gap-2 bg-emerald-600 text-white px-10 py-4 rounded-2xl font-bold hover:bg-emerald-700 transition-all shadow-xl shadow-emerald-100 disabled:opacity-50"
          >
            <Save className="w-5 h-5" />
            {loading ? (isEditing ? 'Updating...' : 'Publishing...') : (isEditing ? 'Update Note' : 'Publish Note')}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateBlog;
