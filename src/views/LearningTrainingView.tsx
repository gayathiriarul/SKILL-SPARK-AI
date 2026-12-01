import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Play,
  Send,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import { SKILL_STATUS_META, canonicalizeSkillName } from '../lib/skillStatus';
import type { AssessedSkillLevel, ExperienceLevel, TrainingModuleRecord } from '../types';

export function LearningTrainingView() {
  const {
    workspace,
    activeTrainingSkill,
    setActiveTrainingSkill,
    generateOrOpenTraining,
    startSkillAssessment,
    retakeSkillAssessment,
    saveTrainingModuleState,
    evaluateTrainingAssessment,
    busyAction,
    stageProgress,
    actionErrors,
    setActiveSection,
  } = useApp();

  const [selectedSkill, setSelectedSkill] = useState('');
  const [difficulty, setDifficulty] = useState<ExperienceLevel>('Beginner');
  const [currentModule, setCurrentModule] = useState<TrainingModuleRecord | null>(null);
  const [visibleHints, setVisibleHints] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [practicalSubmission, setPracticalSubmission] = useState('');
  const [evalResult, setEvalResult] = useState<{
    passed: boolean;
    overallScore: number;
    feedbackSummary: string;
    strengths: string[];
    mistakesOrGaps: string[];
    revisionGuidance: string;
    assessedLevel?: AssessedSkillLevel;
  } | null>(null);

  useEffect(() => {
    if (!workspace) return;
    setDifficulty(workspace.profile.experienceLevel);
    const defaultSkill =
      activeTrainingSkill ||
      workspace.skillGaps.find((g) => g.status !== 'practically_assessed')?.name ||
      workspace.skillGaps[0]?.name ||
      'REST APIs & HTTP Fundamentals';
    setSelectedSkill(defaultSkill);

    const existing =
      workspace.trainingModules.find(
        (m) =>
          m.skillName.toLowerCase() === defaultSkill.toLowerCase() &&
          m.difficulty === workspace.profile.experienceLevel
      ) ??
      workspace.trainingModules.find(
        (m) => m.skillName.toLowerCase() === defaultSkill.toLowerCase()
      );
    if (existing) {
      setCurrentModule(existing);
    }
  }, [activeTrainingSkill, workspace]);

  if (!workspace) return null;

  const prioritySkillOptions = workspace.skillGaps
    .filter((g) => g.isPriority)
    .map((g) => g.name);
  const secondarySkillOptions = workspace.skillGaps
    .filter((g) => !g.isPriority)
    .map((g) => g.name);
  const fallbackSkillOptions = [
    'REST APIs & HTTP Fundamentals',
    'SQL & Relational Modeling',
    'TypeScript Fundamentals',
    'Automated Unit Testing',
  ];

  const syncCachedModule = (nextSkill: string, nextDifficulty: ExperienceLevel) => {
    const cached = workspace.trainingModules.find(
      (m) =>
        m.skillName.toLowerCase() === nextSkill.toLowerCase() &&
        m.difficulty === nextDifficulty
    );
    if (cached) {
      setCurrentModule(cached);
      setActiveTrainingSkill(nextSkill);
      setEvalResult(null);
      setQuizSubmitted(false);
      setQuizAnswers({});
    }
  };

  const handleLoadModule = async (skillOverride?: string, difficultyOverride?: ExperienceLevel) => {
    const targetSkill = skillOverride ?? selectedSkill;
    const targetDifficulty = difficultyOverride ?? difficulty;
    if (!targetSkill) return;
    setEvalResult(null);
    setQuizSubmitted(false);
    setQuizAnswers({});
    const gap = workspace.skillGaps.find(
      (g) => g.name.toLowerCase() === targetSkill.toLowerCase()
    );
    const mod = await generateOrOpenTraining(targetSkill, targetDifficulty, gap?.learningNeeds ?? '');
    if (mod) {
      setCurrentModule(mod);
    }
  };

  const toggleExerciseComplete = async (exerciseId: string) => {
    if (!currentModule) return;
    const exists = currentModule.completedExercises.includes(exerciseId);
    const updated: TrainingModuleRecord = {
      ...currentModule,
      completedExercises: exists
        ? currentModule.completedExercises.filter((id) => id !== exerciseId)
        : [...currentModule.completedExercises, exerciseId],
    };
    setCurrentModule(updated);
    await saveTrainingModuleState(updated);
  };

  const toggleLessonMark = async (lessonTag: string) => {
    if (!currentModule) return;
    const exists = currentModule.completedLessons.includes(lessonTag);
    const updated: TrainingModuleRecord = {
      ...currentModule,
      completedLessons: exists
        ? currentModule.completedLessons.filter((id) => id !== lessonTag)
        : [...currentModule.completedLessons, lessonTag],
    };
    setCurrentModule(updated);
    await saveTrainingModuleState(updated);
  };

  const quizQuestions = currentModule?.moduleContent.knowledgeAssessment ?? [];
  const correctQuizCount = quizQuestions.filter(
    (q) => quizAnswers[q.id] === q.correctIndex
  ).length;
  const quizScorePercent =
    quizQuestions.length > 0 ? Math.round((correctQuizCount / quizQuestions.length) * 100) : 0;

  const handleSubmitAssessment = async () => {
    if (!currentModule) return;
    setQuizSubmitted(true);
    if (practicalSubmission.trim().length < 30) {
      return;
    }
    const result = await evaluateTrainingAssessment({
      module: currentModule,
      quizScorePercent,
      studentSubmission: practicalSubmission.trim(),
    });
    setEvalResult(result);
  };

  const content = currentModule?.moduleContent;
  const activeStage =
    stageProgress?.action === 'generate-training' || stageProgress?.action === 'evaluate-training'
      ? stageProgress
      : null;
  const activeError = actionErrors['generate-training'] ?? actionErrors['evaluate-training'];

  const matchedSkillGap = currentModule
    ? workspace.skillGaps.find(
        (g) => g.name.toLowerCase() === currentModule.skillName.toLowerCase()
      )
    : undefined;
  const currentSkillStatusMeta = matchedSkillGap
    ? SKILL_STATUS_META[matchedSkillGap.status]
    : null;

  const latestEvaluatedAttempt = (workspace.assessmentAttempts ?? [])
    .filter(
      (a) =>
        canonicalizeSkillName(a.skillName).toLowerCase() ===
          canonicalizeSkillName(selectedSkill).toLowerCase() && a.status === 'evaluated'
    )
    .sort((a, b) => b.attemptNumber - a.attemptNumber)[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Personalized AI Learning & Practical Assessment
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Understand the concept, study code examples, solve exercises with optional hints, and pass
          both the concept check and practical assessment to earn Practically Assessed status and an
          assessed skill level.
        </p>
      </div>

      {/* Topic Selector */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end gap-4">
        <div className="flex-1">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Select Skill Topic
          </label>
          <select
            value={selectedSkill}
            onChange={(e) => {
              const nextSkill = e.target.value;
              setSelectedSkill(nextSkill);
              syncCachedModule(nextSkill, difficulty);
            }}
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {workspace.skillGaps.length > 0 ? (
              <>
                {prioritySkillOptions.length > 0 && (
                  <optgroup label="Priority Assessment Skills (Top 5)">
                    {prioritySkillOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {secondarySkillOptions.length > 0 && (
                  <optgroup label="Other Extracted & Secondary Skills">
                    {secondarySkillOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </>
            ) : (
              fallbackSkillOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Difficulty Track
          </label>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Beginner', 'Intermediate', 'Advanced'] as ExperienceLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setDifficulty(lvl);
                  syncCachedModule(selectedSkill, lvl);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  difficulty === lvl ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLoadModule()}
          disabled={busyAction === 'generate-training'}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          <span>
            {busyAction === 'generate-training'
              ? 'Preparing Module...'
              : currentModule?.skillName.toLowerCase() === selectedSkill.toLowerCase() &&
                currentModule?.difficulty === difficulty
              ? 'Module Loaded'
              : 'Open Training Module'}
          </span>
        </button>
      </section>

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

      {latestEvaluatedAttempt && (latestEvaluatedAttempt.targetedLearningPlan?.length ?? 0) > 0 && (
        <section className="bg-blue-50/70 border border-blue-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                Targeted Learning From Assessment Attempt #{latestEvaluatedAttempt.attemptNumber} (
                {latestEvaluatedAttempt.finalScore ?? 0}% · {latestEvaluatedAttempt.assessedLevel})
              </div>
              <p className="text-xs text-slate-700 mt-0.5">
                Prioritize these weak-section topics before retaking your 20-question assessment.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction === 'generate-assessment'}
              onClick={() => void retakeSkillAssessment(selectedSkill)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap self-start"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Retake 20-Question Assessment</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {latestEvaluatedAttempt.targetedLearningPlan!.map((plan, idx) => (
              <div key={idx} className="p-3.5 rounded-lg bg-white border border-blue-200 space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>{plan.sectionLabel}</span>
                  <span className="tabular-nums text-blue-800">{plan.scorePercent}%</span>
                </div>
                {plan.recommendedActions.length > 0 && (
                  <p className="text-slate-700">{plan.recommendedActions.join(' · ')}</p>
                )}
                {plan.practiceTasks.length > 0 && (
                  <p className="text-slate-600">
                    <span className="font-semibold">Practice: </span>
                    {plan.practiceTasks[0]}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {!latestEvaluatedAttempt && selectedSkill && (
        <div className="bg-slate-100 border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-700">
            Ready to verify <span className="font-semibold text-slate-900">{selectedSkill}</span>{' '}
            with a 20-question practical exam (10 MCQ · 5 Logical · 3 Debugging · 2 Coding)?
          </p>
          <button
            type="button"
            disabled={busyAction === 'generate-assessment'}
            onClick={() => void startSkillAssessment(selectedSkill)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap self-start sm:self-center"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Start 20-Question Assessment</span>
          </button>
        </div>
      )}

      {content && currentModule ? (
        <div className="space-y-6">
          {/* Header & Concept */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{currentModule.difficulty} Module</span>
                  {currentSkillStatusMeta && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${currentSkillStatusMeta.badgeStyle}`}
                    >
                      {currentSkillStatusMeta.label}
                    </span>
                  )}
                  {(matchedSkillGap?.assessedLevel &&
                    matchedSkillGap.assessedLevel !== 'Not Assessed') ||
                  currentModule.assessedLevel ? (
                    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                      Level: {matchedSkillGap?.assessedLevel ?? currentModule.assessedLevel}
                    </span>
                  ) : null}
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-1">
                  {currentModule.skillName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void toggleLessonMark('concept_read')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  currentModule.completedLessons.includes('concept_read')
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {currentModule.completedLessons.includes('concept_read')
                  ? 'Concept Studied'
                  : 'Mark Concept Studied'}
              </button>
            </div>

            {matchedSkillGap && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-700 uppercase tracking-wide text-[10px]">
                    Resume Evidence
                  </div>
                  <p className="text-slate-700">
                    {matchedSkillGap.resumeMentioned
                      ? matchedSkillGap.resumeEvidenceNote ||
                        `Listed on resume (${matchedSkillGap.name}).`
                      : 'Not listed on uploaded resume.'}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 space-y-1">
                  <div className="font-semibold text-blue-800 uppercase tracking-wide text-[10px]">
                    Project Evidence
                  </div>
                  <p className="text-slate-700">
                    {matchedSkillGap.projectEvidence
                      ? matchedSkillGap.projectEvidenceNote || 'Supporting project context.'
                      : 'No project usage evidence recorded yet.'}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-700 uppercase tracking-wide text-[10px]">
                    Assessment Result
                  </div>
                  <p className="text-slate-800">
                    {matchedSkillGap.assessmentResultSummary ||
                      SKILL_STATUS_META[matchedSkillGap.status].description}
                  </p>
                </div>
              </div>
            )}

            {matchedSkillGap?.status === 'assessment_completed' && (
              <div className="p-3.5 rounded-lg bg-violet-50 border border-violet-200 text-xs text-violet-900">
                Your assessment submission is recorded and awaiting completed AI evaluation. Click
                &ldquo;Submit for AI Tutor Evaluation&rdquo; below to complete evaluation and assign
                your assessed level.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-slate-900 mb-1">1. Introduction</h3>
                  <p className="text-slate-600 leading-relaxed">{content.introduction}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 mb-1">2. Why This Matters</h3>
                  <p className="text-slate-600 leading-relaxed">{content.whyItMatters}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-slate-900 mb-1">3. Prerequisites</h3>
                  <p className="text-slate-600">{content.prerequisites.join(' · ') || 'None'}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 mb-1">4. Learning Objectives</h3>
                  <ul className="text-slate-600 space-y-1">
                    {content.learningObjectives.map((obj, i) => (
                      <li key={i}>· {obj}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-2">
              <h3 className="text-base font-semibold text-slate-900">5. Concept Explanation</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {content.conceptExplanation}
              </p>
            </div>
          </section>

          {/* Practical & Code Examples */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h3 className="text-base font-semibold text-slate-900">
              6. Practical Examples & Code Walkthroughs
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {content.practicalExamples.map((ex, i) => (
                <div key={i} className="p-4 rounded-lg border border-slate-200 bg-slate-50/70">
                  <div className="text-sm font-semibold text-slate-900 mb-1">{ex.title}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{ex.description}</p>
                </div>
              ))}
            </div>

            {content.codeExamples.map((ce, i) => (
              <div key={i} className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{ce.title}</span>
                  <span className="text-slate-500 font-mono">{ce.language}</span>
                </div>
                <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{ce.code}</code>
                </pre>
                <p className="text-xs text-slate-600">{ce.explanation}</p>
              </div>
            ))}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-slate-200 text-xs">
              <div>
                <h4 className="font-semibold text-slate-900 text-sm mb-2">
                  Step-by-Step Implementation
                </h4>
                <ol className="space-y-1.5 text-slate-700">
                  {content.stepByStepImplementation.map((step, i) => (
                    <li key={i}>
                      {i + 1}. {step}
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 text-sm mb-2">
                  Common Mistakes to Avoid
                </h4>
                <ul className="space-y-1.5 text-slate-700">
                  {content.commonMistakes.map((mistake, i) => (
                    <li key={i}>· {mistake}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Practice Exercises & Mini Challenges */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h3 className="text-base font-semibold text-slate-900">
              7. Practical Exercises & Mini Challenges
            </h3>
            <div className="space-y-3">
              {content.practicalExercises.map((ex) => {
                const done = currentModule.completedExercises.includes(ex.id);
                const showHint = Boolean(visibleHints[ex.id]);
                return (
                  <div key={ex.id} className="p-4 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-semibold text-slate-900">{ex.title}</div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleHints((p) => ({ ...p, [ex.id]: !p[ex.id] }))
                          }
                          className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleExerciseComplete(ex.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
                            done
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          {done ? 'Completed' : 'Mark Complete'}
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{ex.instructions}</p>
                    {showHint && (
                      <div className="p-2.5 rounded-md bg-blue-50 text-xs text-blue-900">
                        Hint: {ex.hint}
                      </div>
                    )}
                  </div>
                );
              })}

              {content.miniChallenges.map((ch) => (
                <div key={ch.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
                  <div className="text-sm font-semibold text-slate-900">Challenge: {ch.title}</div>
                  <p className="text-xs text-slate-700">{ch.prompt}</p>
                  <div className="text-xs text-slate-500">
                    Acceptance Criteria: {ch.acceptanceCriteria.join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Knowledge + Practical Assessment */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                8. Knowledge & Practical Assessment
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Completing reading alone does not mark a skill as Practically Assessed. Pass both the
                concept check and practical submission below to receive an evaluated score and skill
                level.
              </p>
            </div>

            <div className="space-y-4">
              {quizQuestions.map((q, qIdx) => (
                <div key={q.id} className="p-4 rounded-lg border border-slate-200 space-y-2.5">
                  <div className="text-sm font-medium text-slate-900">
                    {qIdx + 1}. {q.question}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = quizAnswers[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className={`text-left px-3 py-2 text-xs rounded-lg border transition-colors ${
                            selected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <div
                      className={`text-xs pt-1 ${
                        quizAnswers[q.id] === q.correctIndex
                          ? 'text-emerald-700'
                          : 'text-amber-800'
                      }`}
                    >
                      {quizAnswers[q.id] === q.correctIndex ? 'Correct: ' : 'Explanation: '}
                      {q.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">
                Practical Assessment Submission
              </h4>
              <p className="text-xs text-slate-700 leading-relaxed">
                {content.practicalAssessment.prompt}
              </p>
              <div className="text-xs text-slate-500">
                Criteria: {content.practicalAssessment.evaluationCriteria.join(' · ')}
              </div>
              <textarea
                rows={6}
                value={practicalSubmission}
                onChange={(e) => setPracticalSubmission(e.target.value)}
                placeholder="Write your code, SQL query, architecture explanation, or step-by-step solution here (minimum 30 characters)..."
                className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500 tabular-nums">
                  Concept Check Score: {quizScorePercent}% ({correctQuizCount}/
                  {quizQuestions.length}) · Recommended Next Topic: {content.recommendedNextTopic}
                </span>
                <button
                  type="button"
                  disabled={
                    busyAction === 'evaluate-training' || practicalSubmission.trim().length < 30
                  }
                  onClick={() => void handleSubmitAssessment()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {busyAction === 'evaluate-training'
                      ? 'Evaluating Submission...'
                      : 'Submit for AI Tutor Evaluation'}
                  </span>
                </button>
              </div>
            </div>

            {evalResult && (
              <div
                className={`p-5 rounded-xl border space-y-3 ${
                  evalResult.passed
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <CheckCircle2
                    className={`w-4 h-4 ${
                      evalResult.passed ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  />
                  <span className="tabular-nums">
                    Tutor Evaluation: {evalResult.overallScore}/100 ·{' '}
                    {evalResult.passed
                      ? `Passed — Practically Assessed (${evalResult.assessedLevel ?? 'Foundational'})`
                      : 'Needs Improvement — Revision Recommended'}
                  </span>
                </div>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {evalResult.feedbackSummary}
                </p>
                {evalResult.strengths.length > 0 && (
                  <div className="text-xs text-slate-800">
                    <span className="font-semibold">Strengths: </span>
                    {evalResult.strengths.join(' · ')}
                  </div>
                )}
                {evalResult.mistakesOrGaps.length > 0 && (
                  <div className="text-xs text-slate-800">
                    <span className="font-semibold">Areas to Fix: </span>
                    {evalResult.mistakesOrGaps.join(' · ')}
                  </div>
                )}
                <div className="text-xs text-slate-800">
                  <span className="font-semibold">Guidance: </span>
                  {evalResult.revisionGuidance}
                </div>
                {evalResult.passed && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    {(() => {
                      const nextSkill =
                        workspace.skillGaps.find(
                          (g) =>
                            g.isPriority &&
                            g.status !== 'practically_assessed' &&
                            g.name.toLowerCase() !== currentModule.skillName.toLowerCase()
                        ) ??
                        workspace.skillGaps.find(
                          (g) =>
                            g.status !== 'practically_assessed' &&
                            g.name.toLowerCase() !== currentModule.skillName.toLowerCase()
                        );
                      return nextSkill ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSkill(nextSkill.name);
                            void handleLoadModule(nextSkill.name, difficulty);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap"
                        >
                          <span>Next Skill: {nextSkill.name}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : null;
                    })()}
                    <button
                      type="button"
                      onClick={() => setActiveSection('projects')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap"
                    >
                      <span>Continue: Real-World Projects</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Select a Skill Above to Generate Your Lesson
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your AI tutor creates a structured lesson, practical exercises with hints, and a
            practical assessment tailored to your target role.
          </p>
        </div>
      )}
    </div>
  );
}
