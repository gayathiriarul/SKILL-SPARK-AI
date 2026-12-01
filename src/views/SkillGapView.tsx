import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Info,
  Layers,
  Pin,
  PinOff,
  RefreshCw,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import {
  MAX_PRIORITY_ASSESSMENT_SKILLS,
  SKILL_STATUS_META,
  SKILL_VERIFICATION_ORDER,
} from '../lib/skillStatus';
import type { SkillGapItem, SkillVerificationStatus } from '../types';

export function SkillGapView() {
  const {
    workspace,
    generateSkillGaps,
    toggleSkillPriority,
    startSkillAssessment,
    busyAction,
    stageProgress,
    actionErrors,
    setActiveSection,
  } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | SkillVerificationStatus>('all');
  const [showOtherSkills, setShowOtherSkills] = useState(false);

  if (!workspace) return null;

  const gaps = workspace.skillGaps;
  const filtered =
    statusFilter === 'all' ? gaps : gaps.filter((g) => g.status === statusFilter);

  const priorityGaps = filtered.filter((g) => g.isPriority);
  const secondaryGaps = filtered.filter((g) => !g.isPriority);

  const counts: Record<SkillVerificationStatus, number> = {
    resume_mentioned: gaps.filter((g) => g.status === 'resume_mentioned').length,
    project_evidence: gaps.filter((g) => g.status === 'project_evidence').length,
    assessment_required: gaps.filter((g) => g.status === 'assessment_required').length,
    assessment_in_progress: gaps.filter((g) => g.status === 'assessment_in_progress').length,
    assessment_completed: gaps.filter((g) => g.status === 'assessment_completed').length,
    practically_assessed: gaps.filter((g) => g.status === 'practically_assessed').length,
    needs_improvement: gaps.filter((g) => g.status === 'needs_improvement').length,
  };

  const activeStage =
    stageProgress?.action === 'skill-gaps' || stageProgress?.action === 'generate-training'
      ? stageProgress
      : null;
  const activeError = actionErrors['skill-gaps'] ?? actionErrors['generate-training'];

  const topPriorityGap =
    gaps.find((g) => g.isPriority && g.status !== 'practically_assessed') ??
    gaps.find((g) => g.status !== 'practically_assessed') ??
    gaps[0] ??
    null;

  const renderSkillCard = (gap: SkillGapItem) => {
    const meta = SKILL_STATUS_META[gap.status];
    const buttonLabel =
      gap.status === 'practically_assessed'
        ? 'Review / Reassess'
        : gap.status === 'assessment_completed'
        ? 'Complete Evaluation'
        : gap.status === 'assessment_in_progress'
        ? 'Continue Assessment'
        : gap.status === 'needs_improvement'
        ? 'Reassess Skill'
        : 'Start Practical Assessment';

    return (
      <article
        key={gap.skillId}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span>
                Priority {gap.importance}/100 · {gap.category}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${meta.badgeStyle}`}
              >
                {meta.label}
              </span>
              {gap.assessedLevel !== 'Not Assessed' && (
                <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                  Level: {gap.assessedLevel}
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-slate-900">{gap.name}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
            <button
              type="button"
              onClick={() => void toggleSkillPriority(gap.skillId)}
              title={
                gap.isPriority
                  ? 'Move to Other Extracted Skills'
                  : 'Pin to Priority Assessment Queue'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              {gap.isPriority ? (
                <>
                  <PinOff className="w-3.5 h-3.5" />
                  <span>Unpin Priority</span>
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5" />
                  <span>Prioritize</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={busyAction === 'generate-assessment'}
              onClick={() =>
                void startSkillAssessment(
                  gap.name,
                  workspace.profile.experienceLevel,
                  gap.learningNeeds
                )
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{buttonLabel}</span>
            </button>
          </div>
        </div>

        {/* Separated Evidence Display: Resume Evidence vs Project Evidence vs Assessment Result */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-semibold text-slate-700 uppercase tracking-wide text-[10px]">
              Resume Evidence
            </div>
            <p className="text-slate-700">
              {gap.resumeMentioned
                ? gap.resumeEvidenceNote || `Mentioned in resume/profile (${gap.name}).`
                : 'Not listed on uploaded resume.'}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 space-y-1">
            <div className="font-semibold text-blue-800 uppercase tracking-wide text-[10px]">
              Project Evidence
            </div>
            <p className="text-slate-700">
              {gap.projectEvidence
                ? gap.projectEvidenceNote || `Supporting project usage recorded.`
                : 'No project usage evidence recorded yet.'}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
            <div className="font-semibold text-slate-700 uppercase tracking-wide text-[10px]">
              Assessment Result
            </div>
            <p className="text-slate-800">
              {gap.assessmentResultSummary ||
                (gap.assessmentAttempts > 0
                  ? `${gap.assessedLevel} (${gap.assessmentScore}/100)`
                  : 'Not assessed yet — practical assessment required.')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100">
          <div className="space-y-2">
            <div>
              <span className="font-semibold text-slate-900">Why It Matters: </span>
              <span className="text-slate-600">{gap.whyItMatters}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-900">What You Need to Learn: </span>
              <span className="text-slate-600">{gap.learningNeeds}</span>
            </div>
          </div>
          <div className="space-y-2">
            <div>
              <span className="font-semibold text-slate-900">Recommended Module: </span>
              <span className="text-slate-700">{gap.recommendedModuleTitle}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-900">Recommended Exercise: </span>
              <span className="text-slate-600">{gap.recommendedExercise}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-900">Project Opportunity: </span>
              <span className="text-slate-600">{gap.relatedProjectOpportunity}</span>
            </div>
          </div>
        </div>

        {gap.assessmentAttempts > 0 && (
          <div className="text-xs text-slate-500 pt-1 tabular-nums">
            Assessments Attempted: {gap.assessmentAttempts} · Last Score: {gap.assessmentScore}
            /100 · Assessed Level: {gap.assessedLevel}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Skill Gap &amp; Practical Verification Engine
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Comparing resume mentions, project context, and practical assessments against{' '}
            <span className="font-medium text-slate-900">
              {workspace.profile.selectedRoleTitle || 'your target role'}
            </span>
            . Only passed practical assessments mark a skill Practically Assessed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
          {topPriorityGap && (
            <button
              type="button"
              disabled={busyAction === 'generate-assessment'}
              onClick={() =>
                void startSkillAssessment(
                  topPriorityGap.name,
                  workspace.profile.experienceLevel,
                  topPriorityGap.learningNeeds
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>Assess: {topPriorityGap.name}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void generateSkillGaps(true)}
            disabled={busyAction === 'skill-gaps' || !workspace.targetRequirement}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-4 h-4 ${busyAction === 'skill-gaps' ? 'animate-spin' : ''}`}
            />
            <span>
              {busyAction === 'skill-gaps' ? 'Analyzing Gaps...' : 'Re-Evaluate Skill Gaps'}
            </span>
          </button>
        </div>
      </div>

      {activeStage && (
        <StageProgressCard
          title={activeStage.title}
          stages={activeStage.stages}
          currentStageIndex={activeStage.currentStageIndex}
        />
      )}

      {activeError && !activeStage && (
        <ActionErrorBanner
          message={activeError.message}
          quotaType={activeError.quotaType}
          retryable={activeError.retryable}
          onRetry={() => void generateSkillGaps(true)}
        />
      )}

      {gaps.length > 0 && (
        <>
          <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
            <Info className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
            <span>
              Resume mentions and completed projects are recorded separately as supporting evidence
              and never prove practical knowledge. Focus first on up to{' '}
              {MAX_PRIORITY_ASSESSMENT_SKILLS} core priority skills below, then assess secondary
              skills whenever ready.
            </span>
          </div>

          {/* 7-Status Verification Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {SKILL_VERIFICATION_ORDER.map((statusKey) => {
              const meta = SKILL_STATUS_META[statusKey];
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === statusKey ? 'all' : statusKey))
                  }
                  className={`text-left bg-white border rounded-xl p-3.5 transition-colors ${
                    statusFilter === statusKey
                      ? 'border-blue-600 ring-2 ring-blue-600/15'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-500 truncate">
                    {meta.label}
                  </div>
                  <div className={`text-xl font-bold tabular-nums mt-1 ${meta.cardAccent}`}>
                    {counts[statusKey]}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({gaps.length})
              </button>
              {SKILL_VERIFICATION_ORDER.map((statusKey) => (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setStatusFilter(statusKey)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === statusKey
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {SKILL_STATUS_META[statusKey].shortLabel} ({counts[statusKey]})
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('projects')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              <span>Browse Projects for These Gaps</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Priority Skills for Assessment (Max 5) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Priority Skills for Practical Assessment ({priorityGaps.length}/
                  {MAX_PRIORITY_ASSESSMENT_SKILLS})
                </h2>
                <p className="text-xs text-slate-500">
                  Core role-relevant skills prioritized first so you can prove mastery without
                  assessment fatigue.
                </p>
              </div>
            </div>
            {priorityGaps.length > 0 ? (
              <div className="space-y-4">{priorityGaps.map(renderSkillCard)}</div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-600">
                No priority skills match this filter. Switch filter above or pin skills from Other
                Extracted Skills below.
              </div>
            )}
          </section>

          {/* Other Extracted & Secondary Skills */}
          {secondaryGaps.length > 0 && (
            <section className="space-y-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowOtherSkills((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-4 text-left hover:border-slate-300 transition-colors"
              >
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Other Extracted &amp; Secondary Skills ({secondaryGaps.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Additional tools and secondary skills from your resume or role profile — assess
                    or prioritize anytime.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 whitespace-nowrap">
                  <span>{showOtherSkills ? 'Hide' : 'Show'}</span>
                  {showOtherSkills ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {(showOtherSkills || statusFilter !== 'all') && (
                <div className="space-y-4">{secondaryGaps.map(renderSkillCard)}</div>
              )}
            </section>
          )}
        </>
      )}

      {gaps.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Layers className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">No Skill Gap Report Yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Upload your resume or select a target role in Career Recommendations or My Career Path
            to evaluate your skills and start practical assessments.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('career-path')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
          >
            Choose Target Role
          </button>
        </div>
      )}
    </div>
  );
}
