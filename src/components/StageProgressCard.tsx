import React from 'react';
import { AlertCircle, CheckCircle2, Circle, Loader2, RefreshCw } from 'lucide-react';

interface StageProgressCardProps {
  title: string;
  stages: string[];
  currentStageIndex: number;
  subtitle?: string;
}

export function StageProgressCard({
  title,
  stages,
  currentStageIndex,
  subtitle,
}: StageProgressCardProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" />
          <div>
            <div className="text-sm font-semibold text-slate-900">{title}</div>
            {subtitle && <div className="text-xs text-slate-600 mt-0.5">{subtitle}</div>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
        {stages.map((label, idx) => {
          const isCompleted = idx < currentStageIndex;
          const isCurrent = idx === currentStageIndex;
          return (
            <div
              key={`${label}_${idx}`}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                isCompleted
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-medium'
                  : isCurrent
                  ? 'border-blue-300 bg-white text-blue-950 font-semibold'
                  : 'border-slate-200/80 bg-white/60 text-slate-500'
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : isCurrent ? (
                <Loader2 className="w-3.5 h-3.5 text-blue-700 animate-spin shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              )}
              <span className="truncate">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface ActionErrorBannerProps {
  message: string;
  quotaType?: string;
  retryable?: boolean;
  onRetry?: () => void;
  preservedNote?: string;
}

export function ActionErrorBanner({
  message,
  quotaType,
  retryable,
  onRetry,
  preservedNote,
}: ActionErrorBannerProps) {
  const isDailyLimit = quotaType === 'RPD_EXHAUSTED';
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
        <div className="space-y-1">
          <div className="font-medium text-xs sm:text-sm leading-snug">{message}</div>
          {preservedNote && <div className="text-xs text-red-700">{preservedNote}</div>}
          {isDailyLimit && (
            <div className="text-xs text-red-700">
              Completed stages remain saved. You can continue working on previously generated
              sections or retry after the daily quota resets.
            </div>
          )}
        </div>
      </div>

      {onRetry && !isDailyLimit && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-red-300 text-red-800 rounded-lg hover:bg-red-100 whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{retryable === false ? 'Try Again' : 'Retry'}</span>
        </button>
      )}
    </div>
  );
}
