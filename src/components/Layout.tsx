import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FileCheck2,
  FileText,
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  MessageSquareCode,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavSectionId } from '../types';

export const NAV_ITEMS: {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'resume-analysis', label: 'Resume Analysis', icon: FileText },
  { id: 'career-recommendations', label: 'Career Recommendations', icon: Compass },
  { id: 'career-path', label: 'My Career Path', icon: GitBranch },
  { id: 'skill-gaps', label: 'Skill Gap Analysis', icon: Layers },
  { id: 'assessment', label: 'Skill Assessment', icon: ClipboardCheck },
  { id: 'learning', label: 'Learning & Training', icon: BookOpen },
  { id: 'projects', label: 'Real-World Projects', icon: Briefcase },
  { id: 'workspace', label: 'Project Workspace', icon: FolderGit2 },
  { id: 'resume-builder', label: 'Resume Builder', icon: FileCheck2 },
  { id: 'interview-prep', label: 'Interview Preparation', icon: MessageSquareCode },
  { id: 'readiness', label: 'Career Readiness', icon: Award },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    activeSection,
    setActiveSection,
    authMode,
    workspace,
    busyAction,
    toasts,
    dismissToast,
    confirmDialog,
    setConfirmDialog,
    logout,
  } = useApp();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];
  const studentName = workspace?.profile.name || 'Student';
  const targetRole = workspace?.profile.selectedRoleTitle;

  const handleSelectNav = (id: NavSectionId) => {
    setActiveSection(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-blue-700 shrink-0" />
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              SkillSpark AI
            </span>
          </div>
          <p className="text-[11px] font-medium text-blue-700 mt-0.5 leading-snug">
            AI-Powered Skill-to-Career Platform
          </p>
          {targetRole && (
            <p className="text-xs text-slate-500 mt-1.5 truncate">
              Target: {targetRole}
            </p>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors text-left ${
                  isActive
                    ? 'bg-slate-900 text-white font-medium'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 bg-slate-50/70">
          <div className="text-xs font-medium text-slate-900 truncate">{studentName}</div>
          <div className="text-xs text-slate-500 mt-0.5">
            {authMode === 'demo' ? 'Demo Mode · Local Storage' : 'Cloud Account · Synced'}
          </div>
          <button
            type="button"
            onClick={() =>
              setConfirmDialog({
                title: 'Sign out of SkillSpark AI?',
                description:
                  authMode === 'demo'
                    ? 'You can return to Demo Mode later on this browser.'
                    : 'Your career progress remains safely stored in your account.',
                confirmLabel: 'Sign Out',
                onConfirm: () => {
                  setConfirmDialog(null);
                  void logout();
                },
              })
            }
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Compass className="w-5 h-5 text-blue-700 shrink-0" />
                  <span className="text-base font-bold text-slate-900">SkillSpark AI</span>
                </div>
                <p className="text-[11px] font-medium text-blue-700 mt-0.5">
                  AI-Powered Skill-to-Career Platform
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg transition-colors text-left ${
                      isActive
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  void logout();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                Workspace
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {busyAction && (
              <span className="text-xs text-blue-700 font-medium whitespace-nowrap">
                Working on current step...
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveSection('readiness')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Readiness Summary
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start gap-2.5 p-3.5 rounded-xl border bg-white text-sm ${
                toast.type === 'error'
                  ? 'border-red-300 text-red-900'
                  : toast.type === 'success'
                  ? 'border-emerald-300 text-emerald-950'
                  : 'border-blue-300 text-slate-900'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              )}
              <p className="flex-1 text-xs leading-relaxed">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-2">{confirmDialog.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {confirmDialog.description}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
