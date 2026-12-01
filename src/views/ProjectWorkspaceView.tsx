import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FolderGit2,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import { ApiClientError, askProjectMentorApi } from '../lib/api';
import type { MentorMessage, ProjectWorkspaceData, WorkspaceTask } from '../types';

type WorkspaceTab = 'overview' | 'architecture' | 'milestones' | 'mentor' | 'evaluation';

export function ProjectWorkspaceView() {
  const {
    workspace,
    updateProjectWorkspace,
    evaluateProjectSubmission,
    busyAction,
    stageProgress,
    actionErrors,
    notify,
    setActiveSection,
  } = useApp();

  const [tab, setTab] = useState<WorkspaceTab>('milestones');
  const [mentorInput, setMentorInput] = useState('');
  const [mentorLoading, setMentorLoading] = useState(false);
  const [mentorError, setMentorError] = useState<{
    message: string;
    quotaType?: string;
    retryable?: boolean;
  } | null>(null);
  const [submissionForm, setSubmissionForm] = useState<ProjectWorkspaceData['submission']>({
    githubUrl: '',
    deploymentUrl: '',
    readmeText: '',
    sourceCodeNotes: '',
    testResultsText: '',
    screenshotsNotes: '',
  });

  const activeProject = workspace?.projects.find((p) => p.isSelected);
  const wsData = activeProject?.workspaceData;

  useEffect(() => {
    if (wsData?.submission) {
      setSubmissionForm(wsData.submission);
    }
  }, [activeProject?.projectId, wsData?.submission]);

  if (!workspace) return null;

  if (!activeProject || !wsData) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <FolderGit2 className="w-10 h-10 text-blue-700 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">No Active Project Workspace</h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Select a real-world project first to generate its architecture plan, adaptive
          milestones, AI mentor, and quality evaluation workspace.
        </p>
        <button
          type="button"
          onClick={() => setActiveSection('projects')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
        >
          Browse Real-World Projects
        </button>
      </div>
    );
  }

  const allTasks = wsData.milestones.flatMap((m) => m.tasks);
  const completedTasks = allTasks.filter((t) => t.status === 'completed').length;

  const setTaskStatus = async (
    milestoneId: string,
    taskId: string,
    nextStatus: WorkspaceTask['status']
  ) => {
    const nextMilestones = wsData.milestones.map((m) =>
      m.id === milestoneId
        ? {
            ...m,
            tasks: m.tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)),
          }
        : m
    );
    await updateProjectWorkspace(activeProject.projectId, {
      ...wsData,
      milestones: nextMilestones,
    });
  };

  const handleAskMentor = async (questionOverride?: string) => {
    if (mentorLoading) return;
    const q = (questionOverride ?? mentorInput).trim();
    if (!q) return;

    setMentorError(null);
    const userMsg: MentorMessage = {
      id: `m_${Date.now()}_u`,
      role: 'user',
      content: q,
      timestampIso: new Date().toISOString(),
    };

    const nextHistory = [...wsData.mentorHistory, userMsg];
    if (!questionOverride) setMentorInput('');
    setMentorLoading(true);

    try {
      const res = await askProjectMentorApi({
        projectSpec: activeProject.projectSpec,
        workspaceSummary: {
          completedTasks,
          totalTasks: allTasks.length,
          techPlan: wsData.technologyPlanning,
        },
        history: nextHistory,
        studentQuestion: q,
      });

      const mentorMsg: MentorMessage = {
        id: `m_${Date.now()}_a`,
        role: 'mentor',
        content: res.reply,
        timestampIso: new Date().toISOString(),
      };

      await updateProjectWorkspace(activeProject.projectId, {
        ...wsData,
        mentorHistory: [...nextHistory, mentorMsg],
      });
    } catch (err) {
      if (!questionOverride) setMentorInput(q);
      const errObj =
        err instanceof ApiClientError
          ? { message: err.message, quotaType: err.quotaType, retryable: err.retryable }
          : { message: err instanceof Error ? err.message : 'Unable to reach project mentor.' };
      setMentorError(errObj);
      notify('error', errObj.message);
    } finally {
      setMentorLoading(false);
    }
  };

  const handleEvaluateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !submissionForm.githubUrl.trim() &&
      !submissionForm.readmeText.trim() &&
      !submissionForm.sourceCodeNotes.trim()
    ) {
      notify(
        'error',
        'Provide at least a GitHub URL, README, or source code notes before submitting for review.'
      );
      return;
    }
    await evaluateProjectSubmission(activeProject.projectId, submissionForm);
  };

  const evalReport = activeProject.evaluationReport;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 tabular-nums">
            {activeProject.difficultyLevel} · {activeProject.domain} · Tasks Completed:{' '}
            {completedTasks}/{allTasks.length}
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{activeProject.title}</h1>
        </div>
      </div>

      {/* Workspace Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {(
          [
            ['milestones', 'Roadmap & Tasks'],
            ['overview', 'Overview & Tech Plan'],
            ['architecture', 'Architecture & Schema'],
            ['mentor', 'AI Project Mentor'],
            ['evaluation', 'Submit & Review'],
          ] as [WorkspaceTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Overview & Tech Plan */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Project Overview & Scope</h2>
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase">Problem</div>
                <p className="text-slate-700 mt-1">{wsData.overview.problemStatement}</p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase">Target Users</div>
                <p className="text-slate-700 mt-1">{wsData.overview.targetUsers}</p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase">Objectives</div>
                <ul className="text-slate-700 mt-1 space-y-1 text-xs">
                  {wsData.overview.objectives.map((o, i) => (
                    <li key={i}>· {o}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 uppercase">Scope</div>
                <p className="text-slate-700 mt-1 text-xs">{wsData.overview.scope}</p>
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Technology Planning</h2>
            <div className="space-y-3 text-xs">
              <div>
                <span className="font-semibold text-slate-900">Frontend: </span>
                <span className="text-slate-700">
                  {wsData.technologyPlanning.frontend.join(' · ') || 'N/A'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-900">Backend: </span>
                <span className="text-slate-700">
                  {wsData.technologyPlanning.backend.join(' · ') || 'N/A'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-900">Database: </span>
                <span className="text-slate-700">
                  {wsData.technologyPlanning.database.join(' · ') || 'N/A'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-900">APIs: </span>
                <span className="text-slate-700">
                  {wsData.technologyPlanning.apis.join(' · ') || 'N/A'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-900">External Integrations: </span>
                <span className="text-slate-700">
                  {wsData.technologyPlanning.externalIntegrations.join(' · ') || 'None'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-900">Developer Tools: </span>
                <span className="text-slate-700">
                  {wsData.technologyPlanning.devTools.join(' · ') || 'Git, VS Code'}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab: Architecture */}
      {tab === 'architecture' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900">
            System Architecture, Data Flow & Database Schema
          </h2>
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">
                System Architecture
              </h3>
              <p className="text-slate-700 leading-relaxed">
                {wsData.architecture.systemArchitecture}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Component Structure</h3>
                <ul className="space-y-1 text-slate-700">
                  {wsData.architecture.componentStructure.map((c, i) => (
                    <li key={i}>· {c}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Data Flow</h3>
                <ol className="space-y-1 text-slate-700">
                  {wsData.architecture.dataFlow.map((d, i) => (
                    <li key={i}>
                      {i + 1}. {d}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1.5">
                Database Schema
              </h3>
              <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                {wsData.architecture.databaseSchema}
              </pre>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1.5">
                API Structure
              </h3>
              <ul className="space-y-1 text-xs font-mono text-slate-700">
                {wsData.architecture.apiStructure.map((endpoint, i) => (
                  <li key={i}>{endpoint}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Tab: Milestones & Task Management */}
      {tab === 'milestones' && (
        <div className="space-y-4">
          {wsData.milestones.map((ms) => (
            <section
              key={ms.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    Milestone {ms.number}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">{ms.title}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">{ms.objective}</p>
                </div>
                <span className="text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                  {ms.tasks.filter((t) => t.status === 'completed').length}/{ms.tasks.length} done
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {ms.tasks.map((task) => (
                  <div key={task.id} className="p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-slate-500">
                          Status:{' '}
                          <span
                            className={
                              task.status === 'completed'
                                ? 'text-emerald-700 font-semibold'
                                : task.status === 'in_progress'
                                ? 'text-blue-700 font-semibold'
                                : 'text-slate-700'
                            }
                          >
                            {task.status === 'completed'
                              ? 'Completed'
                              : task.status === 'in_progress'
                              ? 'In Progress'
                              : 'Pending'}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                          {task.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {task.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => void setTaskStatus(ms.id, task.id, 'in_progress')}
                            className="px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200 rounded-lg hover:bg-blue-100"
                          >
                            Start Task
                          </button>
                        )}
                        {task.status !== 'completed' ? (
                          <button
                            type="button"
                            onClick={() => void setTaskStatus(ms.id, task.id, 'completed')}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                          >
                            Mark Complete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void setTaskStatus(ms.id, task.id, 'in_progress')}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
                          >
                            Reopen Task
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setTab('mentor');
                            void handleAskMentor(
                              `I need implementation guidance and debugging tips for task "${task.title}": ${task.description}`
                            );
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
                        >
                          Ask Mentor
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{task.description}</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1 text-slate-600">
                      <div className="space-y-1">
                        <div>
                          <span className="font-semibold text-slate-900">Expected Output: </span>
                          {task.expectedOutput}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900">
                            Implementation Guidance:{' '}
                          </span>
                          {task.implementationGuidance}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div>
                          <span className="font-semibold text-slate-900">Prerequisites: </span>
                          {task.prerequisites.join(' · ') || 'None'}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900">Testing Steps: </span>
                          {task.testingSteps.join(' · ')}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Tab: AI Project Mentor */}
      {tab === 'mentor' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Contextual AI Project Mentor
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Ask about architecture, debugging steps, database choices, edge cases, GitHub
              workflows, or deployment. Hints are prioritized before full solutions.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              'Explain the folder structure and key edge cases to test.',
              'Walk me through GitHub branching and writing a strong README.',
              'How should I structure error handling for the API endpoints?',
            ].map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void handleAskMentor(prompt)}
                className="px-3 py-1.5 text-xs bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="border border-slate-200 rounded-xl bg-slate-50 p-4 space-y-3 max-h-[420px] overflow-y-auto">
            {wsData.mentorHistory.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                <MessageSquare className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                Ask your first engineering question about &ldquo;{activeProject.title}&rdquo;.
              </div>
            ) : (
              wsData.mentorHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white ml-8'
                      : 'bg-white border border-slate-200 text-slate-800 mr-8'
                  }`}
                >
                  <div className="font-semibold mb-1">
                    {msg.role === 'user' ? 'You' : 'AI Project Mentor'}
                  </div>
                  {msg.content}
                </div>
              ))
            )}
            {mentorLoading && (
              <StageProgressCard
                title="AI Project Mentor is preparing guidance"
                stages={[
                  'Reviewing Project Context',
                  'Analyzing Your Question',
                  'Drafting Step-by-Step Hints',
                ]}
                currentStageIndex={1}
              />
            )}
          </div>

          {mentorError && !mentorLoading && (
            <ActionErrorBanner
              message={mentorError.message}
              quotaType={mentorError.quotaType}
              retryable={mentorError.retryable}
            />
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={mentorInput}
              onChange={(e) => setMentorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAskMentor();
                }
              }}
              placeholder="Paste an error message, ask about a schema decision, or request a hint..."
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="button"
              disabled={mentorLoading || !mentorInput.trim()}
              onClick={() => void handleAskMentor()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </div>
        </section>
      )}

      {/* Tab: Project Submission & Rubric Evaluation */}
      {tab === 'evaluation' && (
        <div className="space-y-6">
          <form
            onSubmit={handleEvaluateProject}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Submit Project Artifacts for Quality Review
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Code is never executed on the main server. Evaluation is static and rubric-based
                against your project requirements.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  GitHub Repository URL
                </label>
                <input
                  type="url"
                  value={submissionForm.githubUrl}
                  onChange={(e) =>
                    setSubmissionForm({ ...submissionForm, githubUrl: e.target.value })
                  }
                  placeholder="https://github.com/username/project-repo"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Live Deployment URL (if deployed)
                </label>
                <input
                  type="url"
                  value={submissionForm.deploymentUrl}
                  onChange={(e) =>
                    setSubmissionForm({ ...submissionForm, deploymentUrl: e.target.value })
                  }
                  placeholder="https://my-project.example.app"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                README & Documentation Summary
              </label>
              <textarea
                rows={3}
                value={submissionForm.readmeText}
                onChange={(e) =>
                  setSubmissionForm({ ...submissionForm, readmeText: e.target.value })
                }
                placeholder="Paste your README setup instructions, architecture summary, and endpoints..."
                className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Key Source Code Files / Architecture Snippets
              </label>
              <textarea
                rows={4}
                value={submissionForm.sourceCodeNotes}
                onChange={(e) =>
                  setSubmissionForm({ ...submissionForm, sourceCodeNotes: e.target.value })
                }
                placeholder="Paste key controller/component code, database schema, or error handling logic for review..."
                className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Test Results & Verification Notes
                </label>
                <textarea
                  rows={3}
                  value={submissionForm.testResultsText}
                  onChange={(e) =>
                    setSubmissionForm({ ...submissionForm, testResultsText: e.target.value })
                  }
                  placeholder="Paste unit/integration test output or manual verification steps..."
                  className="w-full px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Screenshots / UI Walkthrough Description
                </label>
                <textarea
                  rows={3}
                  value={submissionForm.screenshotsNotes}
                  onChange={(e) =>
                    setSubmissionForm({ ...submissionForm, screenshotsNotes: e.target.value })
                  }
                  placeholder="Describe or link screenshots showing key workflows..."
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyAction === 'evaluate-project'}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-60"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>
                  {busyAction === 'evaluate-project'
                    ? 'Evaluating Project...'
                    : 'Run 12-Criteria Quality Evaluation'}
                </span>
              </button>
            </div>
          </form>

          {stageProgress?.action === 'evaluate-project' && (
            <StageProgressCard
              title={stageProgress.title}
              stages={stageProgress.stages}
              currentStageIndex={stageProgress.currentStageIndex}
            />
          )}

          {actionErrors['evaluate-project'] && stageProgress?.action !== 'evaluate-project' && (
            <ActionErrorBanner
              message={actionErrors['evaluate-project'].message}
              quotaType={actionErrors['evaluate-project'].quotaType}
              retryable={actionErrors['evaluate-project'].retryable}
            />
          )}

          {evalReport && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950">
                <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold">Execution Verification Notice: </span>
                  {evalReport.executionStatusLabel}
                </div>
              </div>

              <div>
                <h3 className="text-base font-semibold text-slate-900 mb-3">
                  1. AI-Assisted Rubric Review (12 Dimensions)
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Dimension</th>
                        <th className="py-2.5 px-4 font-medium">Rating</th>
                        <th className="py-2.5 px-4 font-medium">Reviewer Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {evalReport.aiAssistedReview.dimensions.map((d, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{d.dimension}</td>
                          <td
                            className={`py-2.5 px-4 font-semibold whitespace-nowrap ${
                              d.rating === 'Strong'
                                ? 'text-emerald-700'
                                : d.rating === 'Adequate'
                                ? 'text-blue-700'
                                : d.rating === 'Needs Work'
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {d.rating}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{d.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-3">
                  <div>
                    <h4 className="font-semibold text-slate-900 text-sm mb-1">Strengths</h4>
                    <ul className="space-y-1 text-slate-700">
                      {evalReport.aiAssistedReview.strengths.map((s, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 text-sm mb-1">Issues Found</h4>
                    <ul className="space-y-1 text-slate-700">
                      {evalReport.aiAssistedReview.issues.map((item, i) => (
                        <li key={i}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 text-sm mb-1">
                      Missing Requirements
                    </h4>
                    <ul className="space-y-1 text-slate-700">
                      {evalReport.aiAssistedReview.missingRequirements.map((item, i) => (
                        <li key={i}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <h4 className="font-semibold text-slate-900 text-sm mb-1">
                      Suggested Improvements & Next Steps
                    </h4>
                    <ul className="space-y-1 text-slate-700 mb-2">
                      {evalReport.aiAssistedReview.suggestedImprovements.map((item, i) => (
                        <li key={i}>· {item}</li>
                      ))}
                    </ul>
                    <ol className="space-y-1 text-slate-700">
                      {evalReport.aiAssistedReview.nextSteps.map((step, i) => (
                        <li key={i}>
                          {i + 1}. {step}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="pt-2 border-t border-slate-200">
                    <h4 className="font-semibold text-slate-900 text-sm mb-1">
                      2. Automated Test Results Status
                    </h4>
                    <p className="text-slate-700 font-medium">
                      {evalReport.automatedTestsSummary.status}
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {evalReport.automatedTestsSummary.reportedResults}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200">
                    <h4 className="font-semibold text-slate-900 text-sm mb-1">
                      3. Human Peer / Mentor Review Checklist
                    </h4>
                    <ul className="space-y-1 text-slate-700">
                      {(evalReport.humanReviewChecklist ?? []).map((item, i) => (
                        <li key={i}>[ ] {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-600">
                  Ready to highlight this evaluated project on your resume and defend it in interviews?
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSection('resume-builder')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap"
                  >
                    <span>Continue: Enhance Resume</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('interview-prep')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <span>Practice Interviews</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
