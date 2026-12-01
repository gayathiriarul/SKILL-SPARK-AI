import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  FileText,
  FolderGit2,
  Layers,
  Target,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SKILL_STATUS_META } from '../lib/skillStatus';
import type { NavSectionId } from '../types';

export function OverviewView() {
  const {
    workspace,
    setActiveSection,
    geminiConfigured,
    selectTargetRole,
    startSkillAssessment,
    busyAction,
  } = useApp();

  if (!workspace) return null;

  const roleRecommendations = Array.isArray(workspace.roleRecommendations)
    ? workspace.roleRecommendations
    : [];
  const skillGaps = Array.isArray(workspace.skillGaps) ? workspace.skillGaps : [];
  const trainingModules = Array.isArray(workspace.trainingModules)
    ? workspace.trainingModules
    : [];
  const projects = Array.isArray(workspace.projects) ? workspace.projects : [];
  const resumeSkillCount =
    workspace.resumeRecord?.analysisData?.skillClassifications?.length ?? 0;

  const hasProfile = Boolean(workspace.profile?.college || workspace.profile?.careerInterests);
  const hasResume = Boolean(workspace.resumeRecord);
  const hasRoles = roleRecommendations.length > 0;
  const hasTargetRole = Boolean(workspace.profile?.selectedRoleTitle);
  const hasSkillGaps = skillGaps.length > 0;
  const practicallyAssessedCount = skillGaps.filter((s) => s.status === 'practically_assessed').length;
  const priorityGaps = skillGaps
    .filter((s) => s.isPriority && s.status !== 'practically_assessed')
    .slice(0, 5);
  const displayPriorityGaps =
    priorityGaps.length > 0
      ? priorityGaps
      : skillGaps.filter((s) => s.status !== 'practically_assessed').slice(0, 3);
  const evaluatedPassingAttempts = (workspace.assessmentAttempts ?? []).filter(
    (a) => a.status === 'evaluated' && a.recommendedStatus === 'practically_assessed'
  ).length;
  const passedModulesCount =
    evaluatedPassingAttempts + trainingModules.filter((m) => m.passed).length;
  const selectedProject = projects.find((p) => p.isSelected);
  const allProjectTasks =
    selectedProject?.workspaceData?.milestones?.flatMap((m) => m.tasks ?? []) ?? [];
  const completedProjectTasks = allProjectTasks.filter((t) => t.status === 'completed').length;
  const hasEvaluation = Boolean(selectedProject?.evaluationReport);
  const hasResumeDraft = Boolean(workspace.resumeDraft);
  const hasInterviewPrep = Boolean(workspace.interviewPrep);
  const interviewPracticed = workspace.interviewPrep?.practiceHistory?.length ?? 0;

  const stages: {
    step: string;
    title: string;
    detail: string;
    done: boolean;
    targetSection: NavSectionId;
  }[] = [
    {
      step: '01',
      title: 'Student Profile & Preferences',
      detail: hasProfile
        ? `${workspace.profile.degree || 'Degree set'} · ${workspace.profile.experienceLevel}`
        : 'Add your academic background, languages, and interests',
      done: hasProfile,
      targetSection: 'profile',
    },
    {
      step: '02',
      title: 'Resume Upload & Evidence Analysis',
      detail: hasResume
        ? `Analyzed ${workspace.resumeRecord?.fileName}`
        : 'Upload your PDF resume to separate claims from project proof',
      done: hasResume,
      targetSection: 'resume-analysis',
    },
    {
      step: '03',
      title: 'Job Role Recommendations & Target Role',
      detail: hasTargetRole
        ? `Target role: ${workspace.profile.selectedRoleTitle}`
        : hasRoles
        ? `${roleRecommendations.length} roles suggested — choose one target`
        : 'Discover suitable entry-level technology roles',
      done: hasTargetRole,
      targetSection: 'career-recommendations',
    },
    {
      step: '04',
      title: 'Skill Gap Analysis & Practical Assessments',
      detail: hasSkillGaps
        ? `${practicallyAssessedCount}/${skillGaps.length} practically assessed · ${passedModulesCount} assessments passed`
        : 'Identify skill gaps and prove proficiency with practical assessments',
      done: practicallyAssessedCount > 0,
      targetSection: hasSkillGaps ? 'assessment' : 'skill-gaps',
    },
    {
      step: '05',
      title: 'Real-World Project & Quality Evaluation',
      detail: selectedProject
        ? `${selectedProject.title}${hasEvaluation ? ' · Reviewed' : ' · In Workspace'}`
        : 'Select a realistic domain project and build it milestone by milestone',
      done: hasEvaluation,
      targetSection: selectedProject ? 'workspace' : 'projects',
    },
    {
      step: '06',
      title: 'Resume Enhancement & Interview Prep',
      detail:
        hasResumeDraft || hasInterviewPrep
          ? 'Evidence-backed resume & practice answers in progress'
          : 'Turn practically assessed skills and project work into resume bullets & interview answers',
      done: hasResumeDraft && hasInterviewPrep,
      targetSection: hasResumeDraft ? 'interview-prep' : 'resume-builder',
    },
  ];

  const completedStagesCount = stages.filter((s) => s.done).length;
  const nextStage = stages.find((s) => !s.done) ?? stages[stages.length - 1];

  return (
    <div className="space-y-6">
      {geminiConfigured === false && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950">
          Gemini API key is not detected on the server (`GEMINI_API_KEY`). AI analysis actions
          require a valid key in your environment Secrets panel.
        </div>
      )}

      {/* Primary Hero + Real Progress Summary (No Decorative Images) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">SkillSpark AI</div>
            <div className="text-xs font-medium text-blue-700">
              AI-Powered Skill-to-Career Platform · {workspace.profile.experienceLevel} Track
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Welcome back, {workspace.profile.name}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            {hasTargetRole
              ? `Your active target role is ${workspace.profile.selectedRoleTitle}. Continue passing practical skill assessments, completing project milestones, and building real evidence.`
              : 'Upload your resume to extract context, pass practical skill assessments, build real-world projects, and prepare honestly for technical interviews.'}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setActiveSection(nextStage.targetSection)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <span>Continue: {nextStage.title}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('readiness')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Award className="w-4 h-4" />
              <span>View Readiness Profile</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Career Progress Overview
            </span>
            <span className="text-xs font-semibold text-slate-900 tabular-nums">
              {completedStagesCount} / {stages.length} stages completed
            </span>
          </div>
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all"
              style={{ width: `${Math.round((completedStagesCount / stages.length) * 100)}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Target Role</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">
                {workspace.profile.selectedRoleTitle || 'Not selected'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Resume Skills</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {hasResume ? `${resumeSkillCount} extracted` : 'Pending upload'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Practical Skill Proof</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {practicallyAssessedCount} / {skillGaps.length} assessed
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Completed Activities</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {passedModulesCount} quizzes · {completedProjectTasks} tasks · {interviewPracticed}{' '}
                Q&A
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Recommended Roles & Priority Skills (Direct 1-Click Actions When Available) */}
      {(hasRoles || priorityGaps.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {hasRoles && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-blue-700" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Recommended Career Roles
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('career-recommendations')}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  View All ({roleRecommendations.length})
                </button>
              </div>
              <div className="space-y-2">
                {roleRecommendations.slice(0, 3).map((role) => {
                  const isTarget =
                    workspace.profile.selectedRoleTitle === role.title || role.isTarget;
                  return (
                    <div
                      key={role.roleId}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          #{role.rank} {role.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {role.effortEstimate} · {(role.relevantSkills ?? []).slice(0, 3).join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction === 'select-role'}
                        onClick={async () => {
                          if (!isTarget) {
                            await selectTargetRole(role.roleId, role.title);
                          }
                          setActiveSection('career-path');
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                          isTarget
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Target className="w-3 h-3" />
                        <span>{isTarget ? 'Active' : 'Select'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {displayPriorityGaps.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-700" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Top Priority Skills to Assess
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('skill-gaps')}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  All Skill Gaps ({skillGaps.length})
                </button>
              </div>
              <div className="space-y-2">
                {displayPriorityGaps.map((gap) => (
                  <div
                    key={gap.skillId}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {gap.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Priority {gap.importance}/100 · {SKILL_STATUS_META[gap.status].label}
                        {gap.assessedLevel && gap.assessedLevel !== 'Not Assessed'
                          ? ` (${gap.assessedLevel})`
                          : ''}
                      </div>
                    </div>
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>
                        {gap.status === 'assessment_completed'
                          ? 'Evaluate'
                          : gap.status === 'assessment_in_progress'
                          ? 'Continue'
                          : gap.status === 'needs_improvement'
                          ? 'Reassess'
                          : 'Assess'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Step-by-Step Journey */}
      <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">Your End-to-End Career Roadmap</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Each stage personalizes downstream recommendations using real practical assessments and
            project evidence rather than resume claims alone.
          </p>
        </div>
        {stages.map((stage) => (
          <div
            key={stage.step}
            className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              {stage.done ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-slate-300 mt-0.5 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  {stage.step}. {stage.title}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{stage.detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection(stage.targetSection)}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <span>{stage.done ? 'Review' : 'Open'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </section>

      {/* Quick Tools */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveSection('resume-analysis')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <FileText className="w-5 h-5 text-blue-700 mb-3" />
          <div className="text-sm font-semibold text-slate-900">Upload PDF Resume</div>
          <p className="text-xs text-slate-600 mt-1">
            Extract skills, projects, and experience into editable sections.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('skill-gaps')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <Layers className="w-5 h-5 text-blue-700 mb-3" />
          <div className="text-sm font-semibold text-slate-900">Inspect Skill Gaps</div>
          <p className="text-xs text-slate-600 mt-1">
            Compare your current evidence against real target role expectations.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection(selectedProject ? 'workspace' : 'projects')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <FolderGit2 className="w-5 h-5 text-blue-700 mb-3" />
          <div className="text-sm font-semibold text-slate-900">
            {selectedProject ? 'Open Project Workspace' : 'Explore Real-World Projects'}
          </div>
          <p className="text-xs text-slate-600 mt-1">
            {selectedProject
              ? 'Continue tasks, ask the AI mentor, or submit for rubric review.'
              : 'Pick a domain-grounded project with architecture & milestones.'}
          </p>
        </button>
      </section>
    </div>
  );
}
