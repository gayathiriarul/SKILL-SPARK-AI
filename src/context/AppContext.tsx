import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ApiClientError,
  analyzeResumeApi,
  analyzeSkillGapsApi,
  checkServerHealth,
  enhanceResumeApi,
  evaluateInterviewAnswerApi,
  evaluateProjectApi,
  evaluateSkillAssessmentApi,
  evaluateTrainingSubmissionApi,
  generateInterviewPrepApi,
  generateProjectWorkspaceApi,
  generateRoleRequirementsApi,
  generateSkillAssessmentApi,
  generateTrainingModuleApi,
  recommendProjectsApi,
  recommendRolesApi,
} from '../lib/api';
import {
  clearDemoWorkspace,
  createDefaultProfile,
  createFirestoreAssessmentAttempt,
  finalizeFirestoreAssessmentEvaluation,
  loadDemoWorkspace,
  loadFirestoreWorkspace,
  lockFirestoreAssessmentSubmission,
  normalizeInterviewPrep,
  normalizeProjectEvaluationReport,
  normalizeProjectRecord,
  normalizeProjectWorkspaceData,
  normalizeResumeAnalysisData,
  normalizeResumeDraft,
  normalizeRoleRecommendation,
  normalizeSkillAssessmentAttempt,
  normalizeSkillGapItem,
  normalizeTargetRequirement,
  normalizeTrainingModule,
  saveDemoWorkspace,
  saveFirestoreAssessmentResponses,
  saveFirestoreInterviewPrep,
  saveFirestoreProfile,
  saveFirestoreProject,
  saveFirestoreResume,
  saveFirestoreResumeDraft,
  updateFirestoreRoleFlags,
  saveFirestoreRoles,
  saveFirestoreSingleSkillGap,
  saveFirestoreSkillGaps,
  saveFirestoreTargetRequirement,
  saveFirestoreTrainingModule,
  sanitizeId,
  updateFirestoreRoleSelection,
  updateFirestoreSelectedProject,
  updateFirestoreSkillProgress,
  type WorkspaceSnapshot,
} from '../lib/dataStore';
import {
  MAX_PRIORITY_ASSESSMENT_SKILLS,
  canonicalizeSkillName,
  deriveAssessedLevel,
  isRelevantTechnicalSkill,
} from '../lib/skillStatus';
import { auth, logoutFirebase, testFirestoreConnection } from '../lib/firebase';
import type {
  AssessedSkillLevel,
  AssessmentResponseItem,
  ExperienceLevel,
  InterviewPrepRecord,
  NavSectionId,
  ProjectEvaluationReport,
  ProjectRecord,
  ProjectWorkspaceData,
  ResumeAnalysisData,
  ResumeDraft,
  ResumeRecord,
  RoleRecommendation,
  SkillAssessmentAttemptRecord,
  SkillGapItem,
  SkillVerificationStatus,
  StudentProfile,
  TargetRoleRequirement,
  TrainingModuleRecord,
} from '../types';

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export interface StageProgressState {
  action: string;
  title: string;
  stages: string[];
  currentStageIndex: number;
}

export interface ActionErrorState {
  message: string;
  quotaType?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
}

interface AppContextValue {
  authMode: 'loading' | 'signed_out' | 'firebase' | 'demo';
  firebaseUser: User | null;
  activeSection: NavSectionId;
  setActiveSection: (section: NavSectionId) => void;
  workspace: WorkspaceSnapshot | null;
  busyAction: string | null;
  stageProgress: StageProgressState | null;
  actionErrors: Record<string, ActionErrorState>;
  clearActionError: (action: string) => void;
  geminiConfigured: boolean | null;
  firestoreOnline: boolean;
  toasts: ToastNotice[];
  dismissToast: (id: string) => void;
  notify: (type: ToastNotice['type'], message: string) => void;
  confirmDialog: ConfirmDialogState | null;
  setConfirmDialog: (dialog: ConfirmDialogState | null) => void;
  activeTrainingSkill: string | null;
  setActiveTrainingSkill: (skillName: string | null) => void;
  activeAssessmentSkill: string | null;
  setActiveAssessmentSkill: (skillName: string | null) => void;
  activeAttemptId: string | null;
  setActiveAttemptId: (attemptId: string | null) => void;

