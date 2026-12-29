import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../firebase';
import { Blog, PublicCreatorProfile, Test } from '../types';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  ClipboardCheck,
  PenLine,
  Search,
  Users,
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';

interface CreatorSummary {
  uid: string;
  displayName: string;
  bio: string;
  expertiseSubjects: string[];
  notesCount: number;
  testsCount: number;
}

const isPublishedItem = (status?: string) => !status || status === 'published';

const CreatorsList = () => {
  const [publicCreators, setPublicCreators] = useState<PublicCreatorProfile[]>([]);
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchDirectory = async () => {
      try {
        const [creatorsSnap, blogsSnap, testsSnap] = await Promise.all([
          getDocs(query(collection(db, 'publicCreators'), limit(200))),
          getDocs(query(collection(db, 'blogs'), limit(500))),
          getDocs(query(collection(db, 'tests'), limit(500))),
        ]);

        setPublicCreators(
          creatorsSnap.docs.map((d) => ({ ...(d.data() as PublicCreatorProfile), uid: d.id }))
        );
        setBlogs(
          blogsSnap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Blog))
            .filter((b) => isPublishedItem(b.status))
        );
        setTests(
          testsSnap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Test))
            .filter((t) => isPublishedItem(t.status))
        );
      } catch (err) {
        console.error('Error loading creators directory:', err);
      } finally {
        setLoading(false);
      }
    };

    void fetchDirectory();
  }, []);

  const creators: CreatorSummary[] = useMemo(() => {
    const map = new Map<string, CreatorSummary>();

    publicCreators.forEach((c) => {
      map.set(c.uid, {
        uid: c.uid,
        displayName: c.displayName || 'Verified Creator',
        bio: c.bio || '',
        expertiseSubjects: Array.isArray(c.expertiseSubjects) ? c.expertiseSubjects : [],
        notesCount: 0,
        testsCount: 0,
      });
    });

    blogs.forEach((b) => {
      const uid = b.authorId || b.createdBy;
      if (!uid) return;
      const existing = map.get(uid) || {
        uid,
        displayName: b.authorName || 'Educator',
        bio: '',
        expertiseSubjects: b.subject ? [b.subject] : [],
        notesCount: 0,
        testsCount: 0,
      };
      existing.notesCount += 1;
      if (b.authorName && existing.displayName === 'Educator') {
        existing.displayName = b.authorName;
      }
      map.set(uid, existing);
    });

    tests.forEach((t) => {
      const uid = t.authorId || t.createdBy;
      if (!uid) return;
      const existing = map.get(uid) || {
        uid,
        displayName: t.authorName || 'Educator',
        bio: '',
        expertiseSubjects: [],
        notesCount: 0,
        testsCount: 0,
      };
      existing.testsCount += 1;
      if (t.authorName && existing.displayName === 'Educator') {
        existing.displayName = t.authorName;
      }
      map.set(uid, existing);
    });

    const term = searchTerm.trim().toLowerCase();
    return Array.from(map.values())
      .filter((c) => {
        if (!term) return true;
        return (
          c.displayName.toLowerCase().includes(term) ||
          c.bio.toLowerCase().includes(term) ||
          c.expertiseSubjects.some((s) => s.toLowerCase().includes(term))
        );
      })
      .sort((a, b) => b.notesCount + b.testsCount - (a.notesCount + a.testsCount));
  }, [publicCreators, blogs, tests, searchTerm]);

  return (
    <div className="space-y-8 pb-12">
      <Helmet>
        <title>Verified Creators | AspirHub</title>
        <meta
          name="description"
          content="Meet verified educators and creators publishing BJS, BCS, and Law study notes and MCQ tests."
        />
      </Helmet>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-[#0D9488] mb-1 inline-flex items-center gap-1.5">
            <BadgeCheck className="w-4 h-4" /> Creators
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight">
            Verified Creators
          </h1>
          <p className="text-slate-500 mt-2 text-base leading-relaxed">
            Browse study notes and MCQ mock tests published by our verified educators and contributors.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search creators or subjects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0D9488] outline-none"
            />
          </div>
          <Link
            to="/become-creator"
            className="inline-flex items-center justify-center gap-2 bg-[#0F172A] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#1E3A8A] transition-colors whitespace-nowrap"
          >
            <PenLine className="w-4 h-4" /> Become a Creator
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-2xl h-56 animate-pulse" />
          ))}
        </div>
      ) : creators.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl py-16 px-6 text-center space-y-3">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-slate-600 font-medium">No creators found.</p>
          <p className="text-sm text-slate-500">
            Be among the first educators to publish notes and mock tests on AspirHub.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {creators.map((creator) => {
            const initial = (creator.displayName || 'C').charAt(0).toUpperCase();
            return (
              <div
                key={creator.uid}
                className="bg-white border border-slate-200 hover:border-[#0D9488] transition-colors rounded-2xl p-6 flex flex-col gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-[#0F172A] text-[#5EEAD4] font-bold text-lg flex items-center justify-center shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-lg font-bold text-[#0F172A] truncate">
                        {creator.displayName}
                      </h2>
                      <BadgeCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {creator.notesCount} Notes · {creator.testsCount} MCQ Tests
                    </p>
                  </div>
                </div>

                {creator.bio ? (
                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 flex-1">
                    {creator.bio}
                  </p>
                ) : (
                  <p className="text-sm text-slate-400 italic flex-1">
                    Verified contributor at AspirHub.
                  </p>
                )}

                {creator.expertiseSubjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {creator.expertiseSubjects.slice(0, 4).map((subj) => (
                      <span
                        key={subj}
                        className="px-2.5 py-0.5 bg-slate-50 border border-slate-200 text-[#1E3A8A] rounded-md text-xs font-medium"
                      >
                        {subj}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-4 border-t border-slate-100">
                  <Link
                    to={`/blogs?author=${encodeURIComponent(creator.uid)}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#F0FDFA] text-[#0D9488] hover:bg-[#CCFBF1] text-xs font-semibold transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> Notes ({creator.notesCount})
                  </Link>
                  <Link
                    to={`/tests?author=${encodeURIComponent(creator.uid)}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 text-[#1E3A8A] hover:bg-blue-100 text-xs font-semibold transition-colors"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" /> Tests ({creator.testsCount})
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CreatorsList;
