import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Columns3,
  Compass,
  RefreshCw,
  Target,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';

export function CareerRecommendationsView() {
  const {
    workspace,
    generateRoleRecommendations,
    toggleSaveRole,
    selectTargetRole,
    busyAction,
    stageProgress,
    actionErrors,
    setActiveSection,
  } = useApp();
  const [filterMode, setFilterMode] = useState<'all' | 'saved' | 'compare'>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  if (!workspace) return null;

  const roles = workspace.roleRecommendations;
  const displayed =
    filterMode === 'saved' ? roles.filter((r) => r.isSaved) : roles;

  const toggleCompare = (roleId: string) => {
    setCompareIds((prev) =>
      prev.includes(roleId)
        ? prev.filter((id) => id !== roleId)
        : prev.length < 3
        ? [...prev, roleId]
        : prev
    );
  };

  const comparedRoles = roles.filter((r) => compareIds.includes(r.roleId));

  const activeStage =
    stageProgress?.action === 'recommend-roles' || stageProgress?.action === 'select-role'
      ? stageProgress
      : null;
  const activeError = actionErrors['recommend-roles'] ?? actionErrors['select-role'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Career & Role Recommendations</h1>
          <p className="text-sm text-slate-600 mt-1">
            Ranked entry-level roles matched to your resume evidence, experience level, and
            preferences. Suitability indicates trajectory fit, not automatic job readiness.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
          {workspace.profile.selectedRoleTitle && (
            <button
              type="button"
              onClick={() => setActiveSection('skill-gaps')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap"
            >
              <span>Continue: Skill Gaps</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void generateRoleRecommendations(roles.length > 0)}
            disabled={busyAction === 'recommend-roles' || busyAction === 'select-role'}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-4 h-4 ${busyAction === 'recommend-roles' ? 'animate-spin' : ''}`}
            />
            <span>
              {busyAction === 'recommend-roles'
                ? 'Finding Career Roles...'
                : roles.length > 0
                ? 'Refresh Role Matches'
                : 'Generate Role Recommendations'}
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
          onRetry={() => void generateRoleRecommendations(true)}
        />
      )}

      {roles.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All Matches ({roles.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('saved')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'saved' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Saved ({roles.filter((r) => r.isSaved).length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('compare')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'compare' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Compare ({compareIds.length}/3)
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Active Target: {workspace.profile.selectedRoleTitle || 'None selected'}
          </span>
        </div>
      )}

      {roles.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Compass className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Ready to discover your best-fit roles
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            We combine your profile preferences, uploaded resume evidence, and experience level to
            recommend realistic entry-level technology roles without exaggerating readiness.
          </p>
          <button
            type="button"
            onClick={() => void generateRoleRecommendations(false)}
            disabled={busyAction === 'recommend-roles'}
            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60"
          >
            Generate Role Recommendations
          </button>
        </div>
      ) : filterMode === 'compare' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {comparedRoles.length < 2 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              Select 2 or 3 roles using the &ldquo;Compare&rdquo; toggle on the role cards to view a
              side-by-side comparison.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-5 font-medium w-44">Dimension</th>
                    {comparedRoles.map((r) => (
                      <th key={r.roleId} className="py-3 px-5 font-semibold text-slate-900">
                        {r.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top">
                  <tr>
                    <td className="py-3 px-5 font-medium text-slate-700">Why It Fits</td>
                    {comparedRoles.map((r) => (
                      <td key={r.roleId} className="py-3 px-5 text-xs text-slate-600 leading-relaxed">
                        {r.matchReason}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-medium text-slate-700">Existing Relevant Skills (Context)</td>
                    {comparedRoles.map((r) => (
                      <td key={r.roleId} className="py-3 px-5 text-xs text-slate-700">
                        {r.relevantSkills.join(' · ') || 'None listed yet'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-medium text-slate-700">New Skills Required</td>
                    {comparedRoles.map((r) => (
                      <td key={r.roleId} className="py-3 px-5 text-xs text-slate-700">
                        {r.newSkillsRequired.join(' · ')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-medium text-slate-700">Estimated Effort</td>
                    {comparedRoles.map((r) => (
                      <td key={r.roleId} className="py-3 px-5 text-xs text-slate-700">
                        <div>{r.effortEstimate}</div>
                        <div className="text-slate-500 mt-1">{r.assumptions}</div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {displayed.map((role) => {
            const isTarget =
              workspace.profile.selectedRoleTitle === role.title || role.isTarget;
            const isCompared = compareIds.includes(role.roleId);
            return (
              <article
                key={role.roleId}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 tabular-nums">
                      Rank #{role.rank} · {role.effortEstimate}
                      {isTarget ? ' · Active Target Role' : ''}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">{role.title}</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{role.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleCompare(role.roleId)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        isCompared
                          ? 'bg-blue-50 border-blue-300 text-blue-800'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                      <span>{isCompared ? 'In Compare' : 'Compare'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleSaveRole(role.roleId)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        role.isSaved
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{role.isSaved ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction === 'select-role'}
                      onClick={async () => {
                        await selectTargetRole(role.roleId, role.title);
                        setActiveSection('career-path');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        isTarget
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isTarget ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Target className="w-3.5 h-3.5" />
                      )}
                      <span>{isTarget ? 'Target Selected' : 'Select Target Role'}</span>
                    </button>

                    {isTarget && (
                      <button
                        type="button"
                        onClick={() => setActiveSection('skill-gaps')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 whitespace-nowrap"
                      >
                        <span>Skill Gaps</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Suitability vs Evidence vs Readiness */}
                <div className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  <div className="space-y-3">
                    <div>
                      <div className="font-semibold text-slate-900 mb-1">
                        Why This Matches You (Role Suitability)
                      </div>
                      <p className="text-slate-600 leading-relaxed">{role.matchReason}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 mb-1">
                        Relevant Skills (Resume / Profile — Assessment Required Until Tested)
                      </div>
                      <p className="text-slate-700">
                        {(role.relevantSkills ?? []).join(' · ') || 'None listed yet'}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 mb-1">
                        Supporting Projects or Experience
                      </div>
                      <ul className="text-slate-600 space-y-1">
                        {(role.supportingEvidence ?? []).map((ev, i) => (
                          <li key={i}>· {ev}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="font-semibold text-slate-900 mb-1">
                        Skills Needing Improvement
                      </div>
                      <p className="text-amber-800">
                        {(role.skillsToImprove ?? []).join(' · ') || 'None flagged'}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 mb-1">
                        New Skills Required for Readiness
                      </div>
                      <p className="text-slate-700">
                        {(role.newSkillsRequired ?? []).join(' · ')}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 mb-1">
                        Suggested Learning Path & Real-World Projects
                      </div>
                      <p className="text-slate-600">
                        Path: {(role.learningPath ?? []).join(' → ')}
                      </p>
                      <p className="text-slate-600 mt-1">
                        Projects: {(role.suggestedProjects ?? []).join(' · ')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-2 text-xs text-slate-500 border-t border-slate-100">
                  Effort Assumptions: {role.assumptions} · Note: Recommendations do not guarantee
                  employment; practical skill proof and project evidence are still required.
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
