import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Save,
  UploadCloud,
} from 'lucide-react';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import { ApiClientError, uploadAndExtractPdf } from '../lib/api';
import { normalizeResumeAnalysisData } from '../lib/dataStore';
import { SKILL_STATUS_META, SKILL_VERIFICATION_ORDER } from '../lib/skillStatus';
import type { ResumeAnalysisData, ResumeSkillClassification } from '../types';

const PENDING_RESUME_KEY = 'skillspark_pending_resume_v1';

function splitCsv(val: string): string[] {
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ResumeAnalysisView() {
  const {
    workspace,
    runResumeAnalysis,
    updateResumeRecord,
    generateRoleRecommendations,
    startSkillAssessment,
    busyAction,
    stageProgress,
    actionErrors,
    clearActionError,
    setActiveSection,
  } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState('pasted_resume.txt');
  const [uploadError, setUploadError] = useState<{
    message: string;
    quotaType?: string;
    retryable?: boolean;
  } | null>(null);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [editable, setEditable] = useState<ResumeAnalysisData | null>(null);
  const [skillFilter, setSkillFilter] = useState<'all' | ResumeSkillClassification>('all');

  useEffect(() => {
    try {
      const savedPending = localStorage.getItem(PENDING_RESUME_KEY);
      if (savedPending) {
        const parsed = JSON.parse(savedPending) as { fileName?: string; extractedText?: string };
        if (typeof parsed.extractedText === 'string' && parsed.extractedText.trim()) {
          setPastedText(parsed.extractedText);
          if (parsed.fileName) setFileName(parsed.fileName);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (workspace?.resumeRecord) {
      setEditable(normalizeResumeAnalysisData(workspace.resumeRecord.analysisData));
      setPastedText(workspace.resumeRecord.extractedText || '');
      setFileName(workspace.resumeRecord.fileName || 'resume.pdf');
    }
  }, [workspace?.resumeRecord]);

  const persistPendingResume = (nextFileName: string, nextText: string) => {
    try {
      if (nextText.trim()) {
        localStorage.setItem(
          PENDING_RESUME_KEY,
          JSON.stringify({ fileName: nextFileName, extractedText: nextText })
        );
      } else {
        localStorage.removeItem(PENDING_RESUME_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (extractingPdf || busyAction === 'analyze-resume') return;

    setUploadError(null);
    clearActionError('analyze-resume');

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setUploadError({ message: 'Unsupported file format. Please upload a PDF (.pdf) resume.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError({
        message: 'File exceeds the 5 MB size limit. Please compress your PDF and retry.',
      });
      return;
    }

    setExtractingPdf(true);
    try {
      const extracted = await uploadAndExtractPdf(file);
      setFileName(extracted.fileName);
      setPastedText(extracted.extractedText);
      persistPendingResume(extracted.fileName, extracted.extractedText);
      setExtractingPdf(false);
      await runResumeAnalysis(extracted.fileName, extracted.extractedText);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setUploadError({
          message: err.message,
          quotaType: err.quotaType,
          retryable: err.retryable,
        });
      } else {
        setUploadError({
          message: err instanceof Error ? err.message : 'Unable to process PDF file.',
        });
      }
    } finally {
      setExtractingPdf(false);
    }
  };

  const handleAnalyzePasted = async (force = false) => {
    if (extractingPdf || busyAction === 'analyze-resume') return;
    setUploadError(null);
    clearActionError('analyze-resume');
    if (pastedText.trim().length < 50) {
      setUploadError({
        message: 'Please provide at least 50 characters of resume content to analyze.',
      });
      return;
    }
    persistPendingResume(fileName || 'resume.pdf', pastedText.trim());
    try {
      await runResumeAnalysis(fileName || 'resume.pdf', pastedText.trim(), { force });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setUploadError({
          message: err.message,
          quotaType: err.quotaType,
          retryable: err.retryable,
        });
      } else {
        setUploadError({
          message:
            err instanceof Error
              ? err.message
              : 'Resume analysis failed. Your uploaded resume text has been preserved below.',
        });
      }
    }
  };

  const handleContinueToRoles = () => {
    setActiveSection('career-recommendations');
    if ((workspace?.roleRecommendations?.length ?? 0) === 0) {
      void generateRoleRecommendations(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!editable) return;
    await updateResumeRecord(editable);
  };

  const isAnalyzing = extractingPdf || busyAction === 'analyze-resume';
  const activeStage = stageProgress?.action === 'analyze-resume' ? stageProgress : null;
  const activeError =
    uploadError ??
    (actionErrors['analyze-resume']
      ? {
          message: actionErrors['analyze-resume'].message,
          quotaType: actionErrors['analyze-resume'].quotaType,
          retryable: actionErrors['analyze-resume'].retryable,
        }
      : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Resume Upload & Intelligence</h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload your PDF resume. Skills and projects are extracted as supporting context—practical
            assessment is always required to confirm applied skill proficiency.
          </p>
        </div>
        {editable && (
          <button
            type="button"
            onClick={handleContinueToRoles}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 self-start"
          >
            <span>
              {(workspace?.roleRecommendations?.length ?? 0) > 0
                ? 'Continue: Career Role Matches'
                : 'Continue: Find Matching Career Roles'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Upload + Paste Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
            />
            <div
              onClick={() => {
                if (!isAnalyzing) fileInputRef.current?.click();
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!isAnalyzing) void handleFileChange(e.dataTransfer.files?.[0]);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (!isAnalyzing && (e.key === 'Enter' || e.key === ' ')) {
                  fileInputRef.current?.click();
                }
              }}
              className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                isAnalyzing
                  ? 'border-blue-300 bg-blue-50/40 cursor-wait'
                  : 'border-slate-300 cursor-pointer hover:border-blue-500 hover:bg-slate-50'
              }`}
            >
              <UploadCloud className="w-8 h-8 text-blue-700 mx-auto mb-3" />
              <div className="text-sm font-semibold text-slate-900">
                {extractingPdf
                  ? 'Reading & Extracting PDF...'
                  : busyAction === 'analyze-resume'
                  ? 'Analyzing Resume...'
                  : 'Click or drop a PDF resume'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                PDF only · Max 5 MB · Text-selectable PDFs required
              </p>
            </div>
            {(workspace?.resumeRecord || (pastedText.trim().length > 0 && fileName)) && (
              <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                <FileText className="w-4 h-4 text-slate-400" />
                <span>
                  Loaded: {workspace?.resumeRecord?.fileName || fileName}
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              Extracted Resume Text (or paste resume text directly)
            </label>
            <textarea
              rows={6}
              value={pastedText}
              onChange={(e) => {
                const next = e.target.value;
                setPastedText(next);
                persistPendingResume(fileName || 'pasted_resume.txt', next);
              }}
              placeholder="Paste your resume text here if your PDF is scanned, or upload a PDF on the left..."
              className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 tabular-nums">
                {pastedText.length} characters
              </span>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => void handleAnalyzePasted(false)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {isAnalyzing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {extractingPdf
                    ? 'Reading Resume...'
                    : isAnalyzing
                    ? 'Analyzing Skills...'
                    : 'Analyze Resume Text'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {isAnalyzing && (
          <StageProgressCard
            title={
              extractingPdf
                ? 'Reading your PDF document'
                : activeStage?.title ?? 'Analyzing your resume'
            }
            subtitle="Your extracted text is saved automatically as each step completes."
            stages={
              activeStage?.stages ?? ['Reading Resume', 'Extracting Information', 'Analyzing Skills']
            }
            currentStageIndex={extractingPdf ? 0 : activeStage?.currentStageIndex ?? 1}
          />
        )}

        {activeError && !isAnalyzing && (
          <ActionErrorBanner
            message={activeError.message}
            quotaType={activeError.quotaType}
            retryable={activeError.retryable}
            preservedNote={
              pastedText.trim().length >= 50
                ? 'Your uploaded resume text is safely preserved above—retry anytime without re-uploading.'
                : undefined
            }
            onRetry={
              pastedText.trim().length >= 50 ? () => void handleAnalyzePasted(true) : undefined
            }
          />
        )}
      </section>

      {/* Extracted Results & Editable Sections */}
      {editable && (
        <>
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 space-y-0.5">
              <div className="font-semibold text-slate-900">
                Resume analyzed · {(editable.skillClassifications ?? []).length} skills classified
              </div>
              <div>
                Profile fields auto-populated where empty (
                {[
                  workspace?.profile?.college ? 'education' : '',
                  (workspace?.profile?.preferredLanguages?.length ?? 0) > 0 ? 'languages' : '',
                  (workspace?.profile?.preferredTechnologies?.length ?? 0) > 0
                    ? 'technologies'
                    : '',
                ]
                  .filter(Boolean)
                  .join(', ') || 'ready'}
                ).
              </div>
            </div>
            <button
              type="button"
              onClick={handleContinueToRoles}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <span>
                {(workspace?.roleRecommendations?.length ?? 0) > 0
                  ? 'View Career Role Matches'
                  : 'Find Matching Career Roles'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Summary */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-slate-900">Resume Analysis Summary</h2>
              <button
                type="button"
                onClick={() => void handleSaveEdits()}
                disabled={busyAction === 'save-resume'}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{busyAction === 'save-resume' ? 'Saving...' : 'Save Corrections'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Project Experience Overview
                </h3>
                <p className="text-slate-700 leading-relaxed">
                  {editable.summary.projectExperience || 'No project details extracted yet.'}
                </p>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mt-4 mb-2">
                  Strongest Evidence
                </h3>
                <ul className="space-y-1.5 text-slate-700">
                  {editable.summary.strongestEvidence.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Missing Information
                </h3>
                <ul className="space-y-1.5 text-slate-700 mb-4">
                  {editable.summary.missingInformation.map((item, i) => (
                    <li key={i} className="text-slate-700">
                      · {item}
                    </li>
                  ))}
                </ul>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Recommended Next Actions
                </h3>
                <ul className="space-y-1.5 text-slate-700">
                  {editable.summary.recommendedNextActions.map((item, i) => (
                    <li key={i} className="text-slate-700">
                      {i + 1}. {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Skill Classification Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Extracted Skill Verification Status
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  A resume or project description never automatically proves practical skill
                  proficiency. Start a practical assessment for any skill below.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-xs text-slate-700">
                <Info className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <span>
                  Resume and project mentions provide supporting context only — practical assessment
                  is required to establish your assessed skill level (Foundational, Intermediate, or
                  Proficient).
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSkillFilter('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    skillFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({editable.skillClassifications.length})
                </button>
                {SKILL_VERIFICATION_ORDER.map((statusKey) => {
                  const count = editable.skillClassifications.filter((sk) => {
                    const matchedGap = workspace?.skillGaps.find(
                      (g) => g.name.toLowerCase() === sk.name.toLowerCase()
                    );
                    const effective = matchedGap?.status ?? sk.classification;
                    return effective === statusKey;
                  }).length;
                  return (
                    <button
                      key={statusKey}
                      type="button"
                      onClick={() => setSkillFilter(statusKey)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        skillFilter === statusKey
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {SKILL_STATUS_META[statusKey].shortLabel} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2.5 px-6 font-medium">Skill &amp; Focus</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">Verification Status</th>
                    <th className="py-2.5 px-4 font-medium">Resume &amp; Project Context</th>
                    <th className="py-2.5 px-6 font-medium text-right">Practical Assessment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {editable.skillClassifications
                    .map((sk, idx) => ({ sk, idx }))
                    .filter(({ sk }) => {
                      if (skillFilter === 'all') return true;
                      const matchedGap = workspace?.skillGaps.find(
                        (g) => g.name.toLowerCase() === sk.name.toLowerCase()
                      );
                      const effective = matchedGap?.status ?? sk.classification;
                      return effective === skillFilter;
                    })
                    .sort((a, b) => Number(Boolean(b.sk.isPriority)) - Number(Boolean(a.sk.isPriority)))
                    .map(({ sk, idx }) => {
                      const matchedGap = workspace?.skillGaps.find(
                        (g) => g.name.toLowerCase() === sk.name.toLowerCase()
                      );
                      const effectiveStatus = matchedGap?.status ?? sk.classification;
                      const isPrioritySkill = matchedGap ? matchedGap.isPriority : Boolean(sk.isPriority);
                      const meta = SKILL_STATUS_META[effectiveStatus];
                      const isLockedAssessmentStatus =
                        effectiveStatus === 'practically_assessed' ||
                        effectiveStatus === 'needs_improvement' ||
                        effectiveStatus === 'assessment_completed' ||
                        effectiveStatus === 'assessment_in_progress';

                      return (
                        <tr key={`${sk.name}_${idx}`} className="hover:bg-slate-50/60">
                          <td className="py-3 px-6">
                            <div className="font-medium text-slate-900">{sk.name}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {isPrioritySkill ? 'Priority Skill (Top 5)' : 'Other Extracted Skill'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{sk.category}</td>
                          <td className="py-3 px-4">
                            {isLockedAssessmentStatus ? (
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border ${meta.badgeStyle}`}
                                >
                                  {meta.label}
                                </span>
                                {matchedGap && matchedGap.assessedLevel !== 'Not Assessed' && (
                                  <div className="text-[11px] text-slate-600 tabular-nums">
                                    Level: {matchedGap.assessedLevel}
                                    {matchedGap.assessmentScore > 0
                                      ? ` (${matchedGap.assessmentScore}/100)`
                                      : ''}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <select
                                value={sk.classification}
                                onChange={(e) => {
                                  const next = [...editable.skillClassifications];
                                  next[idx] = {
                                    ...sk,
                                    classification: e.target.value as ResumeSkillClassification,
                                  };
                                  setEditable({ ...editable, skillClassifications: next });
                                }}
                                className={`text-xs border border-slate-200 rounded-md px-2 py-1 bg-white font-medium ${meta.textColor}`}
                              >
                                <option value="resume_mentioned">Resume Mentioned</option>
                                <option value="project_evidence">Project Evidence Available</option>
                                <option value="assessment_required">Assessment Required</option>
                              </select>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 space-y-1">
                            <div>
                              <span className="font-medium text-slate-700">Context: </span>
                              {sk.evidenceNote || 'Extracted from resume.'}
                            </div>
                            {matchedGap?.assessmentResultSummary &&
                              matchedGap.status !== 'resume_mentioned' &&
                              matchedGap.status !== 'project_evidence' && (
                                <div className="text-[11px] text-slate-500">
                                  <span className="font-medium text-slate-700">Assessment: </span>
                                  {matchedGap.assessmentResultSummary}
                                </div>
                              )}
                          </td>
                          <td className="py-3 px-6 text-right">
                            <button
                              type="button"
                              disabled={busyAction === 'generate-assessment'}
                              onClick={() => void startSkillAssessment(sk.name)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>
                                {effectiveStatus === 'practically_assessed'
                                  ? 'Review / Reassess'
                                  : effectiveStatus === 'assessment_completed'
                                  ? 'Complete Evaluation'
                                  : effectiveStatus === 'assessment_in_progress'
                                  ? 'Continue Assessment'
                                  : effectiveStatus === 'needs_improvement'
                                  ? 'Reassess Skill'
                                  : 'Start Assessment'}
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Editable Extracted Sections */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <h2 className="text-base font-semibold text-slate-900">
              Editable Extracted Resume Fields
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Education / Institution
                </label>
                <input
                  type="text"
                  value={editable.personalInfo.education}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      personalInfo: { ...editable.personalInfo, education: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Degree & Graduation Year
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={editable.personalInfo.degree}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        personalInfo: { ...editable.personalInfo, degree: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={editable.personalInfo.graduationYear}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        personalInfo: { ...editable.personalInfo, graduationYear: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Programming Languages
                </label>
                <input
                  type="text"
                  value={editable.technicalInfo.programmingLanguages.join(', ')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      technicalInfo: {
                        ...editable.technicalInfo,
                        programmingLanguages: splitCsv(e.target.value),
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Frameworks & Libraries
                </label>
                <input
                  type="text"
                  value={[
                    ...editable.technicalInfo.frameworks,
                    ...editable.technicalInfo.libraries,
                  ].join(', ')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      technicalInfo: {
                        ...editable.technicalInfo,
                        frameworks: splitCsv(e.target.value),
                        libraries: [],
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Databases & Cloud Platforms
                </label>
                <input
                  type="text"
                  value={[
                    ...editable.technicalInfo.databases,
                    ...editable.technicalInfo.cloudPlatforms,
                  ].join(', ')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      technicalInfo: {
                        ...editable.technicalInfo,
                        databases: splitCsv(e.target.value),
                        cloudPlatforms: [],
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Certifications
                </label>
                <input
                  type="text"
                  value={editable.personalInfo.certifications.join(', ')}
                  onChange={(e) =>
                    setEditable({
                      ...editable,
                      personalInfo: {
                        ...editable.personalInfo,
                        certifications: splitCsv(e.target.value),
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {editable.projects.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Extracted Projects</h3>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {editable.projects.map((proj, idx) => (
                    <div key={idx} className="p-4 space-y-1.5">
                      <div className="text-sm font-semibold text-slate-900">{proj.name}</div>
                      <p className="text-xs text-slate-600">{proj.problemStatement}</p>
                      <div className="text-xs text-slate-500">
                        Stack: {proj.technologiesUsed.join(' · ') || 'Not specified'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {editable.experience.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Extracted Experience</h3>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {editable.experience.map((exp, idx) => (
                    <div key={idx} className="p-4 space-y-1">
                      <div className="text-sm font-semibold text-slate-900">
                        {exp.role} · {exp.organization}
                      </div>
                      <div className="text-xs text-slate-500">{exp.duration}</div>
                      <ul className="text-xs text-slate-600 space-y-1 pt-1">
                        {exp.responsibilities.map((r, rIdx) => (
                          <li key={rIdx}>· {r}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
