import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { Mail, Lock, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import Logo from '../components/Logo';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isResetMode, setIsResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccessEmail, setResetSuccessEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as any)?.from;
  const redirectTo =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    setError('');

    const attemptSignIn = async (retriesLeft: number): Promise<void> => {
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } catch (err: any) {
        if (err?.code === 'auth/network-request-failed' && retriesLeft > 0) {
          await new Promise((resolve) => setTimeout(resolve, 700));
          return attemptSignIn(retriesLeft - 1);
        }
        throw err;
      }
    };

    try {
      await attemptSignIn(1);
      navigate(redirectTo, { replace: true });
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/operation-not-allowed') {
        setError('Email/Password sign-in is not enabled in Firebase Console.');
      } else if (code === 'auth/network-request-failed') {
        setError('Unable to reach the authentication server. Please check your internet connection (or disable ad/tracker blockers) and try again.');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (code === 'auth/user-disabled') {
        setError('This account has been disabled. Please contact support.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid email or password. Please check your details or use "Forgot Password?" below.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a moment and try again.');
      } else {
        setError('Unable to sign in. Please try again.');
        console.error('Unexpected login error:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      navigate(redirectTo, { replace: true });
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/network-request-failed') {
        setError('Unable to reach the authentication server. Please check your connection and try again.');
      } else {
        setError('Unable to sign in with Google. Please try again.');
        console.error('Unexpected Google login error:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const openResetView = () => {
    setResetEmail(email.trim());
    setError('');
    setResetError('');
    setResetSuccessEmail('');
    setIsResetMode(true);
  };

  const backToLogin = () => {
    setResetError('');
    setResetSuccessEmail('');
    setIsResetMode(false);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim();
    if (!cleanEmail) {
      setResetError('Please enter your email address.');
      return;
    }
    setResetLoading(true);
    setResetError('');
    setResetSuccessEmail('');
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetSuccessEmail(cleanEmail);
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/user-not-found') {
        setResetError('No account found with this email address.');
      } else if (code === 'auth/invalid-email') {
        setResetError('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setResetError('Too many requests. Please wait a moment and try again.');
      } else if (code === 'auth/network-request-failed') {
        setResetError('Unable to reach the authentication server. Please check your connection and try again.');
      } else {
        setResetError('Unable to send reset link. Please try again.');
        console.error('Unexpected password reset error:', err);
      }
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-12">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-5">
            <Logo size="md" showTagline={true} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            {isResetMode ? 'Reset Password' : 'Welcome Back'}
          </h1>
          <p className="text-gray-500 mt-2">
            {isResetMode
              ? 'Enter your email to receive a password reset link'
              : 'Sign in to access your dashboard'}
          </p>
        </div>

        {isResetMode ? (
          <>
            {resetSuccessEmail && (
              <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 p-3 rounded-lg mb-6 flex items-start gap-2 text-sm">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  Password reset link sent to <strong>{resetSuccessEmail}</strong>! Please check your Inbox (and Spam folder) to set a new password.
                </span>
              </div>
            )}

            {resetError && (
              <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={resetLoading}
                className="w-full bg-emerald-600 text-white py-2 rounded-lg font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {resetLoading ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={backToLogin}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Login
              </button>
            </div>
          </>
        ) : (
          <>
            {error && (
              <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>
                  {error}
                  {error.includes('Email/Password') && (
                    <a 
                      href="https://console.firebase.google.com/project/_/authentication/providers" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="block mt-1 underline font-semibold"
                    >
                      Enable in Firebase Console →
                    </a>
                  )}
                </span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">Password</label>
                  <button
                    type="button"
                    onClick={openResetView}
                    className="text-xs font-medium text-emerald-600 hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-emerald-600 text-white py-2 rounded-lg font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-gray-500">
              Don&apos;t have an account?{' '}
              <Link to="/signup" state={location.state} className="text-emerald-600 font-medium hover:underline">
                Create an Account
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Login;
