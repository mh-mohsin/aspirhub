import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogIn, LogOut, Menu, X, Shield, PenLine, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import PWAInstallButton from './PWAInstallButton';
import Logo from './Logo';

const Navbar = () => {
  const { user, isAdmin, isCreator } = useAuth();
  const canAccessStudio = isCreator || isAdmin;
  const [isOpen, setIsOpen] = React.useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/');
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Study Notes', path: '/blogs' },
    { name: 'MCQ Tests', path: '/tests' },
    { name: 'Leaderboard', path: '/leaderboard' },
  ];

  const isLinkActive = (path: string) => {
    const currentFull = `${location.pathname}${location.search}`;
    if (path.includes('?')) {
      return currentFull === path;
    }
    return location.pathname === path && !location.search;
  };

  return (
    <nav className="w-full overflow-x-clip bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-50">
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 lg:gap-3 xl:gap-4 h-16 min-w-0">
          {/* Brand Zone */}
          <Link to="/" className="flex items-center shrink-0 min-w-0 max-w-[calc(100%-3rem)] whitespace-nowrap" aria-label="AspirHub Home">
            <Logo size="sm" showTagline={true} />
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-2.5 xl:gap-5">
            {navLinks.map((link) => {
              const active = isLinkActive(link.path);
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  className={`text-[13px] xl:text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? 'text-[#0D9488] border-[#0D9488]'
                      : 'text-slate-600 border-transparent hover:text-[#0F172A] hover:border-slate-300'
                  }`}
                >
                  {link.name}
                </Link>
              );
            })}

            {canAccessStudio ? (
              <Link
                to="/creator/dashboard"
                className={`inline-flex items-center gap-1.5 text-[13px] xl:text-sm font-semibold whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full border transition-colors ${
                  location.pathname.startsWith('/creator')
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'bg-emerald-50 text-[#0F766E] border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <PenLine className="w-3.5 h-3.5" />
                Creator Studio
              </Link>
            ) : (
              <Link
                to="/become-creator"
                className={`inline-flex items-center gap-1.5 text-[13px] xl:text-sm font-semibold whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full border transition-colors ${
                  location.pathname === '/become-creator'
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'bg-[#F0FDFA] text-[#0D9488] border-[#99F6E4] hover:bg-[#CCFBF1]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Become a Creator
              </Link>
            )}
          </div>

          {/* Right Auth Action Zone */}
          <div className="hidden lg:flex items-center gap-2 xl:gap-3 shrink-0">
            <PWAInstallButton />
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors px-2.5 py-1.5 rounded-lg ${
                    location.pathname === '/dashboard'
                      ? 'text-[#0D9488] bg-[#F0FDFA]'
                      : 'text-slate-700 hover:text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors px-2.5 py-1.5 rounded-lg ${
                      location.pathname.startsWith('/admin')
                        ? 'text-white bg-[#1E3A8A]'
                        : 'text-[#1E3A8A] bg-blue-50 hover:bg-blue-100'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-red-600 whitespace-nowrap shrink-0 px-2 py-1.5 transition-colors cursor-pointer"
                  aria-label="Logout"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 bg-[#0D9488] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                Login
              </Link>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="lg:hidden flex items-center">
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label={isOpen ? 'Close menu' : 'Open menu'}
            >
              {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200">
          <div className="px-4 pt-2 pb-4 space-y-1">
            {navLinks.map((link) => {
              const active = isLinkActive(link.path);
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  onClick={() => setIsOpen(false)}
                  className={`block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'text-[#0D9488] bg-[#F0FDFA]'
                      : 'text-slate-700 hover:text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  {link.name}
                </Link>
              );
            })}

            <div className="pt-2 mt-2 border-t border-slate-100 space-y-1.5">
              {canAccessStudio ? (
                <Link
                  to="/creator/dashboard"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-full text-sm font-semibold text-[#0F766E] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                >
                  <PenLine className="w-4 h-4" />
                  Creator Studio
                </Link>
              ) : (
                <Link
                  to="/become-creator"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-full text-sm font-semibold text-[#0D9488] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  Become a Creator
                </Link>
              )}
              <div className="pb-1">
                <PWAInstallButton mobile onAction={() => setIsOpen(false)} />
              </div>
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Dashboard
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setIsOpen(false)}
                      className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100"
                    >
                      <Shield className="w-4 h-4" />
                      Admin Panel
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleLogout();
                      setIsOpen(false);
                    }}
                    className="flex items-center gap-2 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-center gap-2 mt-1 bg-[#0D9488] text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-[#0F766E]"
                >
                  <LogIn className="w-4 h-4" />
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
