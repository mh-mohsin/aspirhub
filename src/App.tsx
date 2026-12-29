import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AlertTriangle, Ban, Mail, Megaphone, Phone, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PlatformSettingsProvider, usePlatformSettings } from './context/PlatformSettingsContext';
import Navbar from './components/Navbar';
import Logo from './components/Logo';
import Home from './pages/Home';
import Login from './pages/Login';
import Signup from './pages/Signup';
import AdminDashboard from './pages/AdminDashboard';
import UserDashboard from './pages/UserDashboard';
import TestList from './pages/TestList';
import TakeTest from './pages/TakeTest';
import TestResultPage from './pages/TestResultPage';
import BlogList from './pages/BlogList';
import BlogDetail from './pages/BlogDetail';
import CategoryPage from './pages/CategoryPage';
import PaymentPage from './pages/PaymentPage';
import Leaderboard from './pages/Leaderboard';
import BecomeCreator from './pages/BecomeCreator';
import CreatorsList from './pages/CreatorsList';
import CreatorDashboard from './pages/creator/CreatorDashboard';
import VerifyCertificate from './pages/VerifyCertificate';
import NotFound from './pages/NotFound';
import ErrorBoundary from './components/ErrorBoundary';

const SuspendedNotice = () => {
  const { settings } = usePlatformSettings();
  return (
    <div className="max-w-lg mx-auto mt-12 bg-white border border-red-200 rounded-2xl p-8 text-center shadow-xs space-y-4">
      <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
        <Ban className="w-7 h-7" />
      </div>
      <h2 className="text-xl font-bold text-[#0F172A]">Account Suspended</h2>
      <p className="text-sm text-slate-600 leading-relaxed">
        Your account has been temporarily suspended. Please contact an administrator for assistance.
      </p>
      {(settings.supportEmail || settings.supportPhone) && (
        <div className="text-xs text-slate-500 space-y-1 pt-2 border-t border-slate-100">
          {settings.supportEmail && <p>Email: {settings.supportEmail}</p>}
          {settings.supportPhone && <p>Phone: {settings.supportPhone}</p>}
        </div>
      )}
      <Link
        to="/"
        className="inline-flex items-center justify-center bg-[#0F172A] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#1E293B]"
      >
        Back to Home
      </Link>
    </div>
  );
};

const ProtectedRoute = ({
  children,
  adminOnly = false,
  creatorOrAdmin = false,
  blockSuspended = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
  creatorOrAdmin?: boolean;
  blockSuspended?: boolean;
}) => {
  const { user, isAdmin, isCreator, isSuspended, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-slate-600 text-sm">
        Loading...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (adminOnly && !isAdmin) return <Navigate to="/" replace />;
  if (blockSuspended && isSuspended) return <SuspendedNotice />;
  if (creatorOrAdmin && !isCreator && !isAdmin) return <Navigate to="/become-creator" replace />;

  return <>{children}</>;
};

const AnnouncementBanner = () => {
  const { settings } = usePlatformSettings();
  const [dismissedText, setDismissedText] = useState<string>(() => {
    try {
      return sessionStorage.getItem('dismissed_announcement') || '';
    } catch {
      return '';
    }
  });

  if (!settings.announcementActive || !settings.announcementText.trim()) return null;
  if (dismissedText === settings.announcementText.trim()) return null;

  const handleDismiss = () => {
    const text = settings.announcementText.trim();
    setDismissedText(text);
    try {
      sessionStorage.setItem('dismissed_announcement', text);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="bg-[#0F172A] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm min-w-0">
          <Megaphone className="w-4 h-4 text-[#2DD4BF] shrink-0" />
          <p className="truncate sm:whitespace-normal leading-snug">{settings.announcementText}</p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
          aria-label="Dismiss announcement"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const MaintenanceScreen = () => {
  const { settings } = usePlatformSettings();
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-5 shadow-xs">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#0F172A]">Under Maintenance</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            We are updating the platform to give you a better experience. Please check back shortly.
          </p>
        </div>
        {(settings.supportEmail || settings.supportPhone) && (
          <div className="bg-slate-50 rounded-xl p-4 text-xs text-slate-600 space-y-1.5 border border-slate-100">
            {settings.supportEmail && (
              <p className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#0D9488]" /> {settings.supportEmail}
              </p>
            )}
            {settings.supportPhone && (
              <p className="flex items-center justify-center gap-1.5 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#0D9488]" /> {settings.supportPhone}
              </p>
            )}
          </div>
        )}
        <Link
          to="/login"
          className="inline-flex items-center justify-center text-xs font-semibold text-[#1E3A8A] hover:underline"
        >
          Admin Login
        </Link>
      </div>
    </div>
  );
};

const AppShell = () => {
  const { settings } = usePlatformSettings();
  const { isAdmin, loading } = useAuth();
  const location = useLocation();

  const isAuthRoute = location.pathname === '/login' || location.pathname === '/signup';
  if (!loading && settings.maintenanceMode && !isAdmin && !isAuthRoute) {
    return <MaintenanceScreen />;
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden w-full bg-[#F8FAFC] font-sans text-[#0F172A]">
      <AnnouncementBanner />
      <Navbar />
      <main className="flex-1 w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/tests" element={<TestList />} />
            <Route path="/test/:id" element={<TakeTest />} />
            <Route path="/test-result/:id" element={<TestResultPage />} />
            <Route path="/blogs" element={<BlogList />} />
            <Route path="/blog/:id" element={<BlogDetail />} />
            <Route path="/category/:category" element={<CategoryPage />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/verify/:certNo" element={<VerifyCertificate />} />
            <Route path="/verify/:certNo/" element={<VerifyCertificate />} />
            <Route path="/creators" element={<CreatorsList />} />
            <Route
              path="/become-creator"
              element={
                <ProtectedRoute blockSuspended>
                  <BecomeCreator />
                </ProtectedRoute>
              }
            />
            <Route
              path="/creator/*"
              element={
                <ProtectedRoute creatorOrAdmin blockSuspended>
                  <CreatorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payment/blog/:blogId"
              element={
                <ProtectedRoute blockSuspended>
                  <PaymentPage itemType="blog" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payment/:testId"
              element={
                <ProtectedRoute blockSuspended>
                  <PaymentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <UserDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute adminOnly>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </main>
      <footer className="bg-[#0F172A] text-slate-300 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left space-y-2.5 flex flex-col items-center md:items-start">
            <Link to="/" aria-label="AspirHub Home" className="inline-block">
              <Logo variant="light" size="sm" showTagline={true} />
            </Link>
            <p className="text-xs text-slate-500">
              © 2026 AspirHub. All rights reserved.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-400">
            <Link to="/blogs" className="hover:text-white transition-colors">Study Notes</Link>
            <Link to="/tests" className="hover:text-white transition-colors">MCQ Tests</Link>
            <Link to="/leaderboard" className="hover:text-white transition-colors">Leaderboard</Link>
            <Link to="/creators" className="hover:text-white transition-colors">Creators</Link>
            <Link to="/become-creator" className="hover:text-[#5EEAD4] transition-colors">Become a Creator</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

function App() {
  return (
    <HelmetProvider>
      <AuthProvider>
        <PlatformSettingsProvider>
          <Router>
            <AppShell />
          </Router>
        </PlatformSettingsProvider>
      </AuthProvider>
    </HelmetProvider>
  );
}

export default App;
