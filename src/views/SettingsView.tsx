import React from 'react';
import { RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFirebaseConfigured } from '../lib/firebase';

export function SettingsView() {
  const {
    authMode,
    firebaseUser,
    geminiConfigured,
    firestoreOnline,
    setConfirmDialog,
    resetWorkspaceData,
    logout,
  } = useApp();

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workspace Settings</h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your session, check backend service readiness, and control stored data.
        </p>
      </div>

      {/* Account & Environment Status */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Account & Integration Status</h2>
        <div className="divide-y divide-slate-200 text-sm">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-slate-900">Session Mode</div>
              <div className="text-xs text-slate-500">
                {authMode === 'demo'
                  ? 'Explicit Demo Mode (stored locally in browser)'
                  : `Signed in via Firebase (${firebaseUser?.email ?? 'Verified User'})`}
              </div>
            </div>
            <span className="text-xs font-medium text-slate-700">
              {authMode === 'demo' ? 'Demo Mode' : 'Cloud Synced'}
            </span>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-slate-900">Cloud Firestore & Auth</div>
              <div className="text-xs text-slate-500">
                Configuration and online reachability status
              </div>
            </div>
            <span
              className={`text-xs font-medium ${
                isFirebaseConfigured && firestoreOnline ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isFirebaseConfigured && firestoreOnline ? 'Configured & Online' : 'Demo / Offline'}
            </span>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-slate-900">Server-Side Gemini AI</div>
              <div className="text-xs text-slate-500">
                Processed securely via backend API endpoints
              </div>
            </div>
            <span
              className={`text-xs font-medium ${
                geminiConfigured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {geminiConfigured === null
                ? 'Checking...'
                : geminiConfigured
                ? 'Configured'
                : 'API Key Missing'}
            </span>
          </div>
        </div>
      </section>

      {/* Data & Privacy Principles */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-slate-900">
          <ShieldCheck className="w-5 h-5 text-blue-700" />
          <h2 className="text-base font-semibold">Privacy & Evidence Safeguards</h2>
        </div>
        <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
          <li>
            · Personal profile data is isolated to your authenticated user record and never shared
            across student accounts.
          </li>
          <li>
            · SkillSpark AI does not execute untrusted submitted repository code on the main
            server; project evaluations are static and rubric-based.
          </li>
          <li>
            · Resume enhancements only incorporate facts you uploaded, edited, or practically
            assessed on the platform.
          </li>
        </ul>
      </section>

      {/* Workspace Actions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Reset or Sign Out</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {authMode === 'demo'
              ? 'Clear all local Demo Mode progress and start fresh.'
              : 'Reset your profile preferences or sign out of your account.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              setConfirmDialog({
                title:
                  authMode === 'demo'
                    ? 'Reset Demo Workspace?'
                    : 'Reset Profile Preferences?',
                description:
                  authMode === 'demo'
                    ? 'This will remove your locally stored resume, role matches, training progress, and projects.'
                    : 'This will restore your profile preferences to defaults.',
                confirmLabel: 'Reset Data',
                onConfirm: () => {
                  setConfirmDialog(null);
                  void resetWorkspaceData();
                },
              })
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{authMode === 'demo' ? 'Reset Demo Data' : 'Reset Preferences'}</span>
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Switch Account</span>
          </button>
        </div>
      </section>
    </div>
  );
}
