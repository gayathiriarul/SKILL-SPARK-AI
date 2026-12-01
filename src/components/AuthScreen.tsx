import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, KeyRound, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  isFirebaseConfigured,
  loginWithEmail,
  registerWithEmail,
  requestPasswordReset,
  signInWithGoogle,
} from '../lib/firebase';

export function AuthScreen() {
  const { enterDemoMode, notify } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setErrorText(null);
    setInfoText(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorText(msg);
      notify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setInfoText(null);
    if (!email.trim()) {
      setErrorText('Please enter your email address.');
      return;
    }
    if (mode !== 'reset' && password.length < 6) {
      setErrorText('Password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'register') {
        if (!name.trim()) {
          setErrorText('Please enter your full name.');
          setSubmitting(false);
          return;
        }
        await registerWithEmail(name, email.trim(), password);
        setInfoText(
          'Account created. Please check your inbox for a verification email before signing in, or use Google Sign-In.'
        );
      } else if (mode === 'login') {
        await loginWithEmail(email.trim(), password);
      } else {
        await requestPasswordReset(email.trim());
        setInfoText('Password reset email sent. Check your inbox to set a new password.');
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('auth/operation-not-allowed')) {
        setErrorText(
          'Email/Password login is not enabled in the Firebase Console for this project. Use Sign in with Google above or continue in Demo Mode.'
        );
      } else {
        setErrorText(raw);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <div className="lg:w-1/2 bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 max-w-xl">
          <div className="flex items-center gap-3 text-slate-200 mb-10">
            <Compass className="w-7 h-7 text-blue-400 shrink-0" />
            <div>
              <div className="text-xl font-bold tracking-tight text-white leading-none">
                SkillSpark AI
              </div>
              <div className="text-xs text-blue-300 font-medium mt-1">
                AI-Powered Skill-to-Career Platform
              </div>
            </div>
          </div>

          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight mb-4">
            Build an evidence-backed engineering career profile
          </h1>
          <p className="text-base text-slate-300 leading-relaxed mb-8">
            Move step by step from your current resume to targeted industry skills, guided
            real-world software projects, practical skill assessments, and role-specific interview
            readiness.
          </p>

          <div className="space-y-3 text-sm text-slate-300 mb-8">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <span>Honest skill evidence classification separating claims from proof</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <span>Domain-authentic projects with architecture guidance and rubric review</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <span>Factual resume enhancement and project-grounded interview practice</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-6 rounded-xl overflow-hidden border border-slate-700/80 bg-slate-800 aspect-[4/3] max-h-72">
          {!imgFailed ? (
            <img
              src="/src/assets/images/auth_hero_studio_1795629183122.jpg"
              alt="Students collaborating in an engineering studio"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-300 p-6 text-center">
              <Compass className="w-10 h-10 text-blue-400 mb-2" />
              <p className="text-sm font-medium">SkillSpark AI Career Workspace</p>
            </div>
          )}
        </div>
      </div>

      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="mb-6">
            <div className="mb-3 pb-3 border-b border-slate-100">
              <div className="text-base font-bold tracking-tight text-slate-900">SkillSpark AI</div>
              <div className="text-xs font-medium text-blue-700">
                AI-Powered Skill-to-Career Platform
              </div>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-1">
              {mode === 'login'
                ? 'Sign in to your workspace'
                : mode === 'register'
                ? 'Create student account'
                : 'Reset your password'}
            </h2>
            <p className="text-xs text-slate-500">
              Continue your evidence-backed journey from resume to career readiness
            </p>
          </div>

          {errorText && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
            >
              {errorText}
            </div>
          )}

          {infoText && (
            <div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900">
              {infoText}
            </div>
          )}

          {isFirebaseConfigured && (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors mb-4"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Continue with Google</span>
            </button>
          )}

          <button
            type="button"
            onClick={enterDemoMode}
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-50 text-blue-800 border border-blue-200 text-sm font-medium rounded-lg hover:bg-blue-100 disabled:opacity-60 transition-colors mb-6"
          >
            <span>Explore in Demo Mode (Local Persistence)</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="relative flex py-2 items-center mb-5">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-xs text-slate-500">or use student email</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Student Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@university.edu"
                  className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-300 text-slate-900 text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              {mode === 'register' && <UserPlus className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In with Email'
                  : mode === 'register'
                  ? 'Create Account'
                  : 'Send Password Reset Email'}
              </span>
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs text-slate-600">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorText(null);
                  }}
                  className="hover:text-slate-900 underline underline-offset-2"
                >
                  Create an account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setErrorText(null);
                  }}
                  className="hover:text-slate-900 underline underline-offset-2"
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorText(null);
                }}
                className="hover:text-slate-900 underline underline-offset-2"
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
