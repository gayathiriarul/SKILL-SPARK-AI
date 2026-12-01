import React, { useState } from 'react';
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  FolderGit2,
  RefreshCw,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import type { ExperienceLevel } from '../types';

export function RealWorldProjectsView() {
  const {
    workspace,
    generateProjectRecommendations,
    toggleSaveProject,
    selectProjectAndInitWorkspace,
    busyAction,
    stageProgress,
    actionErrors,
  } = useApp();

  const [levelFilter, setLevelFilter] = useState<'All' | ExperienceLevel | 'Saved'>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!workspace) return null;

  const projects = workspace.projects;
  const filtered = projects.filter((p) => {
    if (levelFilter === 'All') return true;
    if (levelFilter === 'Saved') return p.isSaved;
    return p.difficultyLevel === levelFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Real-World Project Recommendations</h1>
          <p className="text-sm text-slate-600 mt-1">
            Domain-grounded software projects across Healthcare, Education, Logistics, Finance,
            Agriculture, and Community Services—tailored to your gaps and target role.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void generateProjectRecommendations(projects.length > 0)}
          disabled={busyAction === 'recommend-projects' || busyAction === 'init-workspace'}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 self-start"
        >
          <RefreshCw
            className={`w-4 h-4 ${busyAction === 'recommend-projects' ? 'animate-spin' : ''}`}
          />
          <span>
            {busyAction === 'recommend-projects'
              ? 'Generating Projects...'
              : projects.length > 0
              ? 'Request Alternative Projects'
              : 'Recommend Real-World Projects'}
          </span>
        </button>
      </div>

      {(stageProgress?.action === 'recommend-projects' ||
        stageProgress?.action === 'init-workspace') && (
        <StageProgressCard
          title={stageProgress.title}
          stages={stageProgress.stages}
          currentStageIndex={stageProgress.currentStageIndex}
        />
      )}

      {(actionErrors['recommend-projects'] || actionErrors['init-workspace']) &&
        stageProgress?.action !== 'recommend-projects' &&
        stageProgress?.action !== 'init-workspace' && (
          <ActionErrorBanner
            message={
              (actionErrors['recommend-projects'] ?? actionErrors['init-workspace']).message
            }
            quotaType={
              (actionErrors['recommend-projects'] ?? actionErrors['init-workspace']).quotaType
            }
            retryable={
              (actionErrors['recommend-projects'] ?? actionErrors['init-workspace']).retryable
            }
          />
        )}

      {projects.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['All', 'Beginner', 'Intermediate', 'Advanced', 'Saved'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setLevelFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  levelFilter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500">
            Note: Project ideas solve real operational workflows and are not claimed globally unique.
          </span>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Briefcase className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Generate Beginner, Intermediate, and Advanced Projects
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Each project includes a real-world problem background, target users, tech stack,
            deliverables, milestones, testing expectations, and resume relevance.
          </p>
          <button
            type="button"
            onClick={() => void generateProjectRecommendations(false)}
            disabled={busyAction === 'recommend-projects'}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
          >
            Recommend Real-World Projects
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((proj) => {
            const spec = proj.projectSpec;
            const isExpanded = expandedId === proj.projectId;
            return (
              <article
                key={proj.projectId}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">
                      {proj.difficultyLevel} · {proj.domain} · {spec.relevantJobRole}
                      {proj.isSelected ? ' · Active Workspace Project' : ''}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">{proj.title}</h2>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {spec.realWorldProblemStatement}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleSaveProject(proj.projectId)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                        proj.isSaved
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{proj.isSaved ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction === 'init-workspace'}
                      onClick={() => void selectProjectAndInitWorkspace(proj.projectId)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
                        proj.isSelected
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {proj.isSelected ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <FolderGit2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyAction === 'init-workspace'
                          ? 'Initializing...'
                          : proj.isSelected
                          ? 'Open Workspace'
                          : 'Select & Build Project'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-3 border-t border-slate-200">
                  <div className="space-y-2">
                    <div>
                      <span className="font-semibold text-slate-900">Why It Matches You: </span>
                      <span className="text-slate-600">{spec.whyItMatchesStudent}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Target Users: </span>
                      <span className="text-slate-600">{spec.targetUsers}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Recommended Stack: </span>
                      <span className="text-slate-700">{spec.recommendedTechStack.join(' · ')}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="font-semibold text-slate-900">Skills Already Possessed: </span>
                      <span className="text-emerald-700">
                        {spec.skillsAlreadyPossessed.join(' · ') || 'Foundational logic'}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Skills to Develop: </span>
                      <span className="text-blue-700">{spec.skillsToDevelop.join(' · ')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Resume Relevance: </span>
                      <span className="text-slate-600">{spec.resumeRelevance}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : proj.projectId)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    {isExpanded
                      ? 'Hide Full Specification'
                      : 'View Problem Background, Features, Milestones & Testing'}
                  </button>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs text-slate-700">
                    <div className="space-y-3">
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">Problem Background</div>
                        <p className="text-slate-600 leading-relaxed">{spec.problemBackground}</p>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">Proposed Solution</div>
                        <p className="text-slate-600 leading-relaxed">{spec.proposedSolution}</p>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">Core Features</div>
                        <ul className="space-y-1 text-slate-600">
                          {spec.coreFeatures.map((f, i) => (
                            <li key={i}>· {f}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">Advanced Features</div>
                        <ul className="space-y-1 text-slate-600">
                          {spec.advancedFeatures.map((f, i) => (
                            <li key={i}>· {f}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">
                          Expected Deliverables
                        </div>
                        <ul className="space-y-1 text-slate-600">
                          {spec.expectedDeliverables.map((d, i) => (
                            <li key={i}>· {d}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">
                          Suggested Development Milestones
                        </div>
                        <ol className="space-y-1 text-slate-600">
                          {spec.suggestedMilestones.map((m, i) => (
                            <li key={i}>
                              {i + 1}. {m}
                            </li>
                          ))}
                        </ol>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 mb-1">
                          Testing Requirements & Portfolio Relevance
                        </div>
                        <ul className="space-y-1 text-slate-600 mb-2">
                          {spec.testingRequirements.map((t, i) => (
                            <li key={i}>· {t}</li>
                          ))}
                        </ul>
                        <p className="text-slate-600">{spec.portfolioRelevance}</p>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
