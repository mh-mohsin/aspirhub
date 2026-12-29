import React from 'react';
import { Link } from 'react-router-dom';
import { Home, AlertCircle } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="text-center max-w-md w-full bg-white p-10 rounded-3xl border border-gray-100 shadow-sm">
        <div className="bg-red-50 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <AlertCircle className="text-red-600 w-10 h-10" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Page Not Found (404)</h1>
        <p className="text-gray-500 mb-8">
          The page you are looking for does not exist or may have been moved. Please double-check the link and try again.
        </p>
        <Link
          to="/"
          className="flex items-center justify-center gap-2 bg-emerald-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
        >
          <Home className="w-5 h-5" /> Back to Home
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
