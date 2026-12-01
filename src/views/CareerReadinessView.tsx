import React from 'react';
import { ArrowRight, Award, CheckCircle2, Circle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SKILL_STATUS_META } from '../lib/skillStatus';
import type { NavSectionId } from '../types';

export function CareerReadinessView() {
  const { workspace, setActiveSection } = useApp();

  if (!workspace) return null;

  const targetRole = workspace.profile?.selectedRoleTitle;
  const resumeDone = Boolean(workspace.resumeRecord);
  const skillGaps = Array.isArray(workspace.skillGaps) ? workspace.skillGaps : [];
  const trainingModules = Array.isArray(workspace.trainingModules)
    ? workspace.trainingModules
    : [];
  const projects = Array.isArray(workspace.projects) ? workspace.projects : [];
  const requiredSkills = workspace.targetRequirement?.requirements?.skills ?? [];
  const practicallyAssessedSkills = skillGaps.filter((s) => s.status === 'practically_assessed');
  const needsImprovementSkills = skillGaps.filter((s) => s.status === 'needs_improvement');
  const unassessedSkills = skillGaps.filter(
    (s) => s.status !== 'practically_assessed' && s.status !== 'needs_improvement'
  );
  const pendingVerificationSkills = skillGaps.filter((s) => s.status !== 'practically_assessed');
  const completedModules = trainingModules.filter(
    (m) => (m.completedLessons?.length ?? 0) > 0 || (m.completedExercises?.length ?? 0) > 0
  );
  const passedAssessmentsCount =
    (workspace.assessmentAttempts ?? []).filter(
      (a) => a.status === 'evaluated' && a.recommendedStatus === 'practically_assessed'
    ).length + trainingModules.filter((m) => m.passed).length;
  const activeProject = projects.find((p) => p.isSelected);
  const allProjectTasks = activeProject?.workspaceData?.milestones?.flatMap((m) => m.tasks ?? []) ?? [];
  const completedProjectTasks = allProjectTasks.filter((t) => t.status === 'completed');
  const projectEvaluation = activeProject?.evaluationReport;
  const resumeChecklist = workspace.resumeDraft?.checklist ?? [];
  const resumeChecklistDone = resumeChecklist.filter((c) => c.completed).length;
  const interviewTotal = workspace.interviewPrep?.prepData?.questions?.length ?? 0;
  const interviewPracticed = workspace.interviewPrep?.practiceHistory?.length ?? 0;

  const remainingRecommendations: { label: string; actionLabel: string; section: NavSectionId }[] =
    [];

  if (!resumeDone) {
    remainingRecommendations.push({
      label: 'Upload and analyze your PDF resume to baseline existing skills and projects.',
      actionLabel: 'Upload Resume',
      section: 'resume-analysis',
    });
  }
  if (!targetRole) {
    remainingRecommendations.push({
      label: 'Select a target career role so SkillSpark AI can map required skills.',
      actionLabel: 'Choose Target Role',
      section: 'career-recommendations',
    });
  }
  if (pendingVerificationSkills.length > 0) {
    remainingRecommendations.push({
      label: `Complete practical skill assessments for ${pendingVerificationSkills.length} unassessed or improvement-needed skills.`,
      actionLabel: 'Open Assessments',
      section: 'assessment',
    });
  }
  if (!activeProject) {
    remainingRecommendations.push({
      label: 'Select a real-world project and build it through the guided milestone workspace.',
      actionLabel: 'Pick Project',
      section: 'projects',
    });
  } else if (!projectEvaluation) {
    remainingRecommendations.push({
      label: `Submit your active project "${activeProject.title}" for 12-criteria rubric evaluation.`,
      actionLabel: 'Open Evaluation',
      section: 'workspace',
    });
  }
  if (!workspace.resumeDraft) {
    remainingRecommendations.push({
      label: 'Generate and review your evidence-backed resume enhancement draft.',
      actionLabel: 'Build Resume',
      section: 'resume-builder',
    });
  }
  if (interviewPracticed < 3) {
    remainingRecommendations.push({
      label: 'Practice technical and project-defense interview responses with AI feedback.',
      actionLabel: 'Practice Interviews',
      section: 'interview-prep',
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Career Readiness Profile</h1>
          <p className="text-sm text-slate-600 mt-1">
            Transparent summary of practical assessments, projects, resume quality, and interview
            preparation. SkillSpark AI tracks real practical proof rather than resume claims or
            synthetic employability percentages.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 shrink-0 self-start">
          <Award className="w-4 h-4 text-blue-700" />
          <span>Target: {targetRole || 'Not selected'}</span>
        </div>
      </div>

      {/* Transparent Progress Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-500">Resume Analysis</div>
          <div className="text-lg font-bold text-slate-900">
            {resumeDone ? 'Completed' : 'Pending'}
          </div>
          <p className="text-xs text-slate-600">
            {resumeDone
              ? `Source: ${workspace.resumeRecord?.fileName}`
              : 'Upload a text-selectable PDF resume.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-500">Practically Assessed vs Required Skills</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {practicallyAssessedSkills.length} / {skillGaps.length || requiredSkills.length || 0}
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all"
              style={{
                width: `${
                  skillGaps.length > 0
                    ? Math.round((practicallyAssessedSkills.length / skillGaps.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
          <p className="text-xs text-slate-600 tabular-nums">
            {pendingVerificationSkills.length} skills still need practical assessment
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-500">Training & Assessments Passed</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {passedAssessmentsCount} passed · {completedModules.length} started
          </div>
          <p className="text-xs text-slate-600">
            Practical assessments verify understanding beyond reading.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-500">Active Project & Milestones</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {activeProject
              ? `${completedProjectTasks.length} / ${allProjectTasks.length} tasks`
              : 'No active project'}
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all"
              style={{
                width: `${
                  allProjectTasks.length > 0
                    ? Math.round((completedProjectTasks.length / allProjectTasks.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
          <p className="text-xs text-slate-600 truncate">
            {activeProject ? activeProject.title : 'Select a real-world project to begin.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-500">Project Quality Review</div>
          <div className="text-lg font-bold text-slate-900">
            {projectEvaluation ? 'Rubric Evaluated' : 'Not Submitted'}
          </div>
          <p className="text-xs text-slate-600">
            {projectEvaluation
              ? `${projectEvaluation.aiAssistedReview?.dimensions?.filter((d) => d.rating === 'Strong' || d.rating === 'Adequate').length ?? 0}/12 criteria Strong or Adequate (static review)`
              : 'Submit GitHub & README in Project Workspace.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-500">Resume & Interview Readiness</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {resumeChecklist.length > 0
              ? `${resumeChecklistDone}/${resumeChecklist.length} checklist`
              : 'Resume draft pending'}{' '}
            · {interviewPracticed}/{interviewTotal} Q&A
          </div>
          <p className="text-xs text-slate-600">
            Practice answers evaluated against role and project criteria.
          </p>
        </div>
      </section>

      {/* Skills Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Practically Assessed Skills ({practicallyAssessedSkills.length})
          </h2>
          {practicallyAssessedSkills.length === 0 ? (
            <p className="text-xs text-slate-500">
              Pass practical skill assessments in Learning &amp; Training to earn practically
              assessed skill proof. Resume mentions and projects alone never auto-verify a skill.
            </p>
          ) : (
            <ul className="space-y-3 text-xs">
              {practicallyAssessedSkills.map((s) => (
                <li
                  key={s.skillId}
                  className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium text-slate-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{s.name}</span>
                    </span>
                    <span className="text-emerald-800 font-medium tabular-nums">
                      {s.assessedLevel ? `${s.assessedLevel} · ` : ''}Score: {s.assessmentScore}/100
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>
                      Resume: {s.resumeMentioned ? 'Mentioned' : 'Not listed'}
                    </span>
                    <span>
                      Project: {s.projectEvidence ? 'Project evidence available' : 'None recorded'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Evidence &amp; Pending Practical Assessments ({pendingVerificationSkills.length})
          </h2>
          {pendingVerificationSkills.length === 0 ? (
            <p className="text-xs text-slate-500">
              {skillGaps.length === 0
                ? 'Select a target role to generate your skill gap list.'
                : 'All tracked target skills have passed practical assessments.'}
            </p>
          ) : (
            <div className="space-y-3">
              {needsImprovementSkills.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 mb-1.5">
                    Needs Improvement ({needsImprovementSkills.length})
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {needsImprovementSkills.map((s) => (
                      <li key={s.skillId} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-slate-800">
                          <Circle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>{s.name}</span>
                        </span>
                        <span className="text-amber-800 font-medium">
                          {SKILL_STATUS_META[s.status].label}
                          {s.assessmentScore > 0 ? ` (${s.assessmentScore}/100)` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {unassessedSkills.some(
                (s) => s.status === 'assessment_completed' || s.status === 'assessment_in_progress'
              ) && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-violet-700 mb-1.5">
                    Active / Submitted Assessments
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {unassessedSkills
                      .filter(
                        (s) =>
                          s.status === 'assessment_completed' ||
                          s.status === 'assessment_in_progress'
                      )
                      .map((s) => (
                        <li key={s.skillId} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-slate-800">
                            <Circle className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                            <span>{s.name}</span>
                          </span>
                          <span className="text-violet-800 font-medium">
                            {SKILL_STATUS_META[s.status].label}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {unassessedSkills.some(
                (s) => s.status !== 'assessment_completed' && s.status !== 'assessment_in_progress'
              ) && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                    Resume / Project Context Only (Unassessed)
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {unassessedSkills
                      .filter(
                        (s) =>
                          s.status !== 'assessment_completed' &&
                          s.status !== 'assessment_in_progress'
                      )
                      .slice(0, 8)
                      .map((s) => (
                        <li key={s.skillId} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-slate-800">
                            <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>
                              {s.name}
                              {s.isPriority ? ' · Priority' : ''}
                            </span>
                          </span>
                          <span className="text-slate-600">
                            {SKILL_STATUS_META[s.status].label}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Remaining Recommendations */}
      <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Remaining Recommended Actions
          </h2>
        </div>
        {remainingRecommendations.length === 0 ? (
          <div className="p-6 text-sm text-emerald-800">
            All core career readiness stages are documented with evidence. Keep refining your
            projects and practicing interview scenarios!
          </div>
        ) : (
          remainingRecommendations.map((rec, i) => (
            <div
              key={i}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <p className="text-sm text-slate-700">{rec.label}</p>
              <button
                type="button"
                onClick={() => setActiveSection(rec.section)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <span>{rec.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
