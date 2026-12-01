import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Code2,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import { ASSESSMENT_SECTION_META, SKILL_STATUS_META, canonicalizeSkillName } from '../lib/skillStatus';
import type {
  AssessmentQuestionClient,
  AssessmentResponseItem,
  SkillAssessmentAttemptRecord,
} from '../types';

function isQuestionAnswered(
  q: AssessmentQuestionClient,
  resp: AssessmentResponseItem | undefined
): boolean {
  if (!resp) return false;
  if (q.section === 'mcq') {
    return (
      typeof resp.selectedOptionIndex === 'number' &&
      Number.isInteger(resp.selectedOptionIndex) &&
      resp.selectedOptionIndex >= 0 &&
      resp.selectedOptionIndex <= 3
    );
  }
  return Boolean(resp.textAnswer && resp.textAnswer.trim().length > 0);
}

function getSectionWeightLabel(section: AssessmentQuestionClient['section']): string {
  const meta = ASSESSMENT_SECTION_META[section];
  return `${meta.label} · ${meta.weightPercent}% weight`;
}

export function AssessmentView() {
  const {
    workspace,
    activeAssessmentSkill,
    setActiveAssessmentSkill,
    activeAttemptId,
    setActiveAttemptId,
    startSkillAssessment,
    retakeSkillAssessment,
    saveAssessmentResponse,
    submitAndEvaluateAssessment,
    retryAssessmentEvaluation,
    setActiveTrainingSkill,
    setActiveSection,
    busyAction,
    stageProgress,
    actionErrors,
  } = useApp();

  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showQuestionBreakdown, setShowQuestionBreakdown] = useState(false);
  const [customSkillInput, setCustomSkillInput] = useState('');

  const attempts = useMemo(() => workspace?.assessmentAttempts ?? [], [workspace?.assessmentAttempts]);

  const currentAttempt: SkillAssessmentAttemptRecord | null = useMemo(() => {
    if (activeAttemptId) {
      const byId = attempts.find((a) => a.attemptId === activeAttemptId);
      if (byId) return byId;
    }
    if (activeAssessmentSkill) {
      const clean = canonicalizeSkillName(activeAssessmentSkill).toLowerCase();
      const matching = attempts
        .filter((a) => canonicalizeSkillName(a.skillName).toLowerCase() === clean)
        .sort((a, b) => b.attemptNumber - a.attemptNumber);
      return (
        matching.find((a) => a.status === 'in_progress') ??
        matching.find((a) => a.status === 'submitted_pending_evaluation') ??
        matching[0] ??
        null
      );
    }
    return null;
  }, [activeAssessmentSkill, activeAttemptId, attempts]);

  useEffect(() => {
    setCurrentQuestionIdx(0);
    setShowSubmitModal(false);
    setShowQuestionBreakdown(false);
  }, [currentAttempt?.attemptId]);

  if (!workspace) return null;

  const isGenerating = busyAction === 'generate-assessment';
  const isEvaluating = busyAction === 'evaluate-assessment';
  const genError = actionErrors['generate-assessment'];
  const evalError = actionErrors['evaluate-assessment'];

  // 1. Loading / Generating 20-question assessment state
  if (isGenerating) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {activeAssessmentSkill || 'Skill'} Practical Assessment
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Preparing your 20-question exam across MCQ, Logical Thinking, Debugging, and Coding.
          </p>
        </div>
        <StageProgressCard
          title={
            stageProgress?.action === 'generate-assessment'
              ? stageProgress.title
              : 'Generating 20-question assessment'
          }
          stages={
            stageProgress?.action === 'generate-assessment'
              ? stageProgress.stages
              : ['Designing MCQ & Logic Checks', 'Building Debugging & Coding Tasks', 'Securing Answer Key']
          }
          currentStageIndex={
            stageProgress?.action === 'generate-assessment' ? stageProgress.currentStageIndex : 1
          }
        />
      </div>
    );
  }

  // 2. Generation failed state before attempt exists
  if (genError && !currentAttempt) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-900">
            {activeAssessmentSkill || 'Skill'} Practical Assessment
          </h1>
          <button
            type="button"
            onClick={() => setActiveSection('skill-gaps')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Skill Gaps</span>
          </button>
        </div>
        <ActionErrorBanner
          message={genError.message}
          quotaType={genError.quotaType}
          retryable={genError.retryable}
          onRetry={
            activeAssessmentSkill
              ? () => void retakeSkillAssessment(activeAssessmentSkill)
              : undefined
          }
        />
      </div>
    );
  }

  // 3. No active attempt selected -> Skill Assessment Launcher / History Hub
  if (!currentAttempt) {
    const skillList = workspace.skillGaps;
    const latestBySkill = new Map<string, SkillAssessmentAttemptRecord>();
    for (const att of attempts) {
      const key = canonicalizeSkillName(att.skillName).toLowerCase();
      const prev = latestBySkill.get(key);
      if (!prev || att.attemptNumber > prev.attemptNumber) {
        latestBySkill.set(key, att);
      }
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Practical Skill Assessment Center</h1>
            <p className="text-sm text-slate-600 mt-1">
              Verify skills directly through a structured 20-question exam (10 MCQ · 5 Logical
              Thinking · 3 Debugging · 2 Coding). Only passing scores (&ge; 60%) mark a skill
              Practically Assessed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection('skill-gaps')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 self-start"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View Skill Gap Matrix</span>
          </button>
        </div>

        {/* Custom Skill Quick Start */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Assess Any Technical Skill Directly
            </label>
            <input
              type="text"
              value={customSkillInput}
              onChange={(e) => setCustomSkillInput(e.target.value)}
              placeholder="e.g., Java, SQL, React, Python, Docker, REST APIs..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <button
            type="button"
            disabled={!customSkillInput.trim()}
            onClick={() => {
              const name = customSkillInput.trim();
              setCustomSkillInput('');
              void startSkillAssessment(name);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Start 20-Question Assessment</span>
          </button>
        </section>

        {/* Tracked Skills Assessment Queue */}
        {skillList.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            <div className="px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Your Target &amp; Resume Skills ({skillList.length})
              </h2>
            </div>
            {skillList.map((skill) => {
              const latest = latestBySkill.get(
                canonicalizeSkillName(skill.name).toLowerCase()
              );
              const meta = SKILL_STATUS_META[skill.status];
              return (
                <div
                  key={skill.skillId}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{skill.name}</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${meta.badgeStyle}`}
                      >
                        {meta.label}
                      </span>
                      {skill.assessedLevel !== 'Not Assessed' && (
                        <span className="text-xs text-slate-600 tabular-nums">
                          {skill.assessedLevel} ({skill.assessmentScore}%)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Resume: {skill.resumeMentioned ? 'Listed' : 'Not listed'} · Project:{' '}
                      {skill.projectEvidence ? 'Supporting project context' : 'None recorded'}
                      {latest ? ` · Latest Attempt #${latest.attemptNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {latest && latest.status === 'evaluated' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAssessmentSkill(skill.name);
                          setActiveAttemptId(latest.attemptId);
                        }}
                        className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        View Result
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (latest && latest.status === 'evaluated') {
                          void retakeSkillAssessment(skill.name);
                        } else {
                          void startSkillAssessment(
                            skill.name,
                            workspace.profile.experienceLevel,
                            skill.learningNeeds
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>
                        {latest?.status === 'in_progress'
                          ? 'Continue Assessment'
                          : latest?.status === 'submitted_pending_evaluation'
                          ? 'Complete Evaluation'
                          : latest?.status === 'evaluated'
                          ? 'Retake Assessment'
                          : 'Start Assessment'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Recent Attempts History (including custom skills) */}
        {attempts.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            <div className="px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                All Assessment Attempts ({attempts.length})
              </h2>
            </div>
            {attempts.map((att) => (
              <div
                key={att.attemptId}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-slate-900 text-sm">
                    {att.skillName} — Attempt #{att.attemptNumber}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    Status:{' '}
                    {att.status === 'evaluated'
                      ? `Evaluated (${att.finalScore ?? 0}% · ${att.assessedLevel})`
                      : att.status === 'submitted_pending_evaluation'
                      ? 'Submitted — Pending Evaluation'
                      : `In Progress (${att.questions.filter((q) => isQuestionAnswered(q, att.responses[q.id])).length}/20 answered)`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveAssessmentSkill(att.skillName);
                    setActiveAttemptId(att.attemptId);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 self-start sm:self-center"
                >
                  <span>
                    {att.status === 'in_progress'
                      ? 'Resume'
                      : att.status === 'submitted_pending_evaluation'
                      ? 'Retry Evaluation'
                      : 'Open Report'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    );
  }

  // 4. ACTIVE IN-PROGRESS ASSESSMENT MODE (Distraction-Free; NO Tutorials/Hints/Answers/Scores)
  if (currentAttempt.status === 'in_progress') {
    const questions = currentAttempt.questions;
    const clampedIdx = Math.max(0, Math.min(currentQuestionIdx, questions.length - 1));
    const q = questions[clampedIdx];
    const currentResponse = currentAttempt.responses[q.id];

    const answeredCount = questions.filter((item) =>
      isQuestionAnswered(item, currentAttempt.responses[item.id])
    ).length;
    const unansweredQuestions = questions.filter(
      (item) => !isQuestionAnswered(item, currentAttempt.responses[item.id])
    );
    const progressPercent = Math.round((answeredCount / questions.length) * 100);

    return (
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Focused Exam Header */}
        <header className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                {getSectionWeightLabel(q.section)} · {q.difficulty}
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                {currentAttempt.skillName} Practical Assessment
              </h1>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-center">
              <span className="text-sm font-semibold text-slate-900 tabular-nums">
                Question {q.index}/{questions.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveAttemptId(null);
                  setActiveAssessmentSkill(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Save &amp; Exit
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>
                Progress: {answeredCount} of {questions.length} answered ({progressPercent}%)
              </span>
              <span>Attempt #{currentAttempt.attemptNumber} · Responses auto-saved</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-700 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Question Workspace (Left / Primary) */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">Question {q.index}</span>
                <span>{q.sectionLabel}</span>
              </div>
              <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed whitespace-pre-line">
                {q.prompt}
              </p>
            </div>

            {q.codeSnippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-slate-700 inline-flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Code Snippet</span>
                  </span>
                  {q.language && <span className="font-mono">{q.language}</span>}
                </div>
                <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{q.codeSnippet}</code>
                </pre>
              </div>
            )}

            {q.section === 'coding' && (
              <div className="space-y-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                {q.inputOutputSpec && (
                  <div>
                    <span className="font-semibold text-slate-900">Input / Output Specification: </span>
                    <span className="text-slate-700">{q.inputOutputSpec}</span>
                  </div>
                )}
                {q.constraints && (
                  <div>
                    <span className="font-semibold text-slate-900">Constraints: </span>
                    <span className="text-slate-700 font-mono">{q.constraints}</span>
                  </div>
                )}
                {q.sampleTestCases && q.sampleTestCases.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="font-semibold text-slate-900">Sample Test Cases</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.sampleTestCases.map((tc, tcIdx) => (
                        <div
                          key={tcIdx}
                          className="p-2.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] space-y-1"
                        >
                          <div className="font-sans font-semibold text-slate-600">
                            Case {tcIdx + 1} · {tc.isEdgeCase ? 'Edge Case' : 'Normal Case'}
                          </div>
                          <div>
                            <span className="text-slate-500">In: </span>
                            <span className="text-slate-900">{tc.input}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Out: </span>
                            <span className="text-slate-900">{tc.expectedOutput}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Answer Input */}
            {q.section === 'mcq' && q.options ? (
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-600">Select one answer:</div>
                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = currentResponse?.selectedOptionIndex === optIdx;
                    const letter = String.fromCharCode(65 + optIdx);
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          saveAssessmentResponse(currentAttempt.attemptId, q.id, {
                            questionId: q.id,
                            selectedOptionIndex: optIdx,
                          })
                        }
                        className={`w-full text-left px-4 py-3 rounded-lg border text-sm flex items-start gap-3 transition-colors ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-semibold shrink-0 ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="leading-relaxed">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  {q.section === 'logical_thinking'
                    ? 'Your Logical Reasoning & Output Explanation'
                    : q.section === 'debugging'
                    ? 'Identify the Root Bug & Provide the Corrected Fix'
                    : `Write Your ${q.language || currentAttempt.skillName} Implementation`}
                </label>
                <textarea
                  rows={q.section === 'coding' ? 11 : 7}
                  value={currentResponse?.textAnswer ?? ''}
                  onChange={(e) =>
                    saveAssessmentResponse(currentAttempt.attemptId, q.id, {
                      questionId: q.id,
                      textAnswer: e.target.value,
                    })
                  }
                  placeholder={
                    q.section === 'logical_thinking'
                      ? 'Trace the logic step by step and state the exact output or behavior...'
                      : q.section === 'debugging'
                      ? '1. State the exact bug and why it occurs.\n2. Provide the corrected code or fix.'
                      : 'Write clean, complete code handling both normal and edge cases...'
                  }
                  className="w-full px-3.5 py-3 text-xs sm:text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 leading-relaxed"
                />
              </div>
            )}

            {/* Navigation Controls */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={clampedIdx === 0}
                onClick={() => setCurrentQuestionIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-2">
                {clampedIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentQuestionIdx((i) => Math.min(questions.length - 1, i + 1))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Assessment</span>
                </button>
              </div>
            </div>
          </section>

          {/* Question Navigator Sidebar (Right) */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Question Navigator</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Jump to any question. All 20 must be answered before final evaluation.
              </p>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((item, idx) => {
                const isCurrent = idx === clampedIdx;
                const answered = isQuestionAnswered(item, currentAttempt.responses[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentQuestionIdx(idx)}
                    aria-label={`Question ${item.index} (${answered ? 'Answered' : 'Unanswered'})`}
                    className={`h-9 rounded-lg text-xs font-semibold tabular-nums border transition-colors ${
                      isCurrent
                        ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-blue-600/30'
                        : answered
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {item.index}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-200 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-slate-900 inline-block" />
                <span>Current Question</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400 inline-block" />
                <span>Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-white border border-slate-300 inline-block" />
                <span>Unanswered ({unansweredQuestions.length})</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
              <div>Section A (Q1–Q10): MCQ · 20%</div>
              <div>Section B (Q11–Q15): Logical Thinking · 30%</div>
              <div>Section C (Q16–Q18): Debugging · 30%</div>
              <div>Section D (Q19–Q20): Coding · 20%</div>
            </div>
          </aside>
        </div>

        {/* Pre-Submit Confirmation Modal */}
        {showSubmitModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900">Ready to Submit Assessment?</h3>
              <p className="text-sm text-slate-700 leading-relaxed tabular-nums">
                You have answered {answeredCount} out of {questions.length} questions. Are you ready
                to submit your assessment?
              </p>

              {unansweredQuestions.length > 0 ? (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="font-semibold">
                    All 20 questions must be answered before final submission.
                  </div>
                  <div>
                    Unanswered question(s):{' '}
                    {unansweredQuestions.map((uq) => `Q${uq.index}`).join(', ')}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentQuestionIdx(unansweredQuestions[0].index - 1);
                      setShowSubmitModal(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-900 text-white rounded-md font-medium hover:bg-amber-800"
                  >
                    <span>Jump to Q{unansweredQuestions[0].index}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Once submitted, your 20 responses are locked and evaluated together to assign your
                  final score, assessed skill level, and targeted learning plan.
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
                >
                  Continue Editing
                </button>
                <button
                  type="button"
                  disabled={unansweredQuestions.length > 0 || isEvaluating}
                  onClick={() => {
                    setShowSubmitModal(false);
                    void submitAndEvaluateAssessment(currentAttempt.attemptId);
                  }}
                  className="px-4 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  Confirm &amp; Submit
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 5. SUBMITTED & LOCKED — PENDING EVALUATION OR RETRY STATE
  if (currentAttempt.status === 'submitted_pending_evaluation') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {currentAttempt.skillName} Practical Assessment
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Attempt #{currentAttempt.attemptNumber} · All 20 responses locked and preserved.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveAttemptId(null);
              setActiveAssessmentSkill(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Assessment Hub</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 flex items-center gap-3 text-xs text-slate-800">
          <Lock className="w-4 h-4 text-slate-700 shrink-0" />
          <span>
            Submission locked ({currentAttempt.submittedAtIso ? 'timestamp recorded' : 'saved'}).
            Your answers are preserved and cannot be altered while evaluation completes.
          </span>
        </div>

        {isEvaluating && (
          <StageProgressCard
            title={
              stageProgress?.action === 'evaluate-assessment'
                ? stageProgress.title
                : 'Evaluating your 20 responses'
            }
            stages={
              stageProgress?.action === 'evaluate-assessment'
                ? stageProgress.stages
                : [
                    'Locking Submitted Responses',
                    'Grading MCQ, Logic, Debugging & Coding',
                    'Generating Level & Targeted Learning Plan',
                  ]
            }
            currentStageIndex={
              stageProgress?.action === 'evaluate-assessment' ? stageProgress.currentStageIndex : 1
            }
          />
        )}

        {!isEvaluating && (
          <div className="space-y-4">
            {evalError ? (
              <ActionErrorBanner
                message={evalError.message}
                quotaType={evalError.quotaType}
                retryable={evalError.retryable}
                preservedNote="All 20 of your responses are safely saved and locked."
                onRetry={() => void retryAssessmentEvaluation(currentAttempt.attemptId)}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="text-sm font-semibold text-slate-900">
                  Evaluation Pending Completion
                </div>
                <p className="text-xs text-slate-600">
                  Your 20 responses have been submitted and locked, and this skill remains unverified
                  until AI grading finishes. Click below to complete evaluation now.
                </p>
                <button
                  type="button"
                  onClick={() => void retryAssessmentEvaluation(currentAttempt.attemptId)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Evaluation</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // 6. EVALUATED RESULTS & TARGETED LEARNING MODE
  const cleanSkill = canonicalizeSkillName(currentAttempt.skillName);
  const matchedSkillGap = workspace.skillGaps.find(
    (g) => canonicalizeSkillName(g.name).toLowerCase() === cleanSkill.toLowerCase()
  );
  const skillAttemptsHistory = attempts
    .filter((a) => canonicalizeSkillName(a.skillName).toLowerCase() === cleanSkill.toLowerCase())
    .sort((a, b) => b.attemptNumber - a.attemptNumber);

  const passed = currentAttempt.recommendedStatus === 'practically_assessed';
  const sectionScores = currentAttempt.sectionScores ?? {
    mcq: 0,
    logicalThinking: 0,
    debugging: 0,
    coding: 0,
  };
  const finalScore = currentAttempt.finalScore ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Attempt #{currentAttempt.attemptNumber}</span>
            <span>·</span>
            <span
              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                passed
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {passed ? 'Practically Assessed' : 'Needs Improvement'}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {currentAttempt.skillName} Assessment Results
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => {
              setActiveAttemptId(null);
              setActiveAssessmentSkill(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Assessments</span>
          </button>
          <button
            type="button"
            onClick={() => void retakeSkillAssessment(currentAttempt.skillName)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retake Assessment (20 Fresh Questions)</span>
          </button>
        </div>
      </div>

      {/* Primary Score & Level Banner */}
      <section
        className={`rounded-xl border p-6 space-y-4 ${
          passed ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/70 border-amber-200'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {passed ? (
              <ShieldCheck className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-7 h-7 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Assessed Skill Level
              </div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {currentAttempt.assessedLevel || 'Evaluated'}
              </div>
              <p className="text-xs text-slate-700 mt-1">
                {passed
                  ? `You scored ${finalScore}% (passing threshold >= 60%), earning Practically Assessed status for ${currentAttempt.skillName}.`
                  : `You scored ${finalScore}% (60% required for Practically Assessed status). Review your section breakdown and targeted learning plan below before retaking.`}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 text-center shrink-0">
            <div className="text-[11px] font-medium text-slate-500 uppercase">Weighted Score</div>
            <div className="text-3xl font-bold text-slate-900 tabular-nums">{finalScore}%</div>
          </div>
        </div>

        {/* Separated Evidence Display */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200/80">
          <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
            <div className="font-semibold text-slate-700 uppercase tracking-wide text-[10px]">
              Resume Evidence
            </div>
            <p className="text-slate-700">
              {matchedSkillGap?.resumeMentioned
                ? matchedSkillGap.resumeEvidenceNote ||
                  `Available — listed on resume (${cleanSkill}).`
                : 'Not Listed on Resume'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
            <div className="font-semibold text-blue-800 uppercase tracking-wide text-[10px]">
              Project Evidence
            </div>
            <p className="text-slate-700">
              {matchedSkillGap?.projectEvidence
                ? matchedSkillGap.projectEvidenceNote || 'Available — supporting project context.'
                : 'None Recorded'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
            <div className="font-semibold text-emerald-800 uppercase tracking-wide text-[10px]">
              Practical Assessment Result
            </div>
            <p className="text-slate-800 tabular-nums">
              {passed ? 'Practically Assessed' : 'Needs Improvement'} · {finalScore}% (Attempt #
              {currentAttempt.attemptNumber})
            </p>
          </div>
        </div>
      </section>

      {/* Weighted Section Breakdown */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Weighted Section Performance Breakdown
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Formula: 20% MCQ + 30% Logical + 30% Debugging + 20% Coding
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Section A — MCQ', weight: '20% weight · 10 Q', score: sectionScores.mcq },
            {
              label: 'Section B — Logical',
              weight: '30% weight · 5 Q',
              score: sectionScores.logicalThinking,
            },
            {
              label: 'Section C — Debugging',
              weight: '30% weight · 3 Q',
              score: sectionScores.debugging,
            },
            { label: 'Section D — Coding', weight: '20% weight · 2 Q', score: sectionScores.coding },
          ].map((sec) => (
            <div key={sec.label} className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
              <div className="text-xs font-semibold text-slate-900">{sec.label}</div>
              <div className="text-[11px] text-slate-500">{sec.weight}</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{sec.score}%</div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full ${sec.score >= 60 ? 'bg-emerald-600' : 'bg-amber-600'}`}
                  style={{ width: `${sec.score}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {currentAttempt.evaluationMethodNote && (
          <p className="text-xs text-slate-500 pt-1">{currentAttempt.evaluationMethodNote}</p>
        )}
      </section>

      {/* Strengths, Areas for Improvement & Next Steps */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Strengths Observed</h3>
          <ul className="space-y-1.5 text-xs text-slate-700">
            {(currentAttempt.strengths ?? []).map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Areas for Improvement</h3>
          <ul className="space-y-1.5 text-xs text-slate-700">
            {(currentAttempt.areasForImprovement ?? []).map((item, i) => (
              <li key={i}>· {item}</li>
            ))}
          </ul>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">Recommended Next Steps</h3>
          <ul className="space-y-1.5 text-xs text-slate-700">
            {(currentAttempt.recommendedNextSteps ?? []).map((item, i) => (
              <li key={i}>
                {i + 1}. {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Post-Result Targeted Learning Plan */}
      {(currentAttempt.targetedLearningPlan?.length ?? 0) > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Targeted Learning Recommendations
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Focused exclusively on sections that need reinforcement based on your performance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTrainingSkill(currentAttempt.skillName);
                setActiveSection('learning');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 whitespace-nowrap self-start"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Open Learning &amp; Training</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {currentAttempt.targetedLearningPlan!.map((plan, idx) => (
              <div
                key={`${plan.section}_${idx}`}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 text-sm">{plan.sectionLabel}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-medium border tabular-nums ${
                      plan.priority === 'High'
                        ? 'bg-amber-50 text-amber-900 border-amber-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200'
                    }`}
                  >
                    {plan.priority} Priority · {plan.scorePercent}%
                  </span>
                </div>
                {plan.focusAreas.length > 0 && (
                  <div>
                    <span className="font-semibold text-slate-800">Focus Areas: </span>
                    <span className="text-slate-700">{plan.focusAreas.join(' · ')}</span>
                  </div>
                )}
                {plan.recommendedActions.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-800 mb-1">Recommended Actions</div>
                    <ul className="space-y-1 text-slate-700">
                      {plan.recommendedActions.map((act, aIdx) => (
                        <li key={aIdx}>· {act}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {plan.practiceTasks.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-800 mb-1">Practice Tasks</div>
                    <ul className="space-y-1 text-slate-700">
                      {plan.practiceTasks.map((task, tIdx) => (
                        <li key={tIdx}>· {task}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {plan.suggestedProjectIdea && (
                  <div className="pt-1 border-t border-slate-200 text-slate-700">
                    <span className="font-semibold text-slate-800">Mini-Project Idea: </span>
                    {plan.suggestedProjectIdea}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Question-by-Question Outcome Breakdown */}
      {(currentAttempt.questionOutcomes?.length ?? 0) > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowQuestionBreakdown((p) => !p)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Question-by-Question Evaluation ({currentAttempt.questionOutcomes!.length} items)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect your submitted answers and rubric feedback for each question.
              </p>
            </div>
            {showQuestionBreakdown ? (
              <ChevronUp className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-600" />
            )}
          </button>

          {showQuestionBreakdown && (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {currentAttempt.questions.map((q) => {
                const outcome = currentAttempt.questionOutcomes?.find((o) => o.questionId === q.id);
                const resp = currentAttempt.responses[q.id];
                const scorePct = outcome?.scorePercent ?? 0;
                return (
                  <div key={q.id} className="p-5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Q{q.index}. {q.sectionLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border font-semibold tabular-nums ${
                          scorePct >= 60
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}
                      >
                        Score: {scorePct}%
                      </span>
                    </div>
                    <p className="text-slate-800">{q.prompt}</p>
                    <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-slate-700">
                      <span className="font-semibold">Your Answer: </span>
                      {q.section === 'mcq' && q.options
                        ? typeof resp?.selectedOptionIndex === 'number'
                          ? q.options[resp.selectedOptionIndex] ?? 'No option selected'
                          : 'No option selected'
                        : resp?.textAnswer || 'No response recorded'}
                    </div>
                    {outcome?.feedback && (
                      <div className="text-slate-700">
                        <span className="font-semibold text-slate-900">Rubric Feedback: </span>
                        {outcome.feedback}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Attempt History */}
      {skillAttemptsHistory.length > 1 && (
        <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              {currentAttempt.skillName} Attempt History ({skillAttemptsHistory.length})
            </h2>
          </div>
          {skillAttemptsHistory.map((att) => (
            <div
              key={att.attemptId}
              className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-semibold text-slate-900">Attempt #{att.attemptNumber}</span>
                <span className="text-slate-500 ml-2 tabular-nums">
                  {att.status === 'evaluated'
                    ? `${att.finalScore ?? 0}% · ${att.assessedLevel}`
                    : att.status}
                </span>
              </div>
              <button
                type="button"
                disabled={att.attemptId === currentAttempt.attemptId}
                onClick={() => setActiveAttemptId(att.attemptId)}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50 self-start sm:self-center"
              >
                {att.attemptId === currentAttempt.attemptId ? 'Viewing' : 'View Attempt'}
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
