import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { CreatorApplication, UserProfile } from '../../types';
import { format } from 'date-fns';
import ConfirmModal from '../../components/ConfirmModal';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Save,
  UserMinus,
  Users,
  X,
  XCircle,
} from 'lucide-react';

interface ManageCreatorsProps {
  onPendingCountChange?: (count: number) => void;
}

const APP_STATUS_BADGE: Record<CreatorApplication['status'], string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-[#F0FDFA] text-[#0D9488] border-[#99F6E4]',
  rejected: 'bg-red-50 text-red-700 border-red-200',
};

const ManageCreators: React.FC<ManageCreatorsProps> = ({ onPendingCountChange }) => {
  const [tab, setTab] = useState<'applications' | 'creators'>('applications');
  const [applications, setApplications] = useState<CreatorApplication[]>([]);
  const [creators, setCreators] = useState<UserProfile[]>([]);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'reject'; app: CreatorApplication }
    | { type: 'revoke'; creator: UserProfile }
    | null
  >(null);

  const syncPending = (apps: CreatorApplication[]) => {
    onPendingCountChange?.(apps.filter((a) => a.status === 'pending').length);
  };

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [appsSnap, creatorsSnap] = await Promise.all([
          getDocs(query(collection(db, 'creatorApplications'), limit(300))),
          getDocs(query(collection(db, 'users'), where('role', '==', 'creator'), limit(300))),
        ]);

        const appsData = appsSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as CreatorApplication))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        const creatorsData = creatorsSnap.docs.map(
          (d) => ({ ...(d.data() as UserProfile), uid: d.id })
        );

        const initialRates: Record<string, string> = {};
        creatorsData.forEach((c) => {
          initialRates[c.uid] = String(
            typeof c.commissionRate === 'number' ? c.commissionRate : 80
          );
        });

        setApplications(appsData);
        setCreators(creatorsData);
        setRateDrafts(initialRates);
        syncPending(appsData);
      } catch (err) {
        console.error('Error loading creators management data:', err);
        setFeedback({ type: 'error', message: 'Failed to load creator applications or creators.' });
      } finally {
        setLoading(false);
      }
    };

    void fetchAll();
  }, []);

  const handleApproveApplication = async (app: CreatorApplication) => {
    if (processingId) return;
    setProcessingId(app.id);
    setFeedback(null);

    try {
      await setDoc(
        doc(db, 'users', app.userId),
        {
          role: 'creator',
          commissionRate: 80,
          creatorBio: app.bio.slice(0, 1500),
          displayName: app.fullName.slice(0, 120),
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'publicCreators', app.userId),
        {
          uid: app.userId,
          displayName: app.fullName.slice(0, 120),
          bio: app.bio.slice(0, 1500),
          expertiseSubjects: (app.expertiseSubjects || []).slice(0, 15),
          updatedAt: Date.now(),
        },
        { merge: true }
      );

      await updateDoc(doc(db, 'creatorApplications', app.id), {
        status: 'approved',
      });

      const updatedApps = applications.map((item) =>
        item.id === app.id ? { ...item, status: 'approved' as const } : item
      );
      setApplications(updatedApps);
      syncPending(updatedApps);

      setCreators((prev) => {
        if (prev.some((c) => c.uid === app.userId)) return prev;
        return [
          ...prev,
          {
            uid: app.userId,
            email: app.userEmail,
            displayName: app.fullName,
            role: 'creator',
            commissionRate: 80,
            creatorBio: app.bio,
          },
        ];
      });
      setRateDrafts((prev) => ({ ...prev, [app.userId]: '80' }));

      setFeedback({
        type: 'success',
        message: `Approved ${app.fullName} as a Creator (80% commission rate).`,
      });
    } catch (err) {
      console.error('Error approving creator application:', err);
      try {
        handleFirestoreError(err, OperationType.WRITE, `creatorApplications/${app.id}`);
      } catch {
        setFeedback({ type: 'error', message: 'Failed to approve creator application.' });
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectApplication = async (app: CreatorApplication) => {
    if (processingId) return;
    setProcessingId(app.id);
    setFeedback(null);

    try {
      await updateDoc(doc(db, 'creatorApplications', app.id), {
        status: 'rejected',
      });
      const updatedApps = applications.map((item) =>
        item.id === app.id ? { ...item, status: 'rejected' as const } : item
      );
      setApplications(updatedApps);
      syncPending(updatedApps);
      setConfirmAction(null);
      setFeedback({
        type: 'success',
        message: `Rejected creator application from ${app.fullName}.`,
      });
    } catch (err) {
      console.error('Error rejecting application:', err);
      setConfirmAction(null);
      setFeedback({ type: 'error', message: 'Failed to reject creator application.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveCommissionRate = async (creator: UserProfile) => {
    if (processingId) return;
    const raw = rateDrafts[creator.uid];
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) {
      setFeedback({ type: 'error', message: 'Commission rate must be between 0% and 100%.' });
      return;
    }

    setProcessingId(creator.uid);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'users', creator.uid), {
        commissionRate: Math.round(numeric),
      });
      setCreators((prev) =>
        prev.map((c) =>
          c.uid === creator.uid ? { ...c, commissionRate: Math.round(numeric) } : c
        )
      );
      setFeedback({
        type: 'success',
        message: `Updated ${creator.displayName || creator.email}'s commission rate to ${Math.round(
          numeric
        )}%.`,
      });
    } catch (err) {
      console.error('Error updating commission rate:', err);
      setFeedback({ type: 'error', message: 'Failed to update commission rate.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleRevokeCreator = async (creator: UserProfile) => {
    if (processingId) return;

    setProcessingId(creator.uid);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'users', creator.uid), { role: 'user' });
      await deleteDoc(doc(db, 'publicCreators', creator.uid)).catch(() => undefined);
      setCreators((prev) => prev.filter((c) => c.uid !== creator.uid));
      setConfirmAction(null);
      setFeedback({
        type: 'success',
        message: `Revoked creator status for ${creator.displayName || creator.email}.`,
      });
    } catch (err) {
      console.error('Error revoking creator status:', err);
      setConfirmAction(null);
      setFeedback({ type: 'error', message: 'Failed to revoke creator status.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'reject') {
      void handleRejectApplication(confirmAction.app);
    } else {
      void handleRevokeCreator(confirmAction.creator);
    }
  };

  const pendingCount = applications.filter((a) => a.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A] flex items-center gap-2">
            <Users className="w-6 h-6 text-[#0D9488]" />
            Creator Approvals & Management
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Review creator applications and manage commission rates.
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setTab('applications')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'applications'
                ? 'bg-white text-[#0F172A] shadow-sm'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Applications ({pendingCount} pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('creators')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'creators'
                ? 'bg-white text-[#0F172A] shadow-sm'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Active Creators ({creators.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-3 p-4 rounded-2xl border text-sm ${
            feedback.type === 'success'
              ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="w-4 h-4 opacity-70 hover:opacity-100" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Loader2 className="w-6 h-6 text-[#0D9488] animate-spin mx-auto mb-2" />
          <p className="text-sm text-slate-500">Loading creator data...</p>
        </div>
      ) : tab === 'applications' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {applications.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              No creator applications submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {applications.map((app) => {
                const isBusy = processingId === app.id;
                return (
                  <div key={app.id} className="p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#0F172A]">{app.fullName}</h3>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                              APP_STATUS_BADGE[app.status]
                            }`}
                          >
                            {app.status === 'pending' && <Clock className="w-3 h-3" />}
                            {app.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                            {app.status === 'rejected' && <XCircle className="w-3 h-3" />}
                            {app.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {app.userEmail} · Applied {format(app.createdAt, 'MMM dd, yyyy')}
                        </p>
                      </div>

                      {app.status === 'pending' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApproveApplication(app)}
                            className="inline-flex items-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#0F766E] transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            Approve (80%)
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmAction({ type: 'reject', app })}
                            className="inline-flex items-center gap-1.5 bg-red-50 text-red-600 border border-red-200 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-4 bg-slate-50 rounded-xl p-4 text-sm ${
                        app.sampleTopic?.trim() ? 'md:grid-cols-2' : ''
                      }`}
                    >
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                          Bio &amp; Qualifications
                        </p>
                        <p className="text-slate-700 leading-relaxed">{app.bio}</p>
                      </div>
                      {app.sampleTopic?.trim() && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                            Sample Topic
                          </p>
                          <p className="text-slate-700 leading-relaxed">{app.sampleTopic}</p>
                        </div>
                      )}
                    </div>

                    {app.expertiseSubjects?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {app.expertiseSubjects.map((subj) => (
                          <span
                            key={subj}
                            className="px-2.5 py-0.5 bg-blue-50 text-[#1E3A8A] border border-blue-100 rounded-md text-xs font-medium"
                          >
                            {subj}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Card List (<768px) */}
          <div className="block md:hidden w-full min-w-0 space-y-3">
            {creators.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 px-5 py-12 text-center text-slate-500 text-sm">
                No active creators yet.
              </div>
            ) : (
              creators.map((creator) => {
                const isBusy = processingId === creator.uid;
                const draftVal =
                  rateDrafts[creator.uid] ?? String(creator.commissionRate ?? 80);
                return (
                  <div
                    key={creator.uid}
                    className="w-full min-w-0 bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-sm text-[#0F172A] break-words">
                        <span>{creator.displayName || 'Creator'}</span>
                        <BadgeCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
                      </div>
                      <p className="text-xs text-slate-500 break-all mt-0.5">{creator.email}</p>
                    </div>

                    {creator.creatorBio && (
                      <p className="text-xs text-slate-600 leading-relaxed break-words">
                        {creator.creatorBio}
                      </p>
                    )}

                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                        Commission Rate (%)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={draftVal}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [creator.uid]: e.target.value,
                            }))
                          }
                          className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm font-semibold tabular-nums focus:ring-2 focus:ring-[#0D9488] outline-none"
                        />
                        <span className="text-xs text-slate-500">%</span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveCommissionRate(creator)}
                          className="inline-flex items-center gap-1 bg-[#1E3A8A] text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-[#0F172A] transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" /> Save
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        Platform keeps {Math.max(0, 100 - (Number(draftVal) || 0))}%
                      </p>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmAction({ type: 'revoke', creator })}
                        className="w-full inline-flex items-center justify-center gap-1.5 bg-red-50 text-red-600 border border-red-200 px-3 py-2 rounded-lg text-xs font-semibold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" /> Revoke Creator Access
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block w-full min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-5 py-3.5">Creator</th>
                  <th className="px-5 py-3.5">Bio</th>
                  <th className="px-5 py-3.5">Commission Rate (%)</th>
                  <th className="px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {creators.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-12 text-center text-slate-500 text-sm">
                      No active creators yet.
                    </td>
                  </tr>
                ) : (
                  creators.map((creator) => {
                    const isBusy = processingId === creator.uid;
                    const draftVal =
                      rateDrafts[creator.uid] ?? String(creator.commissionRate ?? 80);
                    return (
                      <tr key={creator.uid} className="hover:bg-slate-50 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                            {creator.displayName || 'Creator'}
                            <BadgeCheck className="w-4 h-4 text-[#0D9488]" />
                          </div>
                          <p className="text-xs text-slate-500">{creator.email}</p>
                        </td>
                        <td className="px-5 py-4 max-w-[280px]">
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {creator.creatorBio || '—'}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={draftVal}
                              onChange={(e) =>
                                setRateDrafts((prev) => ({
                                  ...prev,
                                  [creator.uid]: e.target.value,
                                }))
                              }
                              className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm font-semibold tabular-nums focus:ring-2 focus:ring-[#0D9488] outline-none"
                            />
                            <span className="text-xs text-slate-500">%</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveCommissionRate(creator)}
                              className="inline-flex items-center gap-1 bg-[#1E3A8A] text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-[#0F172A] transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" /> Save
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                            Platform keeps {Math.max(0, 100 - (Number(draftVal) || 0))}%
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmAction({ type: 'revoke', creator })}
                            className="inline-flex items-center gap-1.5 bg-red-50 text-red-600 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" /> Revoke
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'reject'
            ? 'Reject Creator Application'
            : 'Revoke Creator Access'
        }
        message={
          confirmAction?.type === 'reject' ? (
            <>
              Are you sure you want to reject the creator application from{' '}
              <span className="font-semibold text-[#0F172A]">{confirmAction.app.fullName}</span>?
            </>
          ) : (
            <>
              Revoke Creator Studio access for{' '}
              <span className="font-semibold text-[#0F172A]">
                {confirmAction?.creator.displayName || confirmAction?.creator.email}
              </span>
              ? Their account will return to a standard student role.
            </>
          )
        }
        confirmLabel={confirmAction?.type === 'reject' ? 'Reject' : 'Revoke Access'}
        variant="danger"
        loading={Boolean(processingId)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};

export default ManageCreators;
