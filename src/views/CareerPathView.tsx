import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, GitBranch, RefreshCw } from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import type { RequirementTier } from '../types';

const COMMON_ROLES = [
  'Java Developer',
  'Python Developer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Software Engineer',
  'Data Analyst',
  'Machine Learning Engineer',
  'AI Application Developer',
  'QA Engineer',
  'DevOps Engineer',
  'Cloud Support Engineer',
  'Cybersecurity Analyst',
];

export function CareerPathView() {
  const {
    workspace,
    selectTargetRole,
    refreshRoleRequirements,
    startSkillAssessment,
    busyAction,
    stageProgress,
    actionErrors,
    setActiveSection,
  } = useApp();
  const [jdText, setJdText] = useState('');
  const [manualRole, setManualRole] = useState('Full Stack Developer');
  const [tierFilter, setTierFilter] = useState<'All' | RequirementTier>('All');

  useEffect(() => {
    if (workspace?.profile.customJobDescription !== undefined) {
      setJdText(workspace.profile.customJobDescription);
    }
  }, [workspace?.profile.customJobDescription]);

  if (!workspace) return null;

  const targetTitle = workspace.profile.selectedRoleTitle;
  const req = workspace.targetRequirement;

  const filteredSkills =
    req?.requirements.skills.filter((s) => tierFilter === 'All' || s.tier === tierFilter) ?? [];

  const activeStage =
    stageProgress?.action === 'select-role' ||
    stageProgress?.action === 'refresh-requirements' ||
    stageProgress?.action === 'generate-training'
      ? stageProgress
      : null;
  const activeError =
    actionErrors['select-role'] ??
    actionErrors['refresh-requirements'] ??
    actionErrors['generate-training'];
  const skillGaps = Array.isArray(workspace.skillGaps) ? workspace.skillGaps : [];
  const topPriorityGap =
    skillGaps.find((g) => g.isPriority && g.status !== 'practically_assessed') ??
    skillGaps.find((g) => g.status !== 'practically_assessed') ??
    skillGaps[0] ??
    null;
  const practicallyAssessedCount = skillGaps.filter((g) => g.status === 'practically_assessed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Target Role & Industry Requirements</h1>
          <p className="text-sm text-slate-600 mt-1">
            Review core, commonly useful, and optional advanced skills for your target role—or
            paste a real job description to customize the requirements.
          </p>
        </div>
        {req && (
          <button
            type="button"
            onClick={() => setActiveSection('skill-gaps')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 self-start"
          >
            <span>
              {workspace.skillGaps.length > 0
                ? `Continue: Skill Gaps (${workspace.skillGaps.length})`
                : 'Analyze Skill Gaps'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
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
        />
      )}

      {/* Role Selector / Change Target Role */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex-1">
            <div className="text-xs text-slate-500 mb-1">Current Target Career Role</div>
            <div className="text-lg font-bold text-slate-900">
              {targetTitle || 'No target role selected yet'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={manualRole}
              onChange={(e) => setManualRole(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {COMMON_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busyAction === 'select-role'}
              onClick={() =>
                void selectTargetRole(
                  manualRole.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
                  manualRole
                )
              }
              className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {busyAction === 'select-role'
                ? 'Loading Profile...'
                : targetTitle
                ? 'Switch Target Role'
                : 'Set Target Role'}
            </button>
          </div>
        </div>
      </section>

      {req ? (
        <>
          {skillGaps.length > 0 && topPriorityGap && (
            <section className="bg-blue-50/70 border border-blue-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-blue-800 uppercase tracking-wide">
                  Skill Gap Plan Ready · {practicallyAssessedCount}/{skillGaps.length} Practically Assessed
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  Top Priority Skill: {topPriorityGap.name}
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{topPriorityGap.learningNeeds}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyAction === 'generate-training'}
                  onClick={() =>
                    void startSkillAssessment(
                      topPriorityGap.name,
                      workspace.profile.experienceLevel,
                      topPriorityGap.learningNeeds
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    {busyAction === 'generate-training'
                      ? 'Opening Assessment...'
                      : `Start Practical Assessment: ${topPriorityGap.name}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('skill-gaps')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <span>Inspect All Gaps</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>
          )}

          {/* Custom JD Customization */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Customize with a Real Job Description (Optional)
            </h2>
            <p className="text-xs text-slate-600">{req.requirements.stackDisclaimer}</p>
            <textarea
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste a real internship or entry-level job description here to tailor required and optional skills..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={busyAction === 'refresh-requirements'}
                onClick={() => void refreshRoleRequirements(jdText)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    busyAction === 'refresh-requirements' ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {busyAction === 'refresh-requirements'
                    ? 'Updating Requirements...'
                    : 'Tailor Requirements to Job Description'}
                </span>
              </button>
            </div>
          </section>

          {/* Requirements Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {req.roleTitle} Skill Requirements
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">{req.requirements.roleOverview}</p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                {(['All', 'Core', 'Commonly Useful', 'Optional Advanced'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      tierFilter === tier
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredSkills.map((skill, idx) => (
                <div key={`${skill.name}_${idx}`} className="p-6 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{skill.name}</h3>
                    <span
                      className={`text-xs font-medium ${
                        skill.tier === 'Core'
                          ? 'text-blue-700'
                          : skill.tier === 'Commonly Useful'
                          ? 'text-slate-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {skill.tier} Requirement
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{skill.purpose}</p>
                  <div className="text-xs text-slate-600">
                    Key Topics: {skill.keyTopics.join(' · ')}
                  </div>
                  <div className="text-xs text-slate-500">{skill.stackNote}</div>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <GitBranch className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">Select a Target Role to Begin</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Pick a role above or from Career Recommendations to generate a structured industry skill
            breakdown.
          </p>
        </div>
      )}
    </div>
  );
}