  enterDemoMode: () => void;
  logout: () => Promise<void>;
  saveProfile: (next: StudentProfile) => Promise<void>;
  runResumeAnalysis: (
    fileName: string,
    extractedText: string,
    options?: { force?: boolean }
  ) => Promise<void>;
  updateResumeRecord: (nextData: ResumeAnalysisData) => Promise<void>;
  generateRoleRecommendations: (forceRefresh?: boolean) => Promise<void>;
  toggleSaveRole: (roleId: string) => Promise<void>;
  selectTargetRole: (
    roleId: string,
    roleTitle: string,
    options?: { force?: boolean }
  ) => Promise<void>;
  refreshRoleRequirements: (customJdText: string) => Promise<void>;
  generateSkillGaps: (forceRefresh?: boolean) => Promise<void>;
  toggleSkillPriority: (skillId: string) => Promise<void>;
  generateOrOpenTraining: (
    skillName: string,
    difficulty: ExperienceLevel,
    learningNeeds?: string
  ) => Promise<TrainingModuleRecord | null>;
  startSkillAssessment: (
    skillName: string,
    difficulty?: ExperienceLevel,
    learningNeeds?: string
  ) => Promise<void>;
  retakeSkillAssessment: (skillName: string) => Promise<void>;
  saveAssessmentResponse: (
    attemptId: string,
    questionId: string,
    response: AssessmentResponseItem
  ) => void;
  submitAndEvaluateAssessment: (attemptId: string) => Promise<SkillAssessmentAttemptRecord | null>;
  retryAssessmentEvaluation: (attemptId: string) => Promise<SkillAssessmentAttemptRecord | null>;
  saveTrainingModuleState: (mod: TrainingModuleRecord) => Promise<void>;
  evaluateTrainingAssessment: (params: {
    module: TrainingModuleRecord;
    quizScorePercent: number;
    studentSubmission: string;
  }) => Promise<{
    passed: boolean;
    overallScore: number;
    feedbackSummary: string;
    strengths: string[];
    mistakesOrGaps: string[];
    revisionGuidance: string;
    recommendedStatus: 'practically_assessed' | 'needs_improvement';
    assessedLevel: AssessedSkillLevel;
  }>;
  generateProjectRecommendations: (excludeExisting?: boolean) => Promise<void>;
  toggleSaveProject: (projectId: string) => Promise<void>;
  selectProjectAndInitWorkspace: (projectId: string) => Promise<void>;
  updateProjectWorkspace: (projectId: string, workspaceData: ProjectWorkspaceData) => Promise<void>;
  evaluateProjectSubmission: (
    projectId: string,
    submission: ProjectWorkspaceData['submission']
  ) => Promise<ProjectEvaluationReport>;
  generateEnhancedResume: () => Promise<void>;
  saveResumeDraftEdits: (draft: ResumeDraft) => Promise<void>;
  generateInterviewPrep: () => Promise<void>;
  submitInterviewPractice: (
    questionId: string,
    studentAnswer: string
  ) => Promise<void>;
  resetWorkspaceData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEMO_ACTIVE_KEY = 'skillspark_demo_active_v1';

function normalizeTextForCompare(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function mergeProfileFromResumeAnalysis(
  profile: StudentProfile,
  analysis: ResumeAnalysisData
): { updated: StudentProfile; changed: boolean } {
  let changed = false;
  const next = { ...profile };

  if (!next.college.trim() && analysis.personalInfo.education.trim()) {
    next.college = analysis.personalInfo.education.trim();
    changed = true;
  }
  if (!next.degree.trim() && analysis.personalInfo.degree.trim()) {
    next.degree = analysis.personalInfo.degree.trim();
    changed = true;
  }
  if (!next.graduationYear.trim() && analysis.personalInfo.graduationYear.trim()) {
    next.graduationYear = analysis.personalInfo.graduationYear.trim();
    changed = true;
  }
  if (
    next.preferredLanguages.length === 0 &&
    analysis.technicalInfo.programmingLanguages.length > 0
  ) {
    next.preferredLanguages = analysis.technicalInfo.programmingLanguages.slice(0, 8);
    changed = true;
  }
  if (next.preferredTechnologies.length === 0) {
    const mergedTech = Array.from(
      new Set([
        ...analysis.technicalInfo.frameworks,
        ...analysis.technicalInfo.libraries,
        ...analysis.technicalInfo.databases,
        ...analysis.technicalInfo.cloudPlatforms,
        ...analysis.technicalInfo.developerTools,
      ])
    ).filter(Boolean);
    if (mergedTech.length > 0) {
      next.preferredTechnologies = mergedTech.slice(0, 12);
      changed = true;
    }
  }
  if (!next.previousInternships.trim() && analysis.experience.length > 0) {
    next.previousInternships = analysis.experience
      .map((e) => `${e.role} at ${e.organization}${e.duration ? ` (${e.duration})` : ''}`)
      .join('; ');
    changed = true;
  }
  if (!next.academicProjects.trim() && analysis.projects.length > 0) {
    next.academicProjects = analysis.projects
      .map((p) => `${p.name}${p.technologiesUsed.length ? ` [${p.technologiesUsed.join(', ')}]` : ''}`)
      .join('; ');
    changed = true;
  }

  return { updated: next, changed };
}

function buildRoleRecSignature(ws: WorkspaceSnapshot): string {
  const practicallyAssessedSkills = ws.skillGaps
    .filter((s) => s.status === 'practically_assessed')
    .map((s) => s.name)
    .sort();
  return JSON.stringify({
    degree: ws.profile.degree,
    experienceLevel: ws.profile.experienceLevel,
    interestedDomains: ws.profile.interestedDomains,
    preferredRoles: ws.profile.preferredRoles,
    preferredLanguages: ws.profile.preferredLanguages,
    preferredTechnologies: ws.profile.preferredTechnologies,
    careerInterests: ws.profile.careerInterests,
    resumeUpdated: ws.resumeRecord?.updatedAtIso ?? '',
    resumeSkillCount: ws.resumeRecord?.analysisData.skillClassifications.length ?? 0,
    practicallyAssessedSkills,
  });
}

function enforceMaxPrioritySkills(gaps: SkillGapItem[]): SkillGapItem[] {
  const tierWeight = (cat: SkillGapItem['category']) =>
    cat === 'Core' ? 300 : cat === 'Commonly Useful' ? 200 : 100;

  const explicitlyPrioritized = gaps.filter((g) => g.isPriority);
  const candidates =
    explicitlyPrioritized.length > 0
      ? [...explicitlyPrioritized].sort(
          (a, b) => tierWeight(b.category) + b.importance - (tierWeight(a.category) + a.importance)
        )
      : [...gaps].sort(
          (a, b) => tierWeight(b.category) + b.importance - (tierWeight(a.category) + a.importance)
        );

  const priorityIds = new Set(
    candidates.slice(0, MAX_PRIORITY_ASSESSMENT_SKILLS).map((g) => g.skillId)
  );
  return gaps.map((g) => ({
    ...g,
    isPriority: priorityIds.has(g.skillId),
  }));
}

function mergeReturnedSkillGaps(
  uid: string,
  rawGaps: unknown[],
  existingGaps: SkillGapItem[]
): SkillGapItem[] {
  const deduped = new Map<string, SkillGapItem>();

  rawGaps.forEach((rawItem, idx) => {
    const g = (rawItem ?? {}) as Record<string, unknown>;
    const rawName = String(g.name || '').trim();
    if (!rawName || !isRelevantTechnicalSkill(rawName)) return;
    const canonicalName = canonicalizeSkillName(rawName);
    const key = canonicalName.toLowerCase();

    const prevSkill = existingGaps.find(
      (old) => canonicalizeSkillName(old.name).toLowerCase() === key
    );
    const keepLockedStatus =
      prevSkill?.status === 'practically_assessed' ||
      prevSkill?.status === 'needs_improvement' ||
      prevSkill?.status === 'assessment_completed' ||
      prevSkill?.status === 'assessment_in_progress';

    const rawStatus = String(g.status || 'assessment_required');
    const resolvedStatus: SkillVerificationStatus = keepLockedStatus
      ? prevSkill!.status
      : rawStatus === 'practically_assessed' || rawStatus === 'assessment_completed'
      ? Boolean(g.projectEvidence) || prevSkill?.projectEvidence
        ? 'project_evidence'
        : Boolean(g.resumeMentioned) || prevSkill?.resumeMentioned
        ? 'resume_mentioned'
        : 'assessment_required'
      : (rawStatus as SkillVerificationStatus);

    const resumeMentioned = Boolean(g.resumeMentioned || prevSkill?.resumeMentioned);
    const projectEvidence = Boolean(g.projectEvidence || prevSkill?.projectEvidence);

    const normalized = normalizeSkillGapItem(
      {
        ...g,
        name: canonicalName,
        skillId: sanitizeId(String(g.skillId || canonicalName)),
        status: resolvedStatus,
        assessedLevel: keepLockedStatus
          ? prevSkill?.assessedLevel
          : resolvedStatus === 'needs_improvement'
          ? 'Needs Improvement'
          : 'Not Assessed',
        isPriority:
          typeof prevSkill?.isPriority === 'boolean'
            ? prevSkill.isPriority
            : Boolean(g.isPriority),
        resumeMentioned,
        projectEvidence,
        resumeEvidenceNote:
          prevSkill?.resumeEvidenceNote ||
          String(g.resumeEvidenceNote || '') ||
          (resumeMentioned ? `Listed on resume/profile (${canonicalName}).` : ''),
        projectEvidenceNote:
          prevSkill?.projectEvidenceNote ||
          String(g.projectEvidenceNote || '') ||
          (projectEvidence ? `Supporting project usage found for ${canonicalName}.` : ''),
        assessmentResultSummary: keepLockedStatus
          ? prevSkill?.assessmentResultSummary
          : String(g.assessmentResultSummary || ''),
        trainingCompleted: prevSkill?.trainingCompleted ?? false,
        assessmentScore: prevSkill?.assessmentScore ?? 0,
        assessmentAttempts: prevSkill?.assessmentAttempts ?? 0,
      },
      uid,
      idx
    );

    const existingDup = deduped.get(key);
    if (!existingDup || normalized.importance > existingDup.importance) {
      deduped.set(key, normalized);
    }
  });

  return enforceMaxPrioritySkills(Array.from(deduped.values()));
}

function syncResumeSkillsIntoSkillProfile(
  uid: string,
  existingGaps: SkillGapItem[],
  analysis: ResumeAnalysisData
): SkillGapItem[] {
  const nextGaps = existingGaps.map((g) => ({ ...g }));
  const indexByName = new Map<string, number>();
  nextGaps.forEach((g, idx) =>
    indexByName.set(canonicalizeSkillName(g.name).toLowerCase(), idx)
  );

  for (const sk of analysis.skillClassifications ?? []) {
    const rawName = sk.name?.trim();
    if (!rawName || !isRelevantTechnicalSkill(rawName)) continue;
    const cleanName = canonicalizeSkillName(rawName);
    const key = cleanName.toLowerCase();
    const isProject = sk.classification === 'project_evidence';
    const existingIdx = indexByName.get(key);

    if (existingIdx !== undefined) {
      const existing = nextGaps[existingIdx];
      const keepStatus =
        existing.status === 'practically_assessed' ||
        existing.status === 'needs_improvement' ||
        existing.status === 'assessment_completed' ||
        existing.status === 'assessment_in_progress';
      nextGaps[existingIdx] = {
        ...existing,
        name: cleanName,
        resumeMentioned: true,
        projectEvidence: existing.projectEvidence || isProject,
        resumeEvidenceNote:
          existing.resumeEvidenceNote ||
          (!isProject && sk.evidenceNote ? sk.evidenceNote : `Listed on resume (${cleanName}).`),
        projectEvidenceNote:
          existing.projectEvidenceNote ||
          (isProject
            ? sk.evidenceNote || `Used in described resume project (${cleanName}).`
            : ''),
        status: keepStatus
          ? existing.status
          : isProject
          ? 'project_evidence'
          : sk.classification,
        evidenceSummary:
          existing.evidenceSummary ||
          sk.evidenceNote ||
          (isProject
            ? 'Project evidence found in resume — practical assessment still required.'
            : 'Mentioned in resume — practical assessment required.'),
      };
    } else {
      const created = normalizeSkillGapItem(
        {
          skillId: sanitizeId(cleanName),
          name: cleanName,
          category: isProject ? 'Core' : 'Commonly Useful',
          importance: isProject ? 78 : 68,
          isPriority: Boolean(sk.isPriority),
          status:
            sk.classification === 'practically_assessed' ||
            sk.classification === 'assessment_completed'
              ? 'assessment_required'
              : sk.classification,
          assessedLevel: 'Not Assessed',
          resumeMentioned: true,
          projectEvidence: isProject,
          resumeEvidenceNote: !isProject
            ? sk.evidenceNote || `Listed on resume (${cleanName}).`
            : `Listed on resume and used in project (${cleanName}).`,
          projectEvidenceNote: isProject
            ? sk.evidenceNote || `Mentioned in a resume project (${cleanName}).`
            : '',
          assessmentResultSummary: 'Not assessed yet — practical assessment required.',
          evidenceSummary:
            sk.evidenceNote ||
            (isProject
              ? 'Mentioned in a resume project — practical assessment required to verify proficiency.'
              : 'Listed on resume — practical assessment required to verify proficiency.'),
          whyItMatters: `Extracted from your resume (${sk.category || 'Technical'}). Practical assessment verifies applied ability beyond resume mentions.`,
          learningNeeds: `Complete concept check and practical assessment for ${cleanName} to earn an assessed skill level.`,
          recommendedModuleTitle: `${cleanName} Practical Verification`,
          recommendedExercise: `Solve a focused implementation task in ${cleanName}.`,
          relatedProjectOpportunity: `Apply ${cleanName} in a milestone-tracked project.`,
          trainingCompleted: false,
          assessmentScore: 0,
          assessmentAttempts: 0,
        },
        uid,
        nextGaps.length
      );
      indexByName.set(key, nextGaps.length);
      nextGaps.push(created);
    }
  }
  return enforceMaxPrioritySkills(nextGaps);
}

function toActionError(err: unknown, fallback: string): ActionErrorState {
  if (err instanceof ApiClientError) {
    return {
      message: err.message,
      quotaType: err.quotaType,
      retryable: err.retryable,
      retryAfterSeconds: err.retryAfterSeconds,
    };
  }
  return {
    message: err instanceof Error ? err.message : fallback,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authMode, setAuthMode] = useState<'loading' | 'signed_out' | 'firebase' | 'demo'>('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [stageProgress, setStageProgress] = useState<StageProgressState | null>(null);
  const [actionErrors, setActionErrors] = useState<Record<string, ActionErrorState>>({});
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [firestoreOnline, setFirestoreOnline] = useState<boolean>(true);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [activeTrainingSkill, setActiveTrainingSkill] = useState<string | null>(null);
  const [activeAssessmentSkill, setActiveAssessmentSkill] = useState<string | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);

  const inFlightActionsRef = useRef<Set<string>>(new Set());
  const lastRoleRecSignatureRef = useRef<string | null>(null);
  const lastSkillGapSignatureRef = useRef<string | null>(null);
  const resumeChangedInSessionRef = useRef<boolean>(false);
  const responseSaveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const latestResponsesRef = useRef<Record<string, Record<string, AssessmentResponseItem>>>({});

  const clearActionError = useCallback((action: string) => {
    setActionErrors((prev) => {
      if (!prev[action]) return prev;
      const next = { ...prev };
      delete next[action];
      return next;
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((type: ToastNotice['type'], message: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const persistDemoIfNeeded = useCallback(
    (next: WorkspaceSnapshot) => {
      if (authMode === 'demo') {
        saveDemoWorkspace(next);
      }
    },
    [authMode]
  );

  const updateWorkspace = useCallback(
    (updater: (prev: WorkspaceSnapshot) => WorkspaceSnapshot) => {
      setWorkspace((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (authMode === 'demo') {
          saveDemoWorkspace(next);
        }
        return next;
      });
    },
    [authMode]
  );

  const runStagedAction = useCallback(
    async <T,>(
      action: string,
      title: string,
      stages: string[],
      fn: (advanceStage: (index: number) => void) => Promise<T>,
      fallbackError: string
    ): Promise<T> => {
      if (inFlightActionsRef.current.has(action)) {
        throw new Error('This operation is already running.');
      }
      inFlightActionsRef.current.add(action);
      setBusyAction(action);
      clearActionError(action);
      setStageProgress({ action, title, stages, currentStageIndex: 0 });

      const timers: ReturnType<typeof setTimeout>[] = [];
      if (stages.length > 1) {
        timers.push(
          setTimeout(() => {
            setStageProgress((prev) =>
              prev && prev.action === action && prev.currentStageIndex < 1
                ? { ...prev, currentStageIndex: 1 }
                : prev
            );
          }, 900)
        );
      }
      if (stages.length > 2) {
        timers.push(
          setTimeout(() => {
            setStageProgress((prev) =>
              prev && prev.action === action && prev.currentStageIndex < 2
                ? { ...prev, currentStageIndex: 2 }
                : prev
            );
          }, 2600)
        );
      }

      const advanceStage = (index: number) => {
        const clamped = Math.max(0, Math.min(index, stages.length - 1));
        setStageProgress((prev) =>
          prev && prev.action === action ? { ...prev, currentStageIndex: clamped } : prev
        );
      };

      try {
        return await fn(advanceStage);
      } catch (err) {
        const errState = toActionError(err, fallbackError);
        setActionErrors((prev) => ({ ...prev, [action]: errState }));
        throw err;
      } finally {
        timers.forEach(clearTimeout);
        inFlightActionsRef.current.delete(action);
        setBusyAction((prev) => (prev === action ? null : prev));
        setStageProgress((prev) => (prev?.action === action ? null : prev));
      }
    },
    [clearActionError]
  );

  useEffect(() => {
    checkServerHealth()
      .then((res) => setGeminiConfigured(res.geminiConfigured))
      .catch(() => setGeminiConfigured(false));

    testFirestoreConnection()
      .then((res) => setFirestoreOnline(res.online))
      .catch(() => setFirestoreOnline(false));
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        if (!user.emailVerified) {
          setFirebaseUser(user);
          setAuthMode('signed_out');
          notify(
            'info',
            'Please verify your email address before accessing cloud persistence, or continue in Demo Mode.'
          );
          return;
        }
        setFirebaseUser(user);
        setAuthMode('firebase');
        localStorage.removeItem(DEMO_ACTIVE_KEY);
        try {
          const loaded = await loadFirestoreWorkspace(
            user.uid,
            user.displayName || 'Student',
            user.email || 'student@example.edu'
          );
          setWorkspace(loaded);
        } catch (err) {
          notify(
            'error',
            err instanceof Error ? err.message : 'Unable to load your workspace from Firestore.'
          );
        }
      } else {
        setFirebaseUser(null);
        const demoWasActive = localStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
        if (demoWasActive) {
          setAuthMode('demo');
          setWorkspace(loadDemoWorkspace());
        } else {
          setAuthMode('signed_out');
          setWorkspace(null);
        }
      }
    });
    return () => unsub();
  }, [notify]);

  const enterDemoMode = useCallback(() => {
    localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
    const demoSnap = loadDemoWorkspace();
    setWorkspace(demoSnap);
    setAuthMode('demo');
    setActiveSection('overview');
    notify('info', 'Demo Mode active. Changes are saved locally in this browser.');
  }, [notify]);

  const logout = useCallback(async () => {
    localStorage.removeItem(DEMO_ACTIVE_KEY);
    if (authMode === 'firebase') {
      await logoutFirebase();
    }
    setWorkspace(null);
    setAuthMode('signed_out');
    setActiveSection('overview');
  }, [authMode]);

  const saveProfile = useCallback(
    async (next: StudentProfile) => {
      if (!workspace) return;
      setBusyAction('save-profile');
      try {
        if (authMode === 'firebase' && firebaseUser) {
          await saveFirestoreProfile(firebaseUser.uid, next);
        }
        updateWorkspace((prev) => ({ ...prev, profile: next }));
        notify('success', 'Student profile and career preferences saved.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to save profile.');
        throw err;
      } finally {
        setBusyAction(null);
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const runResumeAnalysis = useCallback(
    async (fileName: string, extractedText: string, options?: { force?: boolean }) => {
      if (!workspace) return;

      const normalizedIncoming = normalizeTextForCompare(extractedText);
      const existingNormalized = workspace.resumeRecord
        ? normalizeTextForCompare(workspace.resumeRecord.extractedText)
        : '';

      if (
        !options?.force &&
        workspace.resumeRecord &&
        existingNormalized &&
        normalizedIncoming === existingNormalized &&
        workspace.resumeRecord.analysisData
      ) {
        const { updated: autoProfile, changed } = mergeProfileFromResumeAnalysis(
          workspace.profile,
          workspace.resumeRecord.analysisData
        );
        if (changed) {
          if (authMode === 'firebase' && firebaseUser) {
            await saveFirestoreProfile(firebaseUser.uid, autoProfile);
          }
          updateWorkspace((prev) => ({ ...prev, profile: autoProfile }));
        }
        clearActionError('analyze-resume');
        notify('info', 'Resume text is unchanged—reusing your saved resume analysis.');
        return;
      }

      try {
        await runStagedAction(
          'analyze-resume',
          'Analyzing your resume',
          ['Reading Resume', 'Extracting Skills & Context', 'Setting Assessment Requirements'],
          async (advanceStage) => {
            advanceStage(1);
            const rawAnalysis = await analyzeResumeApi(extractedText, workspace.profile);
            advanceStage(2);
            const analysisData = normalizeResumeAnalysisData(rawAnalysis);
            const record: ResumeRecord = {
              id: 'primary',
              uid: workspace.profile.uid,
              fileName,
              extractedText,
              analysisData,
              updatedAtIso: new Date().toISOString(),
            };

            const { updated: autoProfile, changed } = mergeProfileFromResumeAnalysis(
              workspace.profile,
              analysisData
            );
            const syncedSkillGaps = syncResumeSkillsIntoSkillProfile(
              workspace.profile.uid,
              workspace.skillGaps,
              analysisData
            );

            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreResume(firebaseUser.uid, record);
              await saveFirestoreSkillGaps(firebaseUser.uid, syncedSkillGaps);
              if (changed) {
                await saveFirestoreProfile(firebaseUser.uid, autoProfile);
              }
            }

            resumeChangedInSessionRef.current = true;
            lastRoleRecSignatureRef.current = null;
            lastSkillGapSignatureRef.current = null;

            updateWorkspace((prev) => ({
              ...prev,
              profile: changed ? autoProfile : prev.profile,
              resumeRecord: record,
              skillGaps: syncedSkillGaps,
            }));

            notify(
              'success',
              changed
                ? 'Resume analyzed and profile updated. Extracted skills are marked for practical assessment.'
                : 'Resume analyzed. Extracted skills require practical assessment to confirm proficiency.'
            );
          },
          'Resume analysis failed.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Resume analysis failed.');
        throw err;
      }
    },
    [authMode, clearActionError, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const updateResumeRecord = useCallback(
    async (nextData: ResumeAnalysisData) => {
      if (!workspace?.resumeRecord) return;
      setBusyAction('save-resume');
      try {
        const updated: ResumeRecord = {
          ...workspace.resumeRecord,
          analysisData: nextData,
          updatedAtIso: new Date().toISOString(),
        };
        if (authMode === 'firebase' && firebaseUser) {
          await saveFirestoreResume(firebaseUser.uid, updated);
        }
        updateWorkspace((prev) => ({ ...prev, resumeRecord: updated }));
        notify('success', 'Updated resume extraction saved.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to update resume data.');
      } finally {
        setBusyAction(null);
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const generateRoleRecommendations = useCallback(
    async (forceRefresh = false) => {
      if (!workspace) return;

      const currentSig = buildRoleRecSignature(workspace);
      if (
        !forceRefresh &&
        workspace.roleRecommendations.length > 0 &&
        lastRoleRecSignatureRef.current === currentSig
      ) {
        notify('info', 'Your career role recommendations are already up to date.');
        return;
      }

      try {
        await runStagedAction(
          'recommend-roles',
          'Matching career roles to your resume & profile',
          ['Reviewing Resume & Profile', 'Finding Suitable Career Roles', 'Preparing Recommendations'],
          async () => {
            const practicallyAssessedSkills = workspace.skillGaps
              .filter((s) => s.status === 'practically_assessed')
              .map((s) => s.name);

            const res = await recommendRolesApi(
              workspace.profile,
              workspace.resumeRecord?.analysisData ?? null,
              practicallyAssessedSkills
            );

            const roles: RoleRecommendation[] = (Array.isArray(res?.roles) ? res.roles : []).map(
              (r, idx) => {
                const normalized = normalizeRoleRecommendation(
                  {
                    ...r,
                    isSaved: workspace.roleRecommendations.some(
                      (old) => old.title === r.title && old.isSaved
                    ),
                    isTarget: workspace.profile.selectedRoleTitle === r.title,
                  },
                  workspace.profile.uid,
                  idx
                );
                return normalized;
              }
            );

            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreRoles(firebaseUser.uid, roles);
            }
            lastRoleRecSignatureRef.current = currentSig;
            updateWorkspace((prev) => ({ ...prev, roleRecommendations: roles }));
            notify(
              'success',
              `Generated ${roles.length} career role recommendations tailored to your profile.`
            );
          },
          'Unable to recommend roles.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to recommend roles.');
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const toggleSaveRole = useCallback(
    async (roleId: string) => {
      if (!workspace) return;
      const target = workspace.roleRecommendations.find((r) => r.roleId === roleId);
      if (!target) return;
      const nextSaved = !target.isSaved;
      try {
        if (authMode === 'firebase' && firebaseUser) {
          await updateFirestoreRoleFlags(firebaseUser.uid, roleId, { isSaved: nextSaved });
        }
        updateWorkspace((prev) => ({
          ...prev,
          roleRecommendations: prev.roleRecommendations.map((r) =>
            r.roleId === roleId ? { ...r, isSaved: nextSaved } : r
          ),
        }));
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to update saved role.');
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const selectTargetRole = useCallback(
    async (roleId: string, roleTitle: string, options?: { force?: boolean }) => {
      if (!workspace) return;
      const cleanId = sanitizeId(roleId || roleTitle);
      const currentJd = workspace.profile.customJobDescription || '';
      const hasMatchingRequirements =
        !options?.force &&
        workspace.targetRequirement &&
        workspace.targetRequirement.roleId === cleanId &&
        (workspace.targetRequirement.customJdText || '') === currentJd;

      const gapSig = JSON.stringify({
        roleId: cleanId,
        currentJd,
        resumeUpdated: workspace.resumeRecord?.updatedAtIso ?? '',
      });
      const hasMatchingGaps =
        !options?.force &&
        hasMatchingRequirements &&
        workspace.skillGaps.length > 0 &&
        (!resumeChangedInSessionRef.current || lastSkillGapSignatureRef.current === gapSig);

      if (hasMatchingGaps && workspace.profile.selectedRoleId === cleanId) {
        notify('info', `${roleTitle} is already active with up-to-date requirements and skill gaps.`);
        return;
      }

      try {
        await runStagedAction(
          'select-role',
          `Configuring ${roleTitle} career track`,
          ['Mapping Role Requirements', 'Comparing Skill Evidence', 'Building Skill Gap Plan'],
          async (advanceStage) => {
            let reqRecord: TargetRoleRequirement;

            if (hasMatchingRequirements && workspace.targetRequirement) {
              reqRecord = workspace.targetRequirement;
              advanceStage(1);
            } else {
              const requirements = await generateRoleRequirementsApi(
                roleTitle,
                currentJd,
                workspace.profile.experienceLevel
              );
              reqRecord =
                normalizeTargetRequirement(
                  {
                    uid: workspace.profile.uid,
                    roleId: cleanId,
                    roleTitle,
                    customJdText: currentJd,
                    requirements,
                  },
                  workspace.profile.uid
                ) ?? {
                  uid: workspace.profile.uid,
                  roleId: cleanId,
                  roleTitle,
                  customJdText: currentJd,
                  requirements,
                };

              // Save target role & requirements immediately so step 1 is preserved if step 2 fails
              if (authMode === 'firebase' && firebaseUser) {
                await updateFirestoreRoleSelection(firebaseUser.uid, cleanId, roleTitle, currentJd);
                await Promise.all(
                  workspace.roleRecommendations.map((r) =>
                    updateFirestoreRoleFlags(firebaseUser.uid, r.roleId, {
                      isTarget: r.roleId === cleanId || r.title === roleTitle,
                    })
                  )
                );
                await saveFirestoreTargetRequirement(firebaseUser.uid, reqRecord);
              }
              updateWorkspace((prev) => ({
                ...prev,
                profile: {
                  ...prev.profile,
                  selectedRoleId: cleanId,
                  selectedRoleTitle: roleTitle,
                },
                roleRecommendations: prev.roleRecommendations.map((r) => ({
                  ...r,
                  isTarget: r.roleId === cleanId || r.title === roleTitle,
                })),
                targetRequirement: reqRecord,
              }));
              advanceStage(1);
            }

            if (hasMatchingGaps) {
              advanceStage(2);
              notify('success', `Target role set to ${roleTitle}.`);
              return;
            }

            const existingPracticallyAssessed = workspace.skillGaps
              .filter((s) => s.status === 'practically_assessed')
              .map((s) => s.name);
            const existingNeedsImprovement = workspace.skillGaps
              .filter((s) => s.status === 'needs_improvement')
              .map((s) => s.name);
            const existingAssessmentInProgress = workspace.skillGaps
              .filter((s) => s.status === 'assessment_in_progress')
              .map((s) => s.name);
            const existingAssessmentCompleted = workspace.skillGaps
              .filter((s) => s.status === 'assessment_completed')
              .map((s) => s.name);

            advanceStage(2);
            const gapRes = await analyzeSkillGapsApi({
              roleTitle,
              requirements: reqRecord.requirements,
              resumeAnalysis: workspace.resumeRecord?.analysisData ?? null,
              studentProfile: workspace.profile,
              existingPracticallyAssessedSkills: existingPracticallyAssessed,
              existingNeedsImprovementSkills: existingNeedsImprovement,
              existingAssessmentInProgressSkills: existingAssessmentInProgress,
              existingAssessmentCompletedSkills: existingAssessmentCompleted,
            });

            const nextGaps: SkillGapItem[] = mergeReturnedSkillGaps(
              workspace.profile.uid,
              Array.isArray(gapRes?.gaps) ? gapRes.gaps : [],
              workspace.skillGaps
            );

            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreSkillGaps(firebaseUser.uid, nextGaps);
            }
            lastSkillGapSignatureRef.current = gapSig;
            resumeChangedInSessionRef.current = false;

            updateWorkspace((prev) => ({
              ...prev,
              profile: {
                ...prev.profile,
                selectedRoleId: cleanId,
                selectedRoleTitle: roleTitle,
              },
              roleRecommendations: prev.roleRecommendations.map((r) => ({
                ...r,
                isTarget: r.roleId === cleanId || r.title === roleTitle,
              })),
              targetRequirement: reqRecord,
              skillGaps: nextGaps,
            }));
            notify('success', `Target role set to ${roleTitle}. Skill requirements and gaps updated.`);
          },
          'Unable to select target role.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to select target role.');
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const refreshRoleRequirements = useCallback(
    async (customJdText: string) => {
      if (!workspace || !workspace.profile.selectedRoleTitle) return;
      const roleId = sanitizeId(
        workspace.profile.selectedRoleId || workspace.profile.selectedRoleTitle
      );
      const roleTitle = workspace.profile.selectedRoleTitle;
      try {
        await runStagedAction(
          'refresh-requirements',
          `Tailoring requirements for ${roleTitle}`,
          ['Reading Job Description', 'Extracting Role Expectations', 'Updating Requirements'],
          async () => {
            const requirements = await generateRoleRequirementsApi(
              roleTitle,
              customJdText,
              workspace.profile.experienceLevel
            );
            const reqRecord: TargetRoleRequirement =
              normalizeTargetRequirement(
                {
                  uid: workspace.profile.uid,
                  roleId,
                  roleTitle,
                  customJdText,
                  requirements,
                },
                workspace.profile.uid
              ) ?? {
                uid: workspace.profile.uid,
                roleId,
                roleTitle,
                customJdText,
                requirements,
              };
            if (authMode === 'firebase' && firebaseUser) {
              await updateFirestoreRoleSelection(firebaseUser.uid, roleId, roleTitle, customJdText);
              await saveFirestoreTargetRequirement(firebaseUser.uid, reqRecord);
            }
            lastSkillGapSignatureRef.current = null;
            updateWorkspace((prev) => ({
              ...prev,
              profile: { ...prev.profile, customJobDescription: customJdText },
              targetRequirement: reqRecord,
            }));
            notify('success', 'Target role requirements updated for your custom job description.');
          },
          'Failed to update role requirements.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to update role requirements.');
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const generateSkillGaps = useCallback(
    async (forceRefresh = true) => {
      if (!workspace || !workspace.profile.selectedRoleTitle || !workspace.targetRequirement) {
        notify('error', 'Select a target career role first.');
        return;
      }

      const gapSig = JSON.stringify({
        roleId: workspace.targetRequirement.roleId,
        currentJd: workspace.targetRequirement.customJdText || '',
        resumeUpdated: workspace.resumeRecord?.updatedAtIso ?? '',
      });
      if (!forceRefresh && workspace.skillGaps.length > 0 && lastSkillGapSignatureRef.current === gapSig) {
        return;
      }

      try {
        await runStagedAction(
          'skill-gaps',
          'Evaluating your skill gaps',
          ['Reviewing Role Requirements', 'Checking Resume & Assessment Proof', 'Prioritizing Gaps'],
          async () => {
            const existingPracticallyAssessed = workspace.skillGaps
              .filter((s) => s.status === 'practically_assessed')
              .map((s) => s.name);
            const existingNeedsImprovement = workspace.skillGaps
              .filter((s) => s.status === 'needs_improvement')
              .map((s) => s.name);
            const existingAssessmentInProgress = workspace.skillGaps
              .filter((s) => s.status === 'assessment_in_progress')
              .map((s) => s.name);
            const existingAssessmentCompleted = workspace.skillGaps
              .filter((s) => s.status === 'assessment_completed')
              .map((s) => s.name);

            const gapRes = await analyzeSkillGapsApi({
              roleTitle: workspace.profile.selectedRoleTitle,
              requirements: workspace.targetRequirement!.requirements,
              resumeAnalysis: workspace.resumeRecord?.analysisData ?? null,
              studentProfile: workspace.profile,
              existingPracticallyAssessedSkills: existingPracticallyAssessed,
              existingNeedsImprovementSkills: existingNeedsImprovement,
              existingAssessmentInProgressSkills: existingAssessmentInProgress,
              existingAssessmentCompletedSkills: existingAssessmentCompleted,
            });

            const nextGaps: SkillGapItem[] = mergeReturnedSkillGaps(
              workspace.profile.uid,
              Array.isArray(gapRes?.gaps) ? gapRes.gaps : [],
              workspace.skillGaps
            );

            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreSkillGaps(firebaseUser.uid, nextGaps);
            }
            lastSkillGapSignatureRef.current = gapSig;
            resumeChangedInSessionRef.current = false;
            updateWorkspace((prev) => ({ ...prev, skillGaps: nextGaps }));
            notify('success', 'Personalized skill gap analysis refreshed.');
          },
          'Skill gap analysis failed.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Skill gap analysis failed.');
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const toggleSkillPriority = useCallback(
    async (skillId: string) => {
      if (!workspace) return;
      const target = workspace.skillGaps.find((g) => g.skillId === skillId);
      if (!target) return;

      const nextPriority = !target.isPriority;
      if (nextPriority) {
        const activeCount = workspace.skillGaps.filter((g) => g.isPriority).length;
        if (activeCount >= MAX_PRIORITY_ASSESSMENT_SKILLS) {
          notify(
            'info',
            `You can keep up to ${MAX_PRIORITY_ASSESSMENT_SKILLS} priority skills active at once. Unpin one first or start this assessment directly.`
          );
          return;
        }
      }

      try {
        if (authMode === 'firebase' && firebaseUser) {
          await updateFirestoreSkillProgress(firebaseUser.uid, target.skillId, {
            isPriority: nextPriority,
          });
        }
        updateWorkspace((prev) => ({
          ...prev,
          skillGaps: prev.skillGaps.map((g) =>
            g.skillId === target.skillId ? { ...g, isPriority: nextPriority } : g
          ),
        }));
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to update skill priority.');
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const generateOrOpenTraining = useCallback(
    async (skillName: string, difficulty: ExperienceLevel, learningNeeds = '') => {
      if (!workspace) return null;
      const moduleId = sanitizeId(`${skillName}_${difficulty}`);
      const existing = workspace.trainingModules.find((m) => m.moduleId === moduleId);
      if (existing) {
        setActiveTrainingSkill(skillName);
        return existing;
      }

      try {
        return await runStagedAction(
          'generate-training',
          `Preparing ${skillName} training module`,
          ['Structuring Lesson Concepts', 'Building Code Examples', 'Creating Exercises & Assessment'],
          async () => {
            const content = await generateTrainingModuleApi({
              skillName,
              roleTitle: workspace.profile.selectedRoleTitle || 'Software Engineer',
              difficulty,
              learningNeeds,
            });
            const mod: TrainingModuleRecord = normalizeTrainingModule(
              {
                uid: workspace.profile.uid,
                moduleId,
                skillName,
                difficulty,
                moduleContent: content,
                completedLessons: [],
                completedExercises: [],
                assessmentAttempts: 0,
                lastScore: 0,
                passed: false,
              },
              workspace.profile.uid
            );
            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreTrainingModule(firebaseUser.uid, mod);
            }
            updateWorkspace((prev) => ({
              ...prev,
              trainingModules: [...prev.trainingModules, mod],
            }));
            setActiveTrainingSkill(skillName);
            notify('success', `Learning module ready for ${skillName} (${difficulty}).`);
            return mod;
          },
          'Unable to generate training module.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to generate training module.');
        return null;
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const createAndOpenFreshAssessment = useCallback(
    async (cleanName: string, learningNeeds = '') => {
      if (!workspace) return;
      const existingSkill = workspace.skillGaps.find(
        (s) => canonicalizeSkillName(s.name).toLowerCase() === cleanName.toLowerCase()
      );
      const resumeMatch = workspace.resumeRecord?.analysisData.skillClassifications.find(
        (sk) => canonicalizeSkillName(sk.name).toLowerCase() === cleanName.toLowerCase()
      );
      const priorAttempts = workspace.assessmentAttempts.filter(
        (a) => canonicalizeSkillName(a.skillName).toLowerCase() === cleanName.toLowerCase()
      );
      const excludeQuestions = priorAttempts
        .flatMap((a) => a.questions.map((q) => q.prompt))
        .slice(-40);
      const nextAttemptNumber =
        priorAttempts.reduce((max, a) => Math.max(max, a.attemptNumber), 0) + 1;

      setActiveAssessmentSkill(cleanName);
      setActiveSection('assessment');

      try {
        await runStagedAction(
          'generate-assessment',
          `Generating 20-question practical assessment for ${cleanName}`,
          [
            'Designing MCQ & Logic Checks',
            'Building Debugging & Coding Tasks',
            'Securing Answer Key',
          ],
          async (advanceStage) => {
            advanceStage(1);
            const generated = await generateSkillAssessmentApi({
              skillName: cleanName,
              roleTitle: workspace.profile.selectedRoleTitle || 'Software Engineer',
              experienceLevel: workspace.profile.experienceLevel,
              excludeQuestions,
            });
            advanceStage(2);

            const normalizedAttempt = normalizeSkillAssessmentAttempt(
              {
                uid: workspace.profile.uid,
                attemptId: generated.attemptId,
                skillId: sanitizeId(cleanName),
                skillName: cleanName,
                attemptNumber: nextAttemptNumber,
                assessmentVersion: generated.assessmentVersion || 'v2_20q_weighted',
                questions: generated.questions,
                responses: {},
                status: 'in_progress',
                locked: false,
                startedAtIso: new Date().toISOString(),
              },
              workspace.profile.uid
            );
            if (!normalizedAttempt) {
              throw new Error('Generated assessment payload was invalid. Please try again.');
            }

            let nextSkillRecord: SkillGapItem | null = null;
            let createdNew = false;

            if (existingSkill) {
              if (existingSkill.status !== 'practically_assessed') {
                nextSkillRecord = {
                  ...existingSkill,
                  status: 'assessment_in_progress',
                  assessmentResultSummary:
                    'Practical assessment started — complete all 20 questions before evaluation.',
                };
              }
            } else {
              createdNew = true;
              const hasProj = resumeMatch?.classification === 'project_evidence';
              const activePriorityCount = workspace.skillGaps.filter((g) => g.isPriority).length;
              nextSkillRecord = normalizeSkillGapItem(
                {
                  skillId: sanitizeId(cleanName),
                  name: cleanName,
                  category: 'Core',
                  importance: 80,
                  isPriority: activePriorityCount < MAX_PRIORITY_ASSESSMENT_SKILLS,
                  status: 'assessment_in_progress',
                  assessedLevel: 'Not Assessed',
                  resumeMentioned: Boolean(resumeMatch),
                  projectEvidence: hasProj,
                  resumeEvidenceNote: resumeMatch ? `Listed on resume (${cleanName}).` : '',
                  projectEvidenceNote: hasProj
                    ? resumeMatch?.evidenceNote || 'Used in described resume project.'
                    : '',
                  assessmentResultSummary:
                    'Practical assessment started — complete all 20 questions before evaluation.',
                  evidenceSummary:
                    resumeMatch?.evidenceNote || 'Practical assessment started by student.',
                  whyItMatters: `Practical assessment validates real hands-on ability in ${cleanName}.`,
                  learningNeeds:
                    learningNeeds ||
                    `Complete the 20-question practical assessment for ${cleanName}.`,
                  recommendedModuleTitle: `${cleanName} Practical Assessment`,
                  recommendedExercise: `Complete the practical assessment for ${cleanName}.`,
                  relatedProjectOpportunity: `Apply ${cleanName} inside your real-world project.`,
                  trainingCompleted: false,
                  assessmentScore: 0,
                  assessmentAttempts: 0,
                },
                workspace.profile.uid,
                workspace.skillGaps.length
              );
            }

            let updatedResumeRecord: ResumeRecord | null = null;
            if (
              workspace.resumeRecord &&
              resumeMatch &&
              resumeMatch.classification !== 'practically_assessed' &&
              resumeMatch.classification !== 'assessment_in_progress'
            ) {
              updatedResumeRecord = {
                ...workspace.resumeRecord,
                updatedAtIso: new Date().toISOString(),
                analysisData: {
                  ...workspace.resumeRecord.analysisData,
                  skillClassifications:
                    workspace.resumeRecord.analysisData.skillClassifications.map((sk) =>
                      canonicalizeSkillName(sk.name).toLowerCase() === cleanName.toLowerCase()
                        ? { ...sk, classification: 'assessment_in_progress' }
                        : sk
                    ),
                },
              };
            }

            if (authMode === 'firebase' && firebaseUser) {
              await createFirestoreAssessmentAttempt(firebaseUser.uid, normalizedAttempt);
              if (nextSkillRecord) {
                if (createdNew) {
                  await saveFirestoreSingleSkillGap(firebaseUser.uid, nextSkillRecord);
                } else {
                  await updateFirestoreSkillProgress(firebaseUser.uid, nextSkillRecord.skillId, {
                    status: 'assessment_in_progress',
                    assessmentResultSummary: nextSkillRecord.assessmentResultSummary,
                  });
                }
              }
              if (updatedResumeRecord) {
                await saveFirestoreResume(firebaseUser.uid, updatedResumeRecord);
              }
            }

            latestResponsesRef.current[normalizedAttempt.attemptId] = {};
            setActiveAttemptId(normalizedAttempt.attemptId);
            setActiveAssessmentSkill(cleanName);
            updateWorkspace((prev) => ({
              ...prev,
              assessmentAttempts: [normalizedAttempt, ...prev.assessmentAttempts],
              skillGaps: nextSkillRecord
                ? createdNew
                  ? [...prev.skillGaps, nextSkillRecord]
                  : prev.skillGaps.map((s) =>
                      s.skillId === nextSkillRecord!.skillId ? nextSkillRecord! : s
                    )
                : prev.skillGaps,
              resumeRecord: updatedResumeRecord ?? prev.resumeRecord,
            }));
          },
          'Unable to generate practical assessment.'
        );
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Unable to generate practical assessment.'
        );
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const startSkillAssessment = useCallback(
    async (skillName: string, _difficulty?: ExperienceLevel, learningNeeds?: string) => {
      if (!workspace || !skillName.trim()) return;
      const cleanName = canonicalizeSkillName(skillName.trim()) || skillName.trim();
      const skillAttempts = workspace.assessmentAttempts
        .filter((a) => canonicalizeSkillName(a.skillName).toLowerCase() === cleanName.toLowerCase())
        .sort((a, b) => b.attemptNumber - a.attemptNumber);

      // Resume active in-progress or pending-evaluation attempt directly without burning API quota
      const activeOrPending = skillAttempts.find(
        (a) => a.status === 'in_progress' || a.status === 'submitted_pending_evaluation'
      );
      if (activeOrPending) {
        setActiveAssessmentSkill(cleanName);
        setActiveAttemptId(activeOrPending.attemptId);
        setActiveSection('assessment');
        return;
      }

      // If an evaluated attempt exists, open its report in AssessmentView (where Retake is 1 click)
      const latestEvaluated = skillAttempts.find((a) => a.status === 'evaluated');
      if (latestEvaluated) {
        setActiveAssessmentSkill(cleanName);
        setActiveAttemptId(latestEvaluated.attemptId);
        setActiveSection('assessment');
        return;
      }

      // Otherwise immediately generate 20 fresh questions and open direct AssessmentView (no tutorial!)
      await createAndOpenFreshAssessment(cleanName, learningNeeds ?? '');
    },
    [createAndOpenFreshAssessment, workspace]
  );

  const retakeSkillAssessment = useCallback(
    async (skillName: string) => {
      if (!workspace || !skillName.trim()) return;
      const cleanName = canonicalizeSkillName(skillName.trim()) || skillName.trim();
      const existingSkill = workspace.skillGaps.find(
        (s) => canonicalizeSkillName(s.name).toLowerCase() === cleanName.toLowerCase()
      );
      await createAndOpenFreshAssessment(cleanName, existingSkill?.learningNeeds ?? '');
    },
    [createAndOpenFreshAssessment, workspace]
  );

  const saveAssessmentResponse = useCallback(
    (attemptId: string, questionId: string, response: AssessmentResponseItem) => {
      if (!workspace) return;
      const attempt = workspace.assessmentAttempts.find((a) => a.attemptId === attemptId);
      if (!attempt || attempt.locked || attempt.status !== 'in_progress') return;

      const baseResponses = latestResponsesRef.current[attemptId] ?? attempt.responses ?? {};
      const nextResponses: Record<string, AssessmentResponseItem> = {
        ...baseResponses,
        [questionId]: {
          ...response,
          questionId,
          updatedAtIso: new Date().toISOString(),
        },
      };
      latestResponsesRef.current[attemptId] = nextResponses;

      updateWorkspace((prev) => ({
        ...prev,
        assessmentAttempts: prev.assessmentAttempts.map((a) =>
          a.attemptId === attemptId ? { ...a, responses: nextResponses } : a
        ),
      }));

      if (authMode === 'firebase' && firebaseUser) {
        if (responseSaveTimersRef.current[attemptId]) {
          clearTimeout(responseSaveTimersRef.current[attemptId]);
        }
        responseSaveTimersRef.current[attemptId] = setTimeout(() => {
          delete responseSaveTimersRef.current[attemptId];
          const latest = latestResponsesRef.current[attemptId];
          if (latest) {
            void saveFirestoreAssessmentResponses(firebaseUser.uid, attemptId, latest).catch(
              (err) => {
                notify(
                  'error',
                  err instanceof Error ? err.message : 'Unable to sync assessment response.'
                );
              }
            );
          }
        }, 450);
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const submitAndEvaluateAssessment = useCallback(
    async (attemptId: string): Promise<SkillAssessmentAttemptRecord | null> => {
      if (!workspace) return null;
      const attempt = workspace.assessmentAttempts.find((a) => a.attemptId === attemptId);
      if (!attempt) {
        notify('error', 'Assessment attempt could not be found.');
        return null;
      }
      if (attempt.status === 'evaluated') {
        return attempt;
      }

      if (responseSaveTimersRef.current[attemptId]) {
        clearTimeout(responseSaveTimersRef.current[attemptId]);
        delete responseSaveTimersRef.current[attemptId];
      }

      const finalResponses = latestResponsesRef.current[attemptId] ?? attempt.responses ?? {};
      const missingNumbers: number[] = [];
      for (const q of attempt.questions) {
        const resp = finalResponses[q.id];
        if (q.section === 'mcq') {
          if (
            typeof resp?.selectedOptionIndex !== 'number' ||
            !Number.isInteger(resp.selectedOptionIndex) ||
            resp.selectedOptionIndex < 0 ||
            resp.selectedOptionIndex > 3
          ) {
            missingNumbers.push(q.index);
          }
        } else if (!resp?.textAnswer || !resp.textAnswer.trim()) {
          missingNumbers.push(q.index);
        }
      }

      if (missingNumbers.length > 0) {
        const msg = `All 20 questions must be answered before final submission. Unanswered question(s): ${missingNumbers.join(', ')}.`;
        notify('error', msg);
        throw new Error(msg);
      }

      const cleanSkill = canonicalizeSkillName(attempt.skillName) || attempt.skillName;
      const matchingSkillBefore = workspace.skillGaps.find(
        (s) => canonicalizeSkillName(s.name).toLowerCase() === cleanSkill.toLowerCase()
      );
      const submittedAtIso = attempt.submittedAtIso || new Date().toISOString();
      const submittedSummary =
        'All 20 responses submitted — awaiting completed AI evaluation before final verification.';

      try {
        return await runStagedAction(
          'evaluate-assessment',
          `Evaluating your 20-question ${cleanSkill} assessment`,
          [
            'Locking Submitted Responses',
            'Grading MCQ, Logic, Debugging & Coding',
            'Generating Level & Targeted Learning Plan',
          ],
          async (advanceStage) => {
            if (attempt.status === 'in_progress') {
              if (authMode === 'firebase' && firebaseUser) {
                await lockFirestoreAssessmentSubmission(
                  firebaseUser.uid,
                  attemptId,
                  finalResponses,
                  submittedAtIso
                );
                if (
                  matchingSkillBefore &&
                  matchingSkillBefore.status !== 'practically_assessed'
                ) {
                  await updateFirestoreSkillProgress(firebaseUser.uid, matchingSkillBefore.skillId, {
                    status: 'assessment_completed',
                    assessmentResultSummary: submittedSummary,
                  });
                }
              }

              updateWorkspace((prev) => ({
                ...prev,
                assessmentAttempts: prev.assessmentAttempts.map((a) =>
                  a.attemptId === attemptId
                    ? {
                        ...a,
                        responses: finalResponses,
                        status: 'submitted_pending_evaluation',
                        locked: true,
                        submittedAtIso,
                      }
                    : a
                ),
                skillGaps: prev.skillGaps.map((s) =>
                  matchingSkillBefore &&
                  s.skillId === matchingSkillBefore.skillId &&
                  s.status !== 'practically_assessed'
                    ? {
                        ...s,
                        status: 'assessment_completed',
                        assessmentResultSummary: submittedSummary,
                      }
                    : s
                ),
                resumeRecord: prev.resumeRecord
                  ? {
                      ...prev.resumeRecord,
                      analysisData: {
                        ...prev.resumeRecord.analysisData,
                        skillClassifications:
                          prev.resumeRecord.analysisData.skillClassifications.map((sk) =>
                            canonicalizeSkillName(sk.name).toLowerCase() ===
                              cleanSkill.toLowerCase() &&
                            sk.classification !== 'practically_assessed'
                              ? { ...sk, classification: 'assessment_completed' }
                              : sk
                          ),
                      },
                    }
                  : null,
              }));
            }

            advanceStage(1);
            const result = await evaluateSkillAssessmentApi({
              attemptId,
              skillName: cleanSkill,
              questions: attempt.questions,
              responses: finalResponses,
            });
            advanceStage(2);

            const evaluatedAttempt: SkillAssessmentAttemptRecord =
              normalizeSkillAssessmentAttempt(
                {
                  ...attempt,
                  responses: finalResponses,
                  status: 'evaluated',
                  locked: true,
                  submittedAtIso,
                  evaluatedAtIso: result.evaluatedAtIso,
                  evaluationMethodNote: result.evaluationMethodNote,
                  sectionScores: result.sectionScores,
                  finalScore: result.finalScore,
                  assessedLevel: result.assessedLevel,
                  recommendedStatus: result.recommendedStatus,
                  strengths: result.strengths,
                  areasForImprovement: result.areasForImprovement,
                  recommendedNextSteps: result.recommendedNextSteps,
                  targetedLearningPlan: result.targetedLearningPlan,
                  questionOutcomes: result.questionOutcomes,
                },
                workspace.profile.uid
              ) ?? {
                ...attempt,
                responses: finalResponses,
                status: 'evaluated',
                locked: true,
                submittedAtIso,
                evaluatedAtIso: result.evaluatedAtIso,
                evaluationMethodNote: result.evaluationMethodNote,
                sectionScores: result.sectionScores,
                finalScore: result.finalScore,
                assessedLevel: result.assessedLevel,
                recommendedStatus: result.recommendedStatus,
                strengths: result.strengths,
                areasForImprovement: result.areasForImprovement,
                recommendedNextSteps: result.recommendedNextSteps,
                targetedLearningPlan: result.targetedLearningPlan,
                questionOutcomes: result.questionOutcomes,
              };

            const nextStatus: SkillVerificationStatus = result.recommendedStatus;
            const resultSummaryText = `${result.assessedLevel} (${result.finalScore}%): MCQ ${result.sectionScores.mcq}%, Logic ${result.sectionScores.logicalThinking}%, Debug ${result.sectionScores.debugging}%, Coding ${result.sectionScores.coding}%.`.slice(
              0,
              580
            );
            const evidenceText = `20-question practical assessment evaluated (${result.assessedLevel}, ${result.finalScore}%).`;
            const priorEvaluatedCount = workspace.assessmentAttempts.filter(
              (a) =>
                canonicalizeSkillName(a.skillName).toLowerCase() === cleanSkill.toLowerCase() &&
                a.status === 'evaluated'
            ).length;
            const nextAttemptsCount = Math.max(
              (matchingSkillBefore?.assessmentAttempts ?? 0) + 1,
              priorEvaluatedCount + 1
            );

            let createdSkillRecord: SkillGapItem | null = null;
            if (!matchingSkillBefore) {
              const resumeMatch = workspace.resumeRecord?.analysisData.skillClassifications.find(
                (sk) =>
                  canonicalizeSkillName(sk.name).toLowerCase() === cleanSkill.toLowerCase()
              );
              const activePriorityCount = workspace.skillGaps.filter((g) => g.isPriority).length;
              createdSkillRecord = normalizeSkillGapItem(
                {
                  skillId: sanitizeId(cleanSkill),
                  name: cleanSkill,
                  category: 'Core',
                  importance: 80,
                  isPriority: activePriorityCount < MAX_PRIORITY_ASSESSMENT_SKILLS,
                  status: nextStatus,
                  assessedLevel: result.assessedLevel,
                  resumeMentioned: Boolean(resumeMatch),
                  projectEvidence: resumeMatch?.classification === 'project_evidence',
                  resumeEvidenceNote: resumeMatch ? `Listed on resume (${cleanSkill}).` : '',
                  projectEvidenceNote:
                    resumeMatch?.classification === 'project_evidence'
                      ? resumeMatch.evidenceNote || 'Supporting project context in resume.'
                      : '',
                  assessmentResultSummary: resultSummaryText,
                  evidenceSummary: evidenceText,
                  whyItMatters: `Evaluated via 20-question practical skill assessment.`,
                  learningNeeds: result.passed
                    ? 'Passed practical assessment. Continue applying in real-world projects.'
                    : result.recommendedNextSteps[0] ||
                      'Review targeted section recommendations and retake the assessment.',
                  recommendedModuleTitle: `${cleanSkill} Targeted Training`,
                  recommendedExercise:
                    result.targetedLearningPlan[0]?.practiceTasks[0] ||
                    `Practice weak sections in ${cleanSkill}.`,
                  relatedProjectOpportunity: `Apply ${cleanSkill} in a real-world project.`,
                  trainingCompleted: result.passed,
                  assessmentScore: result.finalScore,
                  assessmentAttempts: nextAttemptsCount,
                },
                workspace.profile.uid,
                workspace.skillGaps.length
              );
            }

            let updatedResumeRecord: ResumeRecord | null = null;
            if (workspace.resumeRecord) {
              const hasMatch = workspace.resumeRecord.analysisData.skillClassifications.some(
                (sk) =>
                  canonicalizeSkillName(sk.name).toLowerCase() === cleanSkill.toLowerCase()
              );
              if (hasMatch) {
                updatedResumeRecord = {
                  ...workspace.resumeRecord,
                  updatedAtIso: new Date().toISOString(),
                  analysisData: {
                    ...workspace.resumeRecord.analysisData,
                    skillClassifications:
                      workspace.resumeRecord.analysisData.skillClassifications.map((sk) =>
                        canonicalizeSkillName(sk.name).toLowerCase() === cleanSkill.toLowerCase()
                          ? {
                              ...sk,
                              classification: nextStatus,
                              evidenceNote: `${result.assessedLevel} (${result.finalScore}%) via 20-question practical assessment.`,
                            }
                          : sk
                      ),
                  },
                };
              }
            }

            if (authMode === 'firebase' && firebaseUser) {
              await finalizeFirestoreAssessmentEvaluation(firebaseUser.uid, evaluatedAttempt);
              if (matchingSkillBefore) {
                await updateFirestoreSkillProgress(firebaseUser.uid, matchingSkillBefore.skillId, {
                  status: nextStatus,
                  assessedLevel: result.assessedLevel,
                  trainingCompleted: result.passed,
                  assessmentScore: result.finalScore,
                  assessmentAttempts: nextAttemptsCount,
                  assessmentResultSummary: resultSummaryText,
                  evidenceSummary: evidenceText,
                });
              } else if (createdSkillRecord) {
                await saveFirestoreSingleSkillGap(firebaseUser.uid, createdSkillRecord);
              }
              if (updatedResumeRecord) {
                await saveFirestoreResume(firebaseUser.uid, updatedResumeRecord);
              }
            }

            updateWorkspace((prev) => ({
              ...prev,
              assessmentAttempts: prev.assessmentAttempts.map((a) =>
                a.attemptId === attemptId ? evaluatedAttempt : a
              ),
              skillGaps: matchingSkillBefore
                ? prev.skillGaps.map((s) =>
                    s.skillId === matchingSkillBefore.skillId
                      ? {
                          ...s,
                          status: nextStatus,
                          assessedLevel: result.assessedLevel,
                          trainingCompleted: result.passed,
                          assessmentScore: result.finalScore,
                          assessmentAttempts: nextAttemptsCount,
                          assessmentResultSummary: resultSummaryText,
                          evidenceSummary: evidenceText,
                        }
                      : s
                  )
                : createdSkillRecord
                ? [...prev.skillGaps, createdSkillRecord]
                : prev.skillGaps,
              resumeRecord: updatedResumeRecord ?? prev.resumeRecord,
            }));

            notify(
              result.passed ? 'success' : 'info',
              result.passed
                ? `${cleanSkill} passed (${result.finalScore}%) — ${result.assessedLevel}.`
                : `${cleanSkill} scored ${result.finalScore}% (${result.assessedLevel}). Review your targeted learning plan.`
            );
            return evaluatedAttempt;
          },
          'Assessment evaluation failed. Your 20 responses remain saved and locked—click Retry Evaluation.'
        );
      } catch (err) {
        notify(
          'error',
          err instanceof Error
            ? err.message
            : 'Assessment evaluation failed. Your responses are safely preserved.'
        );
        return null;
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const retryAssessmentEvaluation = useCallback(
    async (attemptId: string) => {
      return submitAndEvaluateAssessment(attemptId);
    },
    [submitAndEvaluateAssessment]
  );

  const saveTrainingModuleState = useCallback(
    async (mod: TrainingModuleRecord) => {
      if (!workspace) return;
      try {
        if (authMode === 'firebase' && firebaseUser) {
          await saveFirestoreTrainingModule(firebaseUser.uid, mod);
        }
        updateWorkspace((prev) => ({
          ...prev,
          trainingModules: prev.trainingModules.map((m) =>
            m.moduleId === mod.moduleId ? mod : m
          ),
        }));
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to save training progress.');
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const evaluateTrainingAssessment = useCallback(
    async ({
      module,
      quizScorePercent,
      studentSubmission,
    }: {
      module: TrainingModuleRecord;
      quizScorePercent: number;
      studentSubmission: string;
    }) => {
      if (!workspace) {
        throw new Error('Workspace unavailable.');
      }
      try {
        return await runStagedAction(
          'evaluate-training',
          `Evaluating your ${module.skillName} solution`,
          ['Recording Assessment Submission', 'Reviewing Practical Solution', 'Assigning Assessed Skill Level'],
          async (advanceStage) => {
            const canonicalModuleSkill = canonicalizeSkillName(module.skillName) || module.skillName;
            const matchingSkillBefore = workspace.skillGaps.find(
              (s) =>
                canonicalizeSkillName(s.name).toLowerCase() === canonicalModuleSkill.toLowerCase()
            );

            // Phase 1: Record 'assessment_completed' BEFORE AI evaluation completes
            const submittedSummary =
              'Assessment submitted — awaiting completed AI evaluation before final verification.';
            if (matchingSkillBefore && matchingSkillBefore.status !== 'practically_assessed') {
              if (authMode === 'firebase' && firebaseUser) {
                await updateFirestoreSkillProgress(firebaseUser.uid, matchingSkillBefore.skillId, {
                  status: 'assessment_completed',
                  assessmentResultSummary: submittedSummary,
                });
              }
              updateWorkspace((prev) => ({
                ...prev,
                skillGaps: prev.skillGaps.map((s) =>
                  s.skillId === matchingSkillBefore.skillId
                    ? {
                        ...s,
                        status: 'assessment_completed',
                        assessmentResultSummary: submittedSummary,
                      }
                    : s
                ),
                resumeRecord: prev.resumeRecord
                  ? {
                      ...prev.resumeRecord,
                      analysisData: {
                        ...prev.resumeRecord.analysisData,
                        skillClassifications:
                          prev.resumeRecord.analysisData.skillClassifications.map((sk) =>
                            canonicalizeSkillName(sk.name).toLowerCase() ===
                              canonicalModuleSkill.toLowerCase() &&
                            sk.classification !== 'practically_assessed'
                              ? { ...sk, classification: 'assessment_completed' }
                              : sk
                          ),
                      },
                    }
                  : null,
              }));
            }

            advanceStage(1);
            const result = await evaluateTrainingSubmissionApi({
              skillName: module.skillName,
              practicalPrompt: module.moduleContent.practicalAssessment.prompt,
              evaluationCriteria: module.moduleContent.practicalAssessment.evaluationCriteria,
              studentSubmission,
              quizScorePercent,
            });
            advanceStage(2);

            const nextStatus: SkillVerificationStatus = result.passed
              ? 'practically_assessed'
              : 'needs_improvement';
            const nextLevel: AssessedSkillLevel =
              result.assessedLevel || deriveAssessedLevel(result.overallScore, result.passed);
            const resultSummaryText = `${nextLevel} (${result.overallScore}/100): ${result.feedbackSummary}`.slice(
              0,
              580
            );

            const nextMod: TrainingModuleRecord = {
              ...module,
              assessmentAttempts: module.assessmentAttempts + 1,
              lastScore: result.overallScore,
              passed: result.passed,
              assessedLevel: nextLevel,
            };

            let createdSkillRecord: SkillGapItem | null = null;
            if (!matchingSkillBefore) {
              const resumeMatch = workspace.resumeRecord?.analysisData.skillClassifications.find(
                (sk) =>
                  canonicalizeSkillName(sk.name).toLowerCase() ===
                  canonicalModuleSkill.toLowerCase()
              );
              const activePriorityCount = workspace.skillGaps.filter((g) => g.isPriority).length;
              createdSkillRecord = normalizeSkillGapItem(
                {
                  skillId: sanitizeId(canonicalModuleSkill),
                  name: canonicalModuleSkill,
                  category: 'Core',
                  importance: 80,
                  isPriority: activePriorityCount < MAX_PRIORITY_ASSESSMENT_SKILLS,
                  status: nextStatus,
                  assessedLevel: nextLevel,
                  resumeMentioned: Boolean(resumeMatch),
                  projectEvidence: resumeMatch?.classification === 'project_evidence',
                  resumeEvidenceNote: resumeMatch
                    ? `Listed on resume (${canonicalModuleSkill}).`
                    : '',
                  projectEvidenceNote:
                    resumeMatch?.classification === 'project_evidence'
                      ? resumeMatch.evidenceNote || 'Supporting project context in resume.'
                      : '',
                  assessmentResultSummary: resultSummaryText,
                  evidenceSummary: `Practical assessment evaluated (${nextLevel}, ${result.overallScore}/100).`,
                  whyItMatters: `Evaluated via ${module.difficulty} practical skill assessment.`,
                  learningNeeds: result.passed
                    ? 'Passed practical assessment. Continue applying in real-world projects.'
                    : result.revisionGuidance,
                  recommendedModuleTitle: `${canonicalModuleSkill} Module`,
                  recommendedExercise: module.moduleContent.practicalAssessment.prompt.slice(0, 240),
                  relatedProjectOpportunity: `Apply ${canonicalModuleSkill} in a project workspace.`,
                  trainingCompleted: result.passed,
                  assessmentScore: result.overallScore,
                  assessmentAttempts: 1,
                },
                workspace.profile.uid,
                workspace.skillGaps.length
              );
            }

            let updatedResumeRecord: ResumeRecord | null = null;
            if (workspace.resumeRecord) {
              const hasMatch = workspace.resumeRecord.analysisData.skillClassifications.some(
                (sk) =>
                  canonicalizeSkillName(sk.name).toLowerCase() ===
                  canonicalModuleSkill.toLowerCase()
              );
              if (hasMatch) {
                updatedResumeRecord = {
                  ...workspace.resumeRecord,
                  updatedAtIso: new Date().toISOString(),
                  analysisData: {
                    ...workspace.resumeRecord.analysisData,
                    skillClassifications:
                      workspace.resumeRecord.analysisData.skillClassifications.map((sk) =>
                        canonicalizeSkillName(sk.name).toLowerCase() ===
                        canonicalModuleSkill.toLowerCase()
                          ? {
                              ...sk,
                              classification: nextStatus,
                              evidenceNote: `${nextLevel} (${result.overallScore}/100) via practical assessment.`,
                            }
                          : sk
                      ),
                  },
                };
              }
            }

            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreTrainingModule(firebaseUser.uid, nextMod);
              if (matchingSkillBefore) {
                await updateFirestoreSkillProgress(firebaseUser.uid, matchingSkillBefore.skillId, {
                  status: nextStatus,
                  assessedLevel: nextLevel,
                  trainingCompleted: result.passed,
                  assessmentScore: result.overallScore,
                  assessmentAttempts: matchingSkillBefore.assessmentAttempts + 1,
                  assessmentResultSummary: resultSummaryText,
                  evidenceSummary: `Practical assessment evaluated (${nextLevel}, ${result.overallScore}/100).`,
                });
              } else if (createdSkillRecord) {
                await saveFirestoreSingleSkillGap(firebaseUser.uid, createdSkillRecord);
              }
              if (updatedResumeRecord) {
                await saveFirestoreResume(firebaseUser.uid, updatedResumeRecord);
              }
            }

            updateWorkspace((prev) => ({
              ...prev,
              trainingModules: prev.trainingModules.map((m) =>
                m.moduleId === nextMod.moduleId ? nextMod : m
              ),
              skillGaps: matchingSkillBefore
                ? prev.skillGaps.map((s) =>
                    s.skillId === matchingSkillBefore.skillId
                      ? {
                          ...s,
                          status: nextStatus,
                          assessedLevel: nextLevel,
                          trainingCompleted: result.passed,
                          assessmentScore: result.overallScore,
                          assessmentAttempts: s.assessmentAttempts + 1,
                          assessmentResultSummary: resultSummaryText,
                          evidenceSummary: `Practical assessment evaluated (${nextLevel}, ${result.overallScore}/100).`,
                        }
                      : s
                  )
                : createdSkillRecord
                ? [...prev.skillGaps, createdSkillRecord]
                : prev.skillGaps,
              resumeRecord: updatedResumeRecord ?? prev.resumeRecord,
            }));

            notify(
              result.passed ? 'success' : 'info',
              result.passed
                ? `${module.skillName} passed! Assessed level: ${nextLevel} (${result.overallScore}/100).`
                : `${module.skillName} needs improvement (${result.overallScore}/100). Review tutor feedback below.`
            );
            return result;
          },
          'Assessment evaluation failed.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Assessment evaluation failed.');
        throw err;
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const generateProjectRecommendations = useCallback(
    async (excludeExisting = false) => {
      if (!workspace) return;
      try {
        await runStagedAction(
          'recommend-projects',
          'Designing domain-grounded projects for your skill gaps',
          ['Reviewing Target Role & Gaps', 'Drafting Real-World Scenarios', 'Preparing Tech Stacks & Milestones'],
          async () => {
            const excludeTitles = excludeExisting ? workspace.projects.map((p) => p.title) : [];
            const res = await recommendProjectsApi({
              roleTitle: workspace.profile.selectedRoleTitle || 'Full Stack Developer',
              studentProfile: workspace.profile,
              skillGaps: workspace.skillGaps,
              excludeTitles,
            });

            const newRecords: ProjectRecord[] = (
              Array.isArray(res?.projects) ? res.projects : []
            ).map((spec, idx) => {
              const id = sanitizeId(spec?.projectId || `${spec?.title || 'project'}_${idx}_${Date.now()}`);
              return normalizeProjectRecord(
                {
                  uid: workspace.profile.uid,
                  projectId: id,
                  title: spec?.title,
                  domain: spec?.domain,
                  difficultyLevel: spec?.difficultyLevel,
                  isSaved: false,
                  isSelected: false,
                  projectSpec: spec,
                },
                workspace.profile.uid
              );
            });

            const keptProjects = workspace.projects.filter((p) => p.isSaved || p.isSelected);
            const merged = [...keptProjects];
            for (const rec of newRecords) {
              if (!merged.some((m) => m.title.toLowerCase() === rec.title.toLowerCase())) {
                merged.push(rec);
              }
            }

            if (authMode === 'firebase' && firebaseUser) {
              await Promise.all(newRecords.map((p) => saveFirestoreProject(firebaseUser.uid, p)));
            }
            updateWorkspace((prev) => ({ ...prev, projects: merged }));
            notify(
              'success',
              'Generated 3 domain-authentic real-world projects (Beginner, Intermediate, Advanced).'
            );
          },
          'Unable to generate project recommendations.'
        );
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Unable to generate project recommendations.'
        );
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const toggleSaveProject = useCallback(
    async (projectId: string) => {
      if (!workspace) return;
      const target = workspace.projects.find((p) => p.projectId === projectId);
      if (!target) return;
      const updated: ProjectRecord = { ...target, isSaved: !target.isSaved };
      try {
        if (authMode === 'firebase' && firebaseUser) {
          await saveFirestoreProject(firebaseUser.uid, updated);
        }
        updateWorkspace((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => (p.projectId === projectId ? updated : p)),
        }));
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to save project.');
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const selectProjectAndInitWorkspace = useCallback(
    async (projectId: string) => {
      if (!workspace) return;
      const target = workspace.projects.find((p) => p.projectId === projectId);
      if (!target) return;

      if (target.workspaceData) {
        const updatedProjects = workspace.projects.map((p) => {
          if (p.projectId === projectId) return { ...p, isSelected: true };
          return p.isSelected ? { ...p, isSelected: false } : p;
        });
        try {
          if (authMode === 'firebase' && firebaseUser) {
            await updateFirestoreSelectedProject(firebaseUser.uid, projectId);
          }
          updateWorkspace((prev) => ({
            ...prev,
            profile: { ...prev.profile, selectedProjectId: projectId },
            projects: updatedProjects,
          }));
          setActiveSection('workspace');
        } catch (err) {
          notify('error', err instanceof Error ? err.message : 'Unable to switch active project.');
        }
        return;
      }

      try {
        await runStagedAction(
          'init-workspace',
          `Setting up workspace for "${target.title}"`,
          ['Planning Tech Architecture', 'Designing Database & APIs', 'Generating Milestone Tasks'],
          async () => {
            const generated = await generateProjectWorkspaceApi(
              target.projectSpec,
              workspace.profile.selectedRoleTitle || target.projectSpec.relevantJobRole
            );
            const workspaceData: ProjectWorkspaceData = normalizeProjectWorkspaceData({
              overview: generated?.overview,
              technologyPlanning: generated?.technologyPlanning,
              architecture: generated?.architecture,
              milestones: Array.isArray(generated?.milestones)
                ? generated.milestones.map((m) => ({
                    ...m,
                    tasks: Array.isArray(m?.tasks)
                      ? m.tasks.map((t) => ({ ...t, status: 'pending' as const }))
                      : [],
                  }))
                : [],
              mentorHistory: [],
              submission: {
                githubUrl: '',
                deploymentUrl: '',
                readmeText: '',
                sourceCodeNotes: '',
                testResultsText: '',
                screenshotsNotes: '',
              },
            });

            const updatedProjects = workspace.projects.map((p) => {
              if (p.projectId === projectId) {
                return { ...p, isSelected: true, workspaceData };
              }
              return p.isSelected ? { ...p, isSelected: false } : p;
            });

            if (authMode === 'firebase' && firebaseUser) {
              await updateFirestoreSelectedProject(firebaseUser.uid, projectId);
              await Promise.all(
                updatedProjects
                  .filter(
                    (p) =>
                      p.projectId === projectId || p.projectId === workspace.profile.selectedProjectId
                  )
                  .map((p) => saveFirestoreProject(firebaseUser.uid, p))
              );
            }

            updateWorkspace((prev) => ({
              ...prev,
              profile: { ...prev.profile, selectedProjectId: projectId },
              projects: updatedProjects,
            }));
            setActiveSection('workspace');
            notify('success', `Workspace ready for "${target.title}".`);
          },
          'Failed to initialize project workspace.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to initialize project workspace.');
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const updateProjectWorkspace = useCallback(
    async (projectId: string, workspaceData: ProjectWorkspaceData) => {
      if (!workspace) return;
      const target = workspace.projects.find((p) => p.projectId === projectId);
      if (!target) return;
      const updated: ProjectRecord = { ...target, workspaceData };
      try {
        if (authMode === 'firebase' && firebaseUser) {
          await saveFirestoreProject(firebaseUser.uid, updated);
        }
        updateWorkspace((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => (p.projectId === projectId ? updated : p)),
        }));
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to save workspace changes.');
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const evaluateProjectSubmission = useCallback(
    async (projectId: string, submission: ProjectWorkspaceData['submission']) => {
      if (!workspace) throw new Error('Workspace unavailable.');
      const target = workspace.projects.find((p) => p.projectId === projectId);
      if (!target || !target.workspaceData) {
        throw new Error('Selected project workspace not found.');
      }
      try {
        return await runStagedAction(
          'evaluate-project',
          `Reviewing "${target.title}" against 12 engineering criteria`,
          ['Inspecting Submitted Artifacts', 'Scoring Architecture & Code Quality', 'Compiling Review Checklist'],
          async () => {
            const rawReport = await evaluateProjectApi({
              projectSpec: target.projectSpec,
              submission,
            });
            const report = normalizeProjectEvaluationReport(rawReport) ?? rawReport;
            const updated: ProjectRecord = {
              ...target,
              workspaceData: { ...target.workspaceData!, submission },
              evaluationReport: report,
            };
            // Project evaluation can record supporting project_evidence for unassessed skills,
            // but NEVER marks a skill as practically_assessed.
            const techStackKeys = new Set(
              (target.projectSpec.recommendedTechStack ?? []).map((t) =>
                canonicalizeSkillName(t).toLowerCase()
              )
            );
            const skillsToUpdate = workspace.skillGaps.filter(
              (s) =>
                techStackKeys.has(canonicalizeSkillName(s.name).toLowerCase()) &&
                (s.status === 'assessment_required' || s.status === 'resume_mentioned')
            );
            const projectNote = `Applied in project "${target.title}" — practical assessment still required.`;

            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreProject(firebaseUser.uid, updated);
              await Promise.all(
                skillsToUpdate.map((s) =>
                  updateFirestoreSkillProgress(firebaseUser.uid, s.skillId, {
                    status: 'project_evidence',
                    projectEvidence: true,
                    projectEvidenceNote: projectNote,
                    evidenceSummary: projectNote,
                  })
                )
              );
            }
            updateWorkspace((prev) => ({
              ...prev,
              projects: prev.projects.map((p) => (p.projectId === projectId ? updated : p)),
              skillGaps: prev.skillGaps.map((s) =>
                skillsToUpdate.some((u) => u.skillId === s.skillId)
                  ? {
                      ...s,
                      status: 'project_evidence',
                      projectEvidence: true,
                      projectEvidenceNote: projectNote,
                      evidenceSummary: projectNote,
                    }
                  : s
              ),
            }));
            notify(
              'success',
              'Project rubric evaluation completed. Supporting project evidence recorded (practical assessment still required for skills).'
            );
            return report;
          },
          'Project evaluation failed.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Project evaluation failed.');
        throw err;
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const generateEnhancedResume = useCallback(async () => {
    if (!workspace) return;
    try {
      await runStagedAction(
        'enhance-resume',
        'Drafting evidence-backed resume enhancements',
        ['Gathering Assessed Skills & Projects', 'Writing Factual Impact Bullets', 'Building Completeness Checklist'],
        async () => {
          const targetRoleTitle = workspace.profile.selectedRoleTitle || 'Software Engineer';
          const completedProjects = workspace.projects
            .filter((p) => p.isSelected || p.evaluationReport)
            .map((p) => ({
              title: p.title,
              techStack: p.projectSpec.recommendedTechStack,
              features: p.projectSpec.coreFeatures,
              completedTasks:
                p.workspaceData?.milestones
                  .flatMap((m) => m.tasks)
                  .filter((t) => t.status === 'completed')
                  .map((t) => t.title) ?? [],
              evaluationStrengths: p.evaluationReport?.aiAssistedReview.strengths ?? [],
            }));
          const practicallyAssessedSkills = workspace.skillGaps
            .filter((s) => s.status === 'practically_assessed')
            .map((s) => `${s.name} (${s.assessedLevel})`);

          const enhanced = await enhanceResumeApi({
            targetRoleTitle,
            studentProfile: workspace.profile,
            resumeAnalysis: workspace.resumeRecord?.analysisData ?? null,
            completedProjects,
            practicallyAssessedSkills,
          });

          const draft: ResumeDraft =
            normalizeResumeDraft(
              {
                uid: workspace.profile.uid,
                draftId: 'current',
                targetRoleTitle,
                ...enhanced,
              },
              workspace.profile.uid
            ) ?? {
              uid: workspace.profile.uid,
              draftId: 'current',
              targetRoleTitle,
              ...enhanced,
            };
          if (authMode === 'firebase' && firebaseUser) {
            await saveFirestoreResumeDraft(firebaseUser.uid, draft);
          }
          updateWorkspace((prev) => ({ ...prev, resumeDraft: draft }));
          notify('success', 'Evidence-backed resume enhancement generated.');
        },
        'Unable to generate resume enhancement.'
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Unable to generate resume enhancement.'
      );
    }
  }, [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]);

  const saveResumeDraftEdits = useCallback(
    async (draft: ResumeDraft) => {
      if (!workspace) return;
      setBusyAction('save-resume-draft');
      try {
        if (authMode === 'firebase' && firebaseUser) {
          await saveFirestoreResumeDraft(firebaseUser.uid, draft);
        }
        updateWorkspace((prev) => ({ ...prev, resumeDraft: draft }));
        notify('success', 'Resume draft saved.');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Unable to save resume draft.');
      } finally {
        setBusyAction(null);
      }
    },
    [authMode, firebaseUser, notify, updateWorkspace, workspace]
  );

  const generateInterviewPrep = useCallback(async () => {
    if (!workspace) return;
    try {
      await runStagedAction(
        'interview-prep',
        'Preparing role & project interview questions',
        ['Reviewing Target Role & Skill Profile', 'Analyzing Your Project Architecture', 'Creating Answer Frameworks'],
        async () => {
          const targetRoleTitle = workspace.profile.selectedRoleTitle || 'Software Engineer';
          const projectSummaries = workspace.projects
            .filter((p) => p.isSelected || p.isSaved)
            .map((p) => ({
              title: p.title,
              problem: p.projectSpec.realWorldProblemStatement,
              techStack: p.projectSpec.recommendedTechStack,
              architecture: p.workspaceData?.architecture?.systemArchitecture ?? '',
            }));

          const res = await generateInterviewPrepApi({
            targetRoleTitle,
            studentProfile: workspace.profile,
            skills: workspace.skillGaps,
            projects: projectSummaries,
          });

          const prep: InterviewPrepRecord =
            normalizeInterviewPrep(
              {
                uid: workspace.profile.uid,
                prepId: 'current',
                targetRoleTitle,
                prepData: { questions: res?.questions ?? [] },
                practiceHistory: workspace.interviewPrep?.practiceHistory ?? [],
              },
              workspace.profile.uid
            ) ?? {
              uid: workspace.profile.uid,
              prepId: 'current',
              targetRoleTitle,
              prepData: { questions: res.questions },
              practiceHistory: workspace.interviewPrep?.practiceHistory ?? [],
            };
          if (authMode === 'firebase' && firebaseUser) {
            await saveFirestoreInterviewPrep(firebaseUser.uid, prep);
          }
          updateWorkspace((prev) => ({ ...prev, interviewPrep: prep }));
          notify('success', 'Role-specific and project-specific interview guide generated.');
        },
        'Failed to generate interview prep.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate interview prep.');
    }
  }, [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]);

  const submitInterviewPractice = useCallback(
    async (questionId: string, studentAnswer: string) => {
      if (!workspace?.interviewPrep) return;
      const question = workspace.interviewPrep.prepData.questions.find(
        (q) => q.id === questionId
      );
      if (!question) return;
      try {
        await runStagedAction(
          'evaluate-interview',
          'Evaluating your interview response',
          ['Checking Technical Accuracy', 'Identifying Missing Details', 'Preparing Improvement Tips'],
          async () => {
            const feedback = await evaluateInterviewAnswerApi(question, studentAnswer);
            const entry = {
              questionId,
              questionText: question.question,
              studentAnswer,
              feedback,
              timestampIso: new Date().toISOString(),
            };
            const updatedPrep: InterviewPrepRecord = {
              ...workspace.interviewPrep!,
              practiceHistory: [
                entry,
                ...workspace.interviewPrep!.practiceHistory.filter((h) => h.questionId !== questionId),
              ],
            };
            if (authMode === 'firebase' && firebaseUser) {
              await saveFirestoreInterviewPrep(firebaseUser.uid, updatedPrep);
            }
            updateWorkspace((prev) => ({ ...prev, interviewPrep: updatedPrep }));
            notify('success', 'Interview answer evaluated.');
          },
          'Interview evaluation failed.'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Interview evaluation failed.');
      }
    },
    [authMode, firebaseUser, notify, runStagedAction, updateWorkspace, workspace]
  );

  const resetWorkspaceData = useCallback(async () => {
    try {
      if (authMode === 'demo') {
        clearDemoWorkspace();
        const fresh = loadDemoWorkspace();
        setWorkspace(fresh);
        setActiveSection('overview');
        notify('success', 'Demo workspace has been reset.');
        return;
      }
      if (authMode === 'firebase' && firebaseUser) {
        const freshProfile = createDefaultProfile(
          firebaseUser.uid,
          firebaseUser.displayName || 'Student',
          firebaseUser.email || 'student@example.edu'
        );
        await saveFirestoreProfile(firebaseUser.uid, freshProfile);
        setWorkspace((prev) => (prev ? { ...prev, profile: freshProfile } : prev));
        notify('success', 'Profile preferences reset to defaults.');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to reset workspace data.');
    }
  }, [authMode, firebaseUser, notify]);

  useEffect(() => {
    if (workspace && authMode === 'demo') {
      persistDemoIfNeeded(workspace);
    }
  }, [workspace, authMode, persistDemoIfNeeded]);

  return (
    <AppContext.Provider
      value={{
        authMode,
        firebaseUser,
        activeSection,
        setActiveSection,
        workspace,
        busyAction,
        stageProgress,
        actionErrors,
        clearActionError,
        geminiConfigured,
        firestoreOnline,
        toasts,
        dismissToast,
        notify,
        confirmDialog,
        setConfirmDialog,
        activeTrainingSkill,
        setActiveTrainingSkill,
        activeAssessmentSkill,
        setActiveAssessmentSkill,
        activeAttemptId,
        setActiveAttemptId,
        enterDemoMode,
        logout,
        saveProfile,
        runResumeAnalysis,
        updateResumeRecord,
        generateRoleRecommendations,
        toggleSaveRole,
        selectTargetRole,
        refreshRoleRequirements,
        generateSkillGaps,
        toggleSkillPriority,
        generateOrOpenTraining,
        startSkillAssessment,
        retakeSkillAssessment,
        saveAssessmentResponse,
        submitAndEvaluateAssessment,
        retryAssessmentEvaluation,
        saveTrainingModuleState,
        evaluateTrainingAssessment,
        generateProjectRecommendations,
        toggleSaveProject,
        selectProjectAndInitWorkspace,
        updateProjectWorkspace,
        evaluateProjectSubmission,
        generateEnhancedResume,
        saveResumeDraftEdits,
        generateInterviewPrep,
        submitInterviewPractice,
        resetWorkspaceData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
