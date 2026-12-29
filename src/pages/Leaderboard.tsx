import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { Test, TestResult } from '../types';
import { Trophy, Medal, Filter, ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

interface LeaderboardEntry {
  key: string;
  studentId?: string;
  studentName: string;
  attempts: number;
  totalScore: number;
  totalQuestions: number;
  avgAccuracy: number;
}

const Leaderboard = () => {
  const { user } = useAuth();
  const [results, setResults] = useState<TestResult[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [selectedTestId, setSelectedTestId] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [resultsSnap, testsSnap] = await Promise.all([
          getDocs(query(collection(db, 'results'), limit(500))),
          getDocs(query(collection(db, 'tests'), limit(200))),
        ]);
        setResults(resultsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as TestResult)));
        setTests(testsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Test)));
      } catch (err) {
        console.error('Error loading leaderboard:', err);
      } finally {
        setLoading(false);
      }
    };
    void fetchData();
  }, []);

  const rankings: LeaderboardEntry[] = useMemo(() => {
    const filtered =
      selectedTestId === 'all'
        ? results
        : results.filter((r) => r.testId === selectedTestId);

    const map = new Map<string, LeaderboardEntry>();

    filtered.forEach((r) => {
      if (!r || r.total <= 0) return;
      const cleanName = (r.studentName || 'Anonymous').trim();
      const key = r.studentId ? `uid:${r.studentId}` : `name:${cleanName.toLowerCase()}`;
      const existing = map.get(key) || {
        key,
        studentId: r.studentId || undefined,
        studentName: cleanName,
        attempts: 0,
        totalScore: 0,
        totalQuestions: 0,
        avgAccuracy: 0,
      };
      existing.attempts += 1;
      existing.totalScore = parseFloat((existing.totalScore + Number(r.score || 0)).toFixed(2));
      existing.totalQuestions += Number(r.total || 0);
      if (cleanName.length > existing.studentName.length) {
        existing.studentName = cleanName;
      }
      map.set(key, existing);
    });

    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        avgAccuracy:
          entry.totalQuestions > 0
            ? Math.round((entry.totalScore / entry.totalQuestions) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => {
        if (b.avgAccuracy !== a.avgAccuracy) return b.avgAccuracy - a.avgAccuracy;
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        return b.attempts - a.attempts;
      });
  }, [results, selectedTestId]);

  const topThree = rankings.slice(0, 3);

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-sm font-semibold text-[#0D9488] mb-1">Performance Rankings</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight">
            Leaderboard
          </h1>
          <p className="text-slate-500 mt-2 text-sm sm:text-base leading-relaxed">
            Top learners ranked by average accuracy and total score across MCQ tests.
          </p>
        </div>

        <div className="w-full md:w-80 space-y-1.5">
          <label
            htmlFor="leaderboard-test-filter"
            className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5" /> Filter by MCQ Test
          </label>
          <select
            id="leaderboard-test-filter"
            value={selectedTestId}
            onChange={(e) => setSelectedTestId(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-[#0F172A] focus:ring-2 focus:ring-[#0D9488] focus:border-transparent outline-none"
          >
            <option value="all">All Tests (Overall Ranking)</option>
            {tests.map((test) => (
              <option key={test.id} value={test.id}>
                {test.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white h-36 rounded-2xl animate-pulse border border-slate-200" />
            ))}
          </div>
          <div className="bg-white h-64 rounded-2xl animate-pulse border border-slate-200 max-w-xl mx-auto w-full" />
        </div>
      ) : rankings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl text-center py-16 px-6">
          <Trophy className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">No results submitted for this selection yet.</p>
          <p className="text-sm text-slate-500 mt-1 mb-6">
            Complete a mock test to appear on the leaderboard.
          </p>
          <Link
            to="/tests"
            className="inline-flex items-center gap-2 bg-[#0D9488] text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
          >
            <ClipboardCheck className="w-4 h-4" /> Browse MCQ Tests
          </Link>
        </div>
      ) : (
        <>
          {/* Top 3 Highlight Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((entry, idx) => {
              const rank = idx + 1;
              const isCurrentUser = Boolean(user && entry.studentId === user.uid);
              return (
                <div
                  key={entry.key}
                  className={`rounded-2xl p-6 border ${
                    rank === 1
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-[#0F172A] border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span
                      className={`text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 ${
                        rank === 1 ? 'text-[#5EEAD4]' : rank === 2 ? 'text-[#1E3A8A]' : 'text-amber-700'
                      }`}
                    >
                      {rank === 1 ? (
                        <Trophy className="w-4 h-4" />
                      ) : (
                        <Medal className="w-4 h-4" />
                      )}
                      Rank #{rank}
                    </span>
                    {isCurrentUser && (
                      <span
                        className={`text-xs font-semibold ${
                          rank === 1 ? 'text-slate-300' : 'text-[#0D9488]'
                        }`}
                      >
                        You
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold break-words leading-snug">{entry.studentName}</h2>
                  <div className="flex items-baseline justify-between gap-4 mt-4 pt-4 border-t border-current/10">
                    <div>
                      <p
                        className={`text-xs ${
                          rank === 1 ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Accuracy
                      </p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">
                        {entry.avgAccuracy}%
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={`text-xs ${
                          rank === 1 ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Total Score
                      </p>
                      <p className="text-lg font-semibold tabular-nums mt-0.5">
                        {entry.totalScore} / {entry.totalQuestions}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Rankings: Centered Compact Flex Card List */}
          <div className="max-w-xl mx-auto w-full min-w-0 space-y-2.5">
            {rankings.map((entry, idx) => {
              const isCurrentUser = Boolean(user && entry.studentId === user.uid);
              return (
                <div
                  key={entry.key}
                  className={`w-full min-w-0 flex items-center justify-between gap-4 p-3 sm:p-4 border rounded-xl transition-colors ${
                    isCurrentUser
                      ? 'bg-[#F0FDFA] border-[#99F6E4]'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`inline-flex items-center justify-center shrink-0 min-w-[36px] h-8 px-2 rounded-lg text-xs font-bold tabular-nums border ${
                        idx === 0
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : idx === 1
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : idx === 2
                          ? 'bg-orange-100 text-orange-800 border-orange-300'
                          : 'bg-gray-100 text-gray-600 border-gray-200'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900 break-words leading-snug text-sm sm:text-base">
                        {entry.studentName}
                        {isCurrentUser && (
                          <span className="ml-1.5 text-xs font-semibold text-[#0D9488]">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5 break-words tabular-nums">
                        {entry.attempts} {entry.attempts === 1 ? 'test' : 'tests'} &bull; Score:{' '}
                        {entry.totalScore}/{entry.totalQuestions}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center bg-teal-50 text-teal-700 font-bold px-2.5 py-1 rounded-lg text-xs sm:text-sm tabular-nums">
                      {entry.avgAccuracy}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default Leaderboard;
