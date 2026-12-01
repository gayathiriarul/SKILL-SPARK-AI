import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MessageSquareCode,
  RefreshCw,
  Send,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import type { InterviewQuestionItem } from '../types';

export function InterviewPrepView() {
  const {
    workspace,
    generateInterviewPrep,
    submitInterviewPractice,
    busyAction,
    stageProgress,
    actionErrors,
    setActiveSection,
  } = useApp();
  const [categoryFilter, setCategoryFilter] = useState<
    'All' | InterviewQuestionItem['category']
  >('All');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [showGuide, setShowGuide] = useState<Record<string, boolean>>({});

  if (!workspace) return null;

  const prep = workspace.interviewPrep;
  const questions = prep?.prepData.questions ?? [];
  const filtered =
    categoryFilter === 'All'
      ? questions
      : questions.filter((q) => q.category === categoryFilter);

  const handlePracticeSubmit = async (qId: string) => {
    if (answerDraft.trim().length < 20) return;
    await submitInterviewPractice(qId, answerDraft.trim());
    setAnswerDraft('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Role-Specific Interview Preparation
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Questions reflect your target role ({workspace.profile.selectedRoleTitle || 'General'}
            ), your actual projects, and your skill profile.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
          {questions.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveSection('readiness')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap"
            >
              <span>Career Readiness Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void generateInterviewPrep()}
            disabled={busyAction === 'interview-prep'}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-4 h-4 ${busyAction === 'interview-prep' ? 'animate-spin' : ''}`}
            />
            <span>
              {busyAction === 'interview-prep'
                ? 'Preparing Questions...'
                : prep
                ? 'Regenerate Question Set'
                : 'Generate Interview Prep'}
            </span>
          </button>
        </div>
      </div>

      {(stageProgress?.action === 'interview-prep' ||
        stageProgress?.action === 'evaluate-interview') && (
        <StageProgressCard
          title={stageProgress.title}
          stages={stageProgress.stages}
          currentStageIndex={stageProgress.currentStageIndex}
        />
      )}

      {(actionErrors['interview-prep'] || actionErrors['evaluate-interview']) &&
        stageProgress?.action !== 'interview-prep' &&
        stageProgress?.action !== 'evaluate-interview' && (
          <ActionErrorBanner
            message={(actionErrors['interview-prep'] ?? actionErrors['evaluate-interview']).message}
            quotaType={
              (actionErrors['interview-prep'] ?? actionErrors['evaluate-interview']).quotaType
            }
            retryable={
              (actionErrors['interview-prep'] ?? actionErrors['evaluate-interview']).retryable
            }
          />
        )}

      {questions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              ['All', 'Technical', 'Project-Based', 'Practical Exercise', 'Behavioral'] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Practiced: {prep?.practiceHistory.length ?? 0} / {questions.length}
          </span>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <MessageSquareCode className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Generate Personalized Technical & Project Interview Prep
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Includes fundamentals, project architecture defense questions, debugging scenarios, and
            behavioral prompts with answer structures and interactive feedback.
          </p>
          <button
            type="button"
            onClick={() => void generateInterviewPrep()}
            disabled={busyAction === 'interview-prep'}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
          >
            Generate Interview Prep
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((q) => {
            const practiceEntry = prep?.practiceHistory.find((h) => h.questionId === q.id);
            const isPracticing = selectedQuestionId === q.id;
            const guideOpen = Boolean(showGuide[q.id]);

            return (
              <article
                key={q.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {q.category} · {q.topic} · {q.difficulty}
                      {practiceEntry
                        ? ` · Practiced (${practiceEntry.feedback.readinessSignal})`
                        : ''}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-1">{q.question}</h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setShowGuide((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                      }
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      {guideOpen ? 'Hide Structure' : 'Answer Structure'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedQuestionId(isPracticing ? null : q.id);
                        setAnswerDraft(practiceEntry?.studentAnswer ?? '');
                      }}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
                    >
                      {isPracticing ? 'Close Practice' : 'Practice Answer'}
                    </button>
                  </div>
                </div>

                {guideOpen && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900 mb-1.5">
                        Suggested Answer Structure
                      </div>
                      <ol className="space-y-1 text-slate-700">
                        {q.suggestedAnswerStructure.map((step, i) => (
                          <li key={i}>
                            {i + 1}. {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 mb-1.5">
                        Evaluation Criteria
                      </div>
                      <ul className="space-y-1 text-slate-700">
                        {q.evaluationCriteria.map((c, i) => (
                          <li key={i}>· {c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {isPracticing && (
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <textarea
                      rows={4}
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      placeholder="Write your interview response clearly, referencing concrete technical concepts or project decisions..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={
                          busyAction === 'evaluate-interview' || answerDraft.trim().length < 20
                        }
                        onClick={() => void handlePracticeSubmit(q.id)}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {busyAction === 'evaluate-interview'
                            ? 'Evaluating Answer...'
                            : 'Get Interviewer Feedback'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {practiceEntry && (
                  <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>Feedback Signal: {practiceEntry.feedback.readinessSignal}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Strengths: </span>
                      <span className="text-slate-700">
                        {practiceEntry.feedback.strengths.join(' · ')}
                      </span>
                    </div>
                    {practiceEntry.feedback.gaps.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-900">Missing Points: </span>
                        <span className="text-slate-700">
                          {practiceEntry.feedback.gaps.join(' · ')}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="font-semibold text-slate-900">How to Improve: </span>
                      <span className="text-slate-700">
                        {practiceEntry.feedback.improvedAnswerTips.join(' · ')}
                      </span>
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
