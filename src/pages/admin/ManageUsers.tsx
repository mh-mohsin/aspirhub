import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { Blog, Test, UserProfile } from '../../types';
import {
  Search,
  ShieldCheck,
  Ban,
  CheckCircle2,
  Eye,
  X,
  Users,
  BookOpen,
  ClipboardCheck,
  AlertCircle,
} from 'lucide-react';

const ROLE_LABELS: Record<UserProfile['role'], string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  creator: 'Creator',
  user: 'Student',
};

const ManageUsers = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [testsMap, setTestsMap] = useState<Record<string, string>>({});
  const [blogsMap, setBlogsMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [usersSnap, testsSnap, blogsSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(500))),
          getDocs(query(collection(db, 'tests'), limit(500))),
          getDocs(query(collection(db, 'blogs'), limit(500))),
        ]);

        setUsers(
          usersSnap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }))
        );

        const tMap: Record<string, string> = {};
        testsSnap.docs.forEach((d) => {
          const t = d.data() as Test;
          tMap[d.id] = t.title || d.id;
        });
        setTestsMap(tMap);

        const bMap: Record<string, string> = {};
        blogsSnap.docs.forEach((d) => {
          const b = d.data() as Blog;
          bMap[d.id] = b.title || d.id;
        });
        setBlogsMap(bMap);
      } catch (err) {
        console.error('Error loading users:', err);
        setFeedback({ type: 'error', message: 'Failed to load user list.' });
      } finally {
        setLoading(false);
      }
    };
    void fetchAll();
  }, []);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleRoleChange = async (target: UserProfile, nextRole: UserProfile['role']) => {
    if (target.uid === currentUser?.uid) return;
    if (target.role === nextRole) return;
    setBusyUid(target.uid);
    try {
      const updates: Partial<UserProfile> = { role: nextRole };
      if (nextRole === 'creator') {
        updates.commissionRate = target.commissionRate ?? 80;
      }
      await updateDoc(doc(db, 'users', target.uid), updates);

      if (nextRole === 'creator') {
        await setDoc(
          doc(db, 'publicCreators', target.uid),
          {
            uid: target.uid,
            displayName: target.displayName || target.email.split('@')[0] || 'Creator',
            bio: target.creatorBio || '',
            updatedAt: Date.now(),
          },
          { merge: true }
        );
      } else if (target.role === 'creator' && nextRole === 'user') {
        try {
          await deleteDoc(doc(db, 'publicCreators', target.uid));
        } catch {
          // Ignore if public profile did not exist
        }
      }

      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, ...updates } : u))
      );
      showNotice('success', `Updated role for ${target.displayName || target.email}.`);
    } catch (err) {
      console.error('Error updating role:', err);
      showNotice('error', 'Failed to update user role.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSuspend = async (target: UserProfile) => {
    if (target.uid === currentUser?.uid) return;
    const nextSuspended = !target.isSuspended;
    setBusyUid(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), { isSuspended: nextSuspended });
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, isSuspended: nextSuspended } : u))
      );
      if (selectedUser?.uid === target.uid) {
        setSelectedUser({ ...target, isSuspended: nextSuspended });
      }
      showNotice(
        'success',
        nextSuspended
          ? 'Account has been temporarily suspended.'
          : 'Account has been reactivated.'
      );
    } catch (err) {
      console.error('Error toggling suspension:', err);
      showNotice('error', 'Failed to update account status.');
    } finally {
      setBusyUid(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'suspended' ? Boolean(u.isSuspended) : !u.isSuspended);
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, searchTerm, roleFilter, statusFilter]);

  const counts = useMemo(
    () => ({
      total: users.length,
      creators: users.filter((u) => u.role === 'creator').length,
      admins: users.filter((u) => u.role === 'admin' || u.role === 'super_admin').length,
      suspended: users.filter((u) => u.isSuspended).length,
    }),
    [users]
  );

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0D9488] uppercase tracking-wider mb-1">
            Super Admin Control
          </p>
          <h2 className="text-2xl font-bold text-[#0F172A]">Manage Users</h2>
          <p className="text-sm text-slate-500 mt-1">
            Manage all registered student, creator, and admin accounts.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
            <p className="text-xs text-slate-500">Total Users</p>
            <p className="text-lg font-bold text-[#0F172A] tabular-nums">{counts.total}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
            <p className="text-xs text-slate-500">Creators</p>
            <p className="text-lg font-bold text-[#0D9488] tabular-nums">{counts.creators}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
            <p className="text-xs text-slate-500">Admins</p>
            <p className="text-lg font-bold text-[#1E3A8A] tabular-nums">{counts.admins}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
            <p className="text-xs text-slate-500">Suspended</p>
            <p className="text-lg font-bold text-red-600 tabular-nums">{counts.suspended}</p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            feedback.type === 'success'
              ? 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          {feedback.message}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0D9488] outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-[#0F172A] bg-white focus:ring-2 focus:ring-[#0D9488] outline-none"
        >
          <option value="all">All Roles</option>
          <option value="super_admin">Super Admin</option>
          <option value="admin">Admin</option>
          <option value="creator">Creator</option>
          <option value="user">Student</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-[#0F172A] bg-white focus:ring-2 focus:ring-[#0D9488] outline-none"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Mobile Card List (<768px) */}
      <div className="block md:hidden w-full min-w-0 space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 px-5 py-12 text-center text-slate-500 text-sm">
            Loading users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 px-5 py-12 text-center text-slate-500 text-sm">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No users found.
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isSelf = u.uid === currentUser?.uid;
            const unlockedCount = (u.paidTests?.length || 0) + (u.paidBlogs?.length || 0);
            const isBusy = busyUid === u.uid;

            return (
              <div
                key={u.uid}
                className="w-full min-w-0 bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm text-[#0F172A] break-words">
                        {u.displayName || 'Unnamed User'}
                      </span>
                      {isSelf && (
                        <span className="text-[11px] font-semibold text-[#0D9488] bg-[#F0FDFA] px-2 py-0.5 rounded-full">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 break-all mt-0.5">{u.email}</p>
                  </div>
                  {u.isSuspended ? (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                      <Ban className="w-3 h-3" /> Suspended
                    </span>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#CCFBF1] px-2.5 py-1 rounded-full">
                      <CheckCircle2 className="w-3 h-3" /> Active
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {u.role === 'super_admin' || isSelf ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#1E3A8A]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {ROLE_LABELS[u.role]}
                    </span>
                  ) : (
                    <select
                      disabled={isBusy}
                      value={u.role}
                      onChange={(e) =>
                        void handleRoleChange(u, e.target.value as UserProfile['role'])
                      }
                      className="text-xs font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-[#0F172A] focus:ring-2 focus:ring-[#0D9488] outline-none disabled:opacity-50"
                    >
                      <option value="user">Student (User)</option>
                      <option value="creator">Creator</option>
                      <option value="admin">Admin</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedUser(u)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors tabular-nums"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500" />
                    Unlocked: {unlockedCount}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedUser(u)}
                    className="flex-1 min-w-[100px] px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Details
                  </button>
                  {!isSelf && u.role !== 'super_admin' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleSuspend(u)}
                      className={`flex-1 min-w-[100px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                        u.isSuspended
                          ? 'bg-[#0D9488] text-white hover:bg-[#0F766E]'
                          : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                      }`}
                    >
                      {u.isSuspended ? 'Activate' : 'Suspend'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block w-full min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Name & Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5 text-center">Unlocked Items</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    Loading users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No users found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.uid === currentUser?.uid;
                  const unlockedCount = (u.paidTests?.length || 0) + (u.paidBlogs?.length || 0);
                  const isBusy = busyUid === u.uid;

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0F172A]">
                            {u.displayName || 'Unnamed User'}
                          </span>
                          {isSelf && (
                            <span className="text-[11px] font-semibold text-[#0D9488] bg-[#F0FDFA] px-2 py-0.5 rounded-full">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{u.email}</p>
                      </td>
                      <td className="px-5 py-4">
                        {u.role === 'super_admin' || isSelf ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#1E3A8A]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {ROLE_LABELS[u.role]}
                          </span>
                        ) : (
                          <select
                            disabled={isBusy}
                            value={u.role}
                            onChange={(e) =>
                              void handleRoleChange(u, e.target.value as UserProfile['role'])
                            }
                            className="text-xs font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-[#0F172A] focus:ring-2 focus:ring-[#0D9488] outline-none disabled:opacity-50"
                          >
                            <option value="user">Student (User)</option>
                            <option value="creator">Creator</option>
                            <option value="admin">Admin</option>
                          </select>
                        )}
                      </td>
                      <td className="px-5 py-4 text-center">
                        <button
                          onClick={() => setSelectedUser(u)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition-colors tabular-nums"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                          {unlockedCount}
                        </button>
                      </td>
                      <td className="px-5 py-4">
                        {u.isSuspended ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                            <Ban className="w-3 h-3" /> Suspended
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#CCFBF1] px-2.5 py-1 rounded-full">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => setSelectedUser(u)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
                          >
                            Details
                          </button>
                          {!isSelf && u.role !== 'super_admin' && (
                            <button
                              disabled={isBusy}
                              onClick={() => void handleToggleSuspend(u)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                                u.isSuspended
                                  ? 'bg-[#0D9488] text-white hover:bg-[#0F766E]'
                                  : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                              }`}
                            >
                              {u.isSuspended ? 'Activate' : 'Suspend'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unlocked Items Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[85vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A]">
                  {selectedUser.displayName || 'Unnamed User'}
                </h3>
                <p className="text-xs text-slate-500">{selectedUser.email}</p>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-6">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                  Role: {ROLE_LABELS[selectedUser.role]}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    selectedUser.isSuspended
                      ? 'bg-red-50 text-red-700'
                      : 'bg-[#F0FDFA] text-[#0F766E]'
                  }`}
                >
                  Status: {selectedUser.isSuspended ? 'Suspended' : 'Active'}
                </span>
                {selectedUser.isFullMember && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">
                    Full Member
                  </span>
                )}
              </div>

              <div>
                <h4 className="text-sm font-bold text-[#0F172A] flex items-center gap-2 mb-3">
                  <ClipboardCheck className="w-4 h-4 text-[#0D9488]" />
                  Unlocked MCQ Tests ({selectedUser.paidTests?.length || 0})
                </h4>
                {selectedUser.paidTests && selectedUser.paidTests.length > 0 ? (
                  <ul className="space-y-2">
                    {selectedUser.paidTests.map((id) => (
                      <li
                        key={id}
                        className="text-sm bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-[#0F172A]"
                      >
                        {testsMap[id] || id}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">No premium tests unlocked yet.</p>
                )}
              </div>

              <div>
                <h4 className="text-sm font-bold text-[#0F172A] flex items-center gap-2 mb-3">
                  <BookOpen className="w-4 h-4 text-[#1E3A8A]" />
                  Unlocked Study Notes ({selectedUser.paidBlogs?.length || 0})
                </h4>
                {selectedUser.paidBlogs && selectedUser.paidBlogs.length > 0 ? (
                  <ul className="space-y-2">
                    {selectedUser.paidBlogs.map((id) => (
                      <li
                        key={id}
                        className="text-sm bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-[#0F172A]"
                      >
                        {blogsMap[id] || id}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">No premium study notes unlocked yet.</p>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setSelectedUser(null)}
                className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageUsers;
