import React, { useEffect, useState } from 'react';
import { collection, query, orderBy, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { TestResult } from '../../types';
import { format } from 'date-fns';
import { Search, User, Eye, ArrowLeft, Trash2, CheckCircle2, AlertCircle, X, Loader2 } from 'lucide-react';
import { useSearchParams, Link } from 'react-router-dom';
import ConfirmModal from '../../components/ConfirmModal';

const ViewResults = () => {
  const [searchParams] = useSearchParams();
  const testIdFilter = searchParams.get('testId');
  
  const [results, setResults] = useState<TestResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingDelete, setPendingDelete] = useState<TestResult | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    const fetchResults = async () => {
      try {
        const q = query(collection(db, 'results'), orderBy('submittedAt', 'desc'));
        const snap = await getDocs(q);
        let data = snap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as TestResult));
        
        if (testIdFilter) {
          data = data.filter(r => r.testId === testIdFilter);
        }
        
        setResults(data);
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'results');
        } catch {
          setNotification({ type: 'error', message: 'Failed to load student results.' });
        }
      } finally {
        setLoading(false);
      }
    };
    void fetchResults();
  }, [testIdFilter]);

  useEffect(() => {
    if (notification?.type !== 'success') return;
    const timer = window.setTimeout(() => setNotification(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notification]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deletingId) return;
    const target = pendingDelete;
    setDeletingId(target.id);
    setNotification(null);

    try {
      await deleteDoc(doc(db, 'results', target.id));
      setResults((prev) => prev.filter((r) => r.id !== target.id));
      setPendingDelete(null);
      setNotification({
        type: 'success',
        message: `Deleted result sheet for ${target.studentName}. It has been removed from the Leaderboard.`,
      });
    } catch (error) {
      setPendingDelete(null);
      try {
        handleFirestoreError(error, OperationType.DELETE, `results/${target.id}`);
      } catch {
        setNotification({
          type: 'error',
          message: `Failed to delete result sheet for ${target.studentName}. Please ensure you have admin permissions.`,
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const filteredResults = results.filter(r => 
    r.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.testTitle.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {testIdFilter && (
            <Link to="/admin/tests" className="p-2 hover:bg-gray-100 rounded-full transition-colors">
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </Link>
          )}
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {testIdFilter ? `Results: ${results[0]?.testTitle || 'Test'}` : 'All Student Results'}
            </h2>
            {testIdFilter && (
              <p className="text-sm text-gray-500">Total Submissions: {results.length}</p>
            )}
          </div>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name or test title..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
      </div>

      {notification && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Card List (<768px) */}
      <div className="block md:hidden w-full min-w-0 space-y-3">
        {filteredResults.map((result) => {
          const pct = Math.round((result.score / result.total) * 100);
          const passed = result.score / result.total >= 0.5;
          return (
            <div
              key={result.id}
              className="w-full min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2.5 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="bg-gray-100 p-1.5 rounded-full shrink-0">
                    <User className="w-4 h-4 text-gray-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-gray-900 break-words leading-snug">
                      {result.studentName}
                    </p>
                    {!testIdFilter && (
                      <p className="text-xs text-gray-500 break-words leading-snug mt-0.5">
                        {result.testTitle}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                    passed ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                  }`}
                >
                  {pct}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-medium tabular-nums">
                  Score:{' '}
                  <strong className={passed ? 'text-emerald-700' : 'text-red-700'}>
                    {result.score} / {result.total}
                  </strong>
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-gray-50 text-gray-500 tabular-nums">
                  {format(result.submittedAt, 'MMM dd, p')}
                </span>
              </div>

              <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-1.5 rounded-full ${passed ? 'bg-emerald-500' : 'bg-red-500'}`}
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  to={`/test-result/${result.id}`}
                  className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-2 rounded-lg text-xs font-bold hover:bg-emerald-100 transition-all"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View Sheet
                </Link>
                <button
                  type="button"
                  onClick={() => setPendingDelete(result)}
                  disabled={deletingId === result.id}
                  className="inline-flex items-center justify-center gap-1.5 bg-red-50 text-red-600 px-3 py-2 rounded-lg text-xs font-bold hover:bg-red-100 transition-all disabled:opacity-50 cursor-pointer"
                  title={`Delete result for ${result.studentName}`}
                >
                  {deletingId === result.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Delete
                </button>
              </div>
            </div>
          );
        })}
        {filteredResults.length === 0 && !loading && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-12 text-center text-gray-500 text-sm">
            No results found.
          </div>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block w-full min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 text-xs font-bold text-gray-400 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Student Name</th>
                {!testIdFilter && <th className="px-6 py-4">Test Title</th>}
                <th className="px-6 py-4">Score</th>
                <th className="px-6 py-4">Percentage</th>
                <th className="px-6 py-4">Date & Time</th>
                <th className="px-6 py-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredResults.map(result => (
                <tr key={result.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-gray-100 p-1.5 rounded-full">
                        <User className="w-4 h-4 text-gray-500" />
                      </div>
                      <span className="font-medium text-gray-900">{result.studentName}</span>
                    </div>
                  </td>
                  {!testIdFilter && <td className="px-6 py-4 text-gray-600">{result.testTitle}</td>}
                  <td className="px-6 py-4">
                    <span className={`font-bold ${result.score / result.total >= 0.5 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {result.score} / {result.total}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-full bg-gray-100 rounded-full h-1.5 max-w-[60px]">
                        <div 
                          className={`h-1.5 rounded-full ${result.score / result.total >= 0.5 ? 'bg-emerald-500' : 'bg-red-500'}`}
                          style={{ width: `${(result.score / result.total) * 100}%` }}
                        ></div>
                      </div>
                      <span className="text-xs font-bold text-gray-600">
                        {Math.round((result.score / result.total) * 100)}%
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-500 text-sm">
                    {format(result.submittedAt, 'MMM dd, p')}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Link 
                        to={`/test-result/${result.id}`}
                        className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-600 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-100 transition-all whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Sheet
                      </Link>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(result)}
                        disabled={deletingId === result.id}
                        className="inline-flex items-center gap-1.5 bg-red-50 text-red-600 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        title={`Delete result for ${result.studentName}`}
                      >
                        {deletingId === result.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredResults.length === 0 && !loading && (
                <tr>
                  <td colSpan={testIdFilter ? 5 : 6} className="px-6 py-12 text-center text-gray-500">
                    No results found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        title="Delete Result Sheet"
        message={
          <>
            Are you sure you want to delete this result sheet for{' '}
            <strong className="text-[#0F172A]">{pendingDelete?.studentName}</strong>? This will also
            remove it from the Leaderboard.
          </>
        }
        confirmLabel="Delete Result"
        variant="danger"
        loading={Boolean(deletingId)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

export default ViewResults;
