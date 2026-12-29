import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { Blog } from '../types';
import { Calendar, BookOpen, ArrowRight, Tag, Lock } from 'lucide-react';
import { format } from 'date-fns';
import { getBlogPreview } from '../lib/utils';

const CategoryPage = () => {
  const { category } = useParams();
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBlogs = async () => {
      if (!category) return;
      try {
        // Fetch without orderBy to avoid index requirement for now
        const q = query(
          collection(db, 'blogs'),
          where('categories', 'array-contains', category.toUpperCase())
        );
        const snap = await getDocs(q);
        const blogsData = snap.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as Blog))
          .filter(b => !b.status || b.status === 'published');
        // Sort in memory
        blogsData.sort((a, b) => b.createdAt - a.createdAt);
        setBlogs(blogsData);
      } catch (error) {
        console.error("Error fetching blogs:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchBlogs();
  }, [category]);

  return (
    <div className="space-y-12">
      <div className="bg-[#0F172A] rounded-3xl p-10 sm:p-12 text-white relative overflow-hidden">
        <div className="relative z-10">
          <span className="bg-[#0D9488]/20 text-[#5EEAD4] text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-wider mb-5 inline-block">
            Category
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold mb-3">{category?.toUpperCase()} Resources</h1>
          <p className="text-slate-300 text-base sm:text-lg max-w-xl">
            Curated study notes and preparation materials for {category?.toUpperCase()} aspirants.
          </p>
        </div>
        <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/4 w-64 h-64 bg-[#0D9488]/20 rounded-full blur-3xl"></div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white rounded-3xl p-8 h-80 animate-pulse border border-gray-100"></div>
          ))}
        </div>
      ) : blogs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {blogs.map((blog) => {
            const isPremium = Boolean(blog.isPremium);
            return (
              <Link 
                key={blog.id} 
                to={`/blog/${blog.id}`}
                className="group bg-white rounded-3xl border border-gray-100 overflow-hidden hover:shadow-xl hover:-translate-y-2 transition-all duration-500 flex flex-col"
              >
                <div className="p-8 flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                    {isPremium ? (
                      <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide">
                        <Lock className="w-3 h-3" />
                        PREMIUM (৳{blog.price || 0})
                      </span>
                    ) : (
                      <span className="inline-flex items-center bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide">
                        FREE
                      </span>
                    )}
                    <div className="flex items-center gap-1.5 text-emerald-600 text-[10px] font-black uppercase tracking-widest">
                      <Tag className="w-3 h-3" />
                      {blog.subject}
                    </div>
                  </div>
                  
                  <h3 className="text-2xl font-bold text-gray-900 group-hover:text-emerald-600 transition-colors break-words mb-4 leading-relaxed">
                    {blog.title}
                  </h3>
                  
                  <p className="text-gray-500 text-sm line-clamp-3 mb-8 leading-relaxed flex-1">
                    {getBlogPreview(blog.content, blog.contentType, 150)}
                  </p>
                  
                  <div className="flex items-center justify-between pt-6 border-t border-gray-50">
                    <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest">
                      <Calendar className="w-4 h-4" />
                      {format(blog.createdAt, 'MMM dd, yyyy')}
                    </div>
                    <div className={`${isPremium ? 'text-amber-600' : 'text-[#0D9488]'} font-bold text-sm flex items-center gap-1 group-hover:gap-2 transition-all`}>
                      Read more <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-200">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-500">No study notes found in this category yet.</p>
        </div>
      )}
    </div>
  );
};

export default CategoryPage;
