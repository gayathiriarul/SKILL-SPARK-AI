import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Download, FileCheck2, RefreshCw, Save } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { ActionErrorBanner, StageProgressCard } from '../components/StageProgressCard';
import { useApp } from '../context/AppContext';
import type { ResumeDraft } from '../types';

export function ResumeBuilderView() {
  const {
    workspace,
    generateEnhancedResume,
    saveResumeDraftEdits,
    busyAction,
    stageProgress,
    actionErrors,
    notify,
    setActiveSection,
  } = useApp();
  const [draft, setDraft] = useState<ResumeDraft | null>(null);

  useEffect(() => {
    if (workspace?.resumeDraft) {
      setDraft(workspace.resumeDraft);
    }
  }, [workspace?.resumeDraft]);

  if (!workspace) return null;

  const handleExportPdf = () => {
    if (!draft) return;
    try {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const margin = 48;
      const maxWidth = 500;
      let y = 52;

      const writeLines = (text: string, fontSize: number, bold = false, gap = 6) => {
        pdf.setFont('helvetica', bold ? 'bold' : 'normal');
        pdf.setFontSize(fontSize);
        const lines = pdf.splitTextToSize(text, maxWidth) as string[];
        for (const line of lines) {
          if (y > 770) {
            pdf.addPage();
            y = 52;
          }
          pdf.text(line, margin, y);
          y += fontSize * 1.35;
        }
        y += gap;
      };

      writeLines(workspace.profile.name, 18, true, 2);
      writeLines(
        `${workspace.profile.email} | ${workspace.profile.college || 'University'} | ${
          workspace.profile.degree
        } (${workspace.profile.graduationYear})`,
        10,
        false,
        12
      );

      writeLines('PROFESSIONAL SUMMARY', 11, true, 4);
      writeLines(draft.professionalSummary, 10, false, 12);

      writeLines('TECHNICAL SKILLS', 11, true, 4);
      writeLines(draft.technicalSkills.join(', '), 10, false, 12);

      if (draft.projectBullets.length > 0) {
        writeLines('PROJECTS', 11, true, 4);
        for (const proj of draft.projectBullets) {
          writeLines(`${proj.title} — ${proj.subtitle}`, 10, true, 2);
          for (const b of proj.bullets) {
            writeLines(`• ${b}`, 9.5, false, 2);
          }
          y += 6;
        }
      }

      if (draft.internshipBullets.length > 0) {
        writeLines('EXPERIENCE', 11, true, 4);
        for (const exp of draft.internshipBullets) {
          writeLines(`${exp.title} — ${exp.subtitle}`, 10, true, 2);
          for (const b of exp.bullets) {
            writeLines(`• ${b}`, 9.5, false, 2);
          }
          y += 6;
        }
      }

      if (draft.achievements.length > 0) {
        writeLines('ACHIEVEMENTS & CERTIFICATIONS', 11, true, 4);
        for (const ach of draft.achievements) {
          writeLines(`• ${ach}`, 9.5, false, 2);
        }
      }

      const safeFileName = `${workspace.profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_resume.pdf`;
      pdf.save(safeFileName);
      notify('success', 'Resume exported as PDF.');
    } catch {
      notify('error', 'Unable to export PDF in this browser.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Evidence-Backed Resume Builder</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generates factual summaries and Action + Technical Contribution + Feature bullets using
            only your profile, resume, practically assessed skills, and project work—never inventing
            metrics or features.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
          <button
            type="button"
            onClick={() => void generateEnhancedResume()}
            disabled={busyAction === 'enhance-resume'}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${busyAction === 'enhance-resume' ? 'animate-spin' : ''}`}
            />
            <span>
              {busyAction === 'enhance-resume'
                ? 'Generating...'
                : draft
                ? 'Regenerate from Evidence'
                : 'Generate Resume Enhancement'}
            </span>
          </button>

          {draft && (
            <>
              <button
                type="button"
                onClick={() => void saveResumeDraftEdits(draft)}
                disabled={busyAction === 'save-resume-draft'}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Edits</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('interview-prep')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-700 text-white text-xs font-medium rounded-lg hover:bg-emerald-800 whitespace-nowrap"
              >
                <span>Continue: Interview Prep</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {stageProgress?.action === 'enhance-resume' && (
        <StageProgressCard
          title={stageProgress.title}
          stages={stageProgress.stages}
          currentStageIndex={stageProgress.currentStageIndex}
        />
      )}

      {actionErrors['enhance-resume'] && stageProgress?.action !== 'enhance-resume' && (
        <ActionErrorBanner
          message={actionErrors['enhance-resume'].message}
          quotaType={actionErrors['enhance-resume'].quotaType}
          retryable={actionErrors['enhance-resume'].retryable}
          onRetry={() => void generateEnhancedResume()}
        />
      )}

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <FileCheck2 className="w-10 h-10 text-blue-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Generate Your Tailored Resume Enhancement
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            We synthesize your original resume, completed learning modules, and active project
            milestones into honest, ATS-readable sections ready to edit and export.
          </p>
          <button
            type="button"
            onClick={() => void generateEnhancedResume()}
            disabled={busyAction === 'enhance-resume'}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
          >
            Generate Resume Enhancement
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="text-xs text-slate-500">
                Tailored for Target Role: {draft.targetRoleTitle}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Professional Summary (Editable)
                </label>
                <textarea
                  rows={4}
                  value={draft.professionalSummary}
                  onChange={(e) =>
                    setDraft({ ...draft, professionalSummary: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Technical Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={draft.technicalSkills.join(', ')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      technicalSkills: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </section>

            {/* Project Bullets */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Project Descriptions (Editable)
              </h2>
              {draft.projectBullets.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No project evidence available yet. Complete tasks in Project Workspace or upload a
                  resume with projects.
                </p>
              ) : (
                draft.projectBullets.map((proj, pIdx) => (
                  <div key={pIdx} className="p-4 rounded-lg border border-slate-200 space-y-2">
                    <div className="text-sm font-semibold text-slate-900">{proj.title}</div>
                    <div className="text-xs text-slate-500">{proj.subtitle}</div>
                    <textarea
                      rows={Math.max(2, proj.bullets.length)}
                      value={proj.bullets.join('\n')}
                      onChange={(e) => {
                        const next = [...draft.projectBullets];
                        next[pIdx] = {
                          ...proj,
                          bullets: e.target.value.split('\n').filter((line) => line.trim()),
                        };
                        setDraft({ ...draft, projectBullets: next });
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                ))
              )}
            </section>

            {/* Internship Bullets */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Internship & Work Experience
              </h2>
              {draft.internshipBullets.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No prior internships reported. Your real-world platform projects and practically
                  assessed skills serve as your primary practical proof.
                </p>
              ) : (
                draft.internshipBullets.map((exp, eIdx) => (
                  <div key={eIdx} className="p-4 rounded-lg border border-slate-200 space-y-2">
                    <div className="text-sm font-semibold text-slate-900">{exp.title}</div>
                    <div className="text-xs text-slate-500">{exp.subtitle}</div>
                    <textarea
                      rows={Math.max(2, exp.bullets.length)}
                      value={exp.bullets.join('\n')}
                      onChange={(e) => {
                        const next = [...draft.internshipBullets];
                        next[eIdx] = {
                          ...exp,
                          bullets: e.target.value.split('\n').filter((line) => line.trim()),
                        };
                        setDraft({ ...draft, internshipBullets: next });
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                ))
              )}
            </section>
          </div>

          {/* Right Column: Checklist & Role Recommendations */}
          <div className="lg:col-span-4 space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                Resume Completeness Checklist
              </h2>
              <div className="space-y-3">
                {draft.checklist.map((item, idx) => (
                  <label
                    key={item.id}
                    className="flex items-start gap-2.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() => {
                        const next = [...draft.checklist];
                        next[idx] = { ...item, completed: !item.completed };
                        setDraft({ ...draft, checklist: next });
                      }}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div>
                      <div className="font-medium text-slate-900">{item.label}</div>
                      <div className="text-slate-500 mt-0.5">{item.evidenceNote}</div>
                    </div>
                  </label>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                Role-Specific Recommendations
              </h2>
              <ul className="space-y-2 text-xs text-slate-700">
                {draft.roleRecommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-700 mt-0.5 shrink-0" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
