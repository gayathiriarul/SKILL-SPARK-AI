import type {
  AssessedSkillLevel,
  AssessmentQuestionClient,
  AssessmentQuestionOutcome,
  AssessmentResponseItem,
  AssessmentSectionScores,
  ProjectEvaluationReport,
  ProjectSpec,
  ResumeAnalysisData,
  RoleRecommendation,
  SkillGapItem,
  StudentProfile,
  TargetRoleRequirement,
  TargetedLearningRecommendation,
  TrainingModuleContent,
} from '../types';

export class ApiClientError extends Error {
  status: number;
  quotaType?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status = 500,
    quotaType?: string,
    retryable?: boolean,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.quotaType = quotaType;
    this.retryable = retryable;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const inFlightPostRequests = new Map<string, Promise<unknown>>();

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let dedupeKey = url;
  try {
    dedupeKey = `${url}::${JSON.stringify(body)}`;
  } catch {
    dedupeKey = url;
  }

  const existing = inFlightPostRequests.get(dedupeKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = (async () => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        typeof payload?.error === 'string'
          ? payload.error
          : `Request failed with status ${res.status}`;
      throw new ApiClientError(
        message,
        res.status,
        typeof payload?.quotaType === 'string' ? payload.quotaType : undefined,
        typeof payload?.retryable === 'boolean' ? payload.retryable : undefined,
        typeof payload?.retryAfterSeconds === 'number' ? payload.retryAfterSeconds : undefined
      );
    }
    return payload as T;
  })();

  inFlightPostRequests.set(dedupeKey, promise);
  try {
    return await promise;
  } finally {
    inFlightPostRequests.delete(dedupeKey);
  }
}

export async function checkServerHealth(): Promise<{ ok: boolean; geminiConfigured: boolean }> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Unable to reach backend server.');
  }
  return res.json();
}

export async function uploadAndExtractPdf(file: File): Promise<{
  fileName: string;
  extractedText: string;
  characterCount: number;
}> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch('/api/resume/extract-pdf', {
    method: 'POST',
    body: formData,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      typeof payload?.error === 'string' ? payload.error : 'Unable to extract text from PDF.',
      res.status
    );
  }
  return payload;
}

export function analyzeResumeApi(resumeText: string, studentProfile: StudentProfile) {
  return postJson<ResumeAnalysisData>('/api/ai/analyze-resume', {
    resumeText,
    studentProfile,
  });
}

export function recommendRolesApi(
  studentProfile: StudentProfile,
  resumeAnalysis: ResumeAnalysisData | null,
  practicallyAssessedSkills: string[]
) {
  return postJson<{ roles: Omit<RoleRecommendation, 'uid' | 'isSaved' | 'isTarget'>[] }>(
    '/api/ai/recommend-roles',
    {
      studentProfile,
      resumeAnalysis,
      practicallyAssessedSkills,
    }
  );
}

export function generateRoleRequirementsApi(
  roleTitle: string,
  customJdText: string,
  experienceLevel: string
) {
  return postJson<TargetRoleRequirement['requirements']>('/api/ai/role-requirements', {
    roleTitle,
    customJdText,
    experienceLevel,
  });
}

export function analyzeSkillGapsApi(params: {
  roleTitle: string;
  requirements: TargetRoleRequirement['requirements'];
  resumeAnalysis: ResumeAnalysisData | null;
  studentProfile: StudentProfile;
  existingPracticallyAssessedSkills: string[];
  existingNeedsImprovementSkills: string[];
  existingAssessmentInProgressSkills?: string[];
  existingAssessmentCompletedSkills?: string[];
}) {
  return postJson<{
    gaps: Omit<SkillGapItem, 'uid' | 'trainingCompleted' | 'assessmentScore' | 'assessmentAttempts'>[];
    roadmapPhases: { phaseTitle: string; focusSkills: string[]; goal: string }[];
  }>('/api/ai/skill-gaps', params);
}

export function generateTrainingModuleApi(params: {
  skillName: string;
  roleTitle: string;
  difficulty: string;
  learningNeeds: string;
}) {
  return postJson<TrainingModuleContent>('/api/ai/generate-training', params);
}

export function evaluateTrainingSubmissionApi(params: {
  skillName: string;
  practicalPrompt: string;
  evaluationCriteria: string[];
  studentSubmission: string;
  quizScorePercent: number;
}) {
  return postJson<{
    passed: boolean;
    overallScore: number;
    feedbackSummary: string;
    strengths: string[];
    mistakesOrGaps: string[];
    revisionGuidance: string;
    recommendedStatus: 'practically_assessed' | 'needs_improvement';
    assessedLevel: AssessedSkillLevel;
  }>('/api/ai/evaluate-training', params);
}

export function generateSkillAssessmentApi(params: {
  skillName: string;
  roleTitle: string;
  experienceLevel: string;
  excludeQuestions?: string[];
}) {
  return postJson<{
    attemptId: string;
    assessmentVersion: string;
    skillName: string;
    questions: AssessmentQuestionClient[];
  }>('/api/ai/assessment/generate', params);
}

export function evaluateSkillAssessmentApi(params: {
  attemptId: string;
  skillName: string;
  questions: AssessmentQuestionClient[];
  responses: Record<string, AssessmentResponseItem>;
}) {
  return postJson<{
    attemptId: string;
    skillName: string;
    evaluatedAtIso: string;
    evaluationMethodNote: string;
    sectionScores: AssessmentSectionScores;
    finalScore: number;
    assessedLevel: AssessedSkillLevel;
    recommendedStatus: 'practically_assessed' | 'needs_improvement';
    passed: boolean;
    strengths: string[];
    areasForImprovement: string[];
    recommendedNextSteps: string[];
    targetedLearningPlan: TargetedLearningRecommendation[];
    questionOutcomes: AssessmentQuestionOutcome[];
  }>('/api/ai/assessment/evaluate', params);
}

export function recommendProjectsApi(params: {
  roleTitle: string;
  studentProfile: StudentProfile;
  skillGaps: SkillGapItem[];
  excludeTitles: string[];
}) {
  return postJson<{ projects: (ProjectSpec & { projectId: string })[] }>(
    '/api/ai/recommend-projects',
    params
  );
}

export function generateProjectWorkspaceApi(projectSpec: ProjectSpec, roleTitle: string) {
  return postJson<{
    overview: {
      problemStatement: string;
      objectives: string[];
      targetUsers: string;
      features: string[];
      scope: string;
    };
    technologyPlanning: {
      frontend: string[];
      backend: string[];
      database: string[];
      apis: string[];
      externalIntegrations: string[];
      devTools: string[];
    };
    architecture: {
      systemArchitecture: string;
      componentStructure: string[];
      dataFlow: string[];
      databaseSchema: string;
      apiStructure: string[];
    };
    milestones: {
      id: string;
      number: number;
      title: string;
      objective: string;
      tasks: {
        id: string;
        title: string;
        description: string;
        prerequisites: string[];
        expectedOutput: string;
        implementationGuidance: string;
        testingSteps: string[];
      }[];
    }[];
  }>('/api/ai/project-workspace', { projectSpec, roleTitle });
}

export function askProjectMentorApi(params: {
  projectSpec: ProjectSpec;
  workspaceSummary: Record<string, unknown>;
  history: { role: string; content: string }[];
  studentQuestion: string;
}) {
  return postJson<{ reply: string }>('/api/ai/project-mentor', params);
}

export function evaluateProjectApi(params: {
  projectSpec: ProjectSpec;
  submission: {
    githubUrl: string;
    deploymentUrl: string;
    readmeText: string;
    sourceCodeNotes: string;
    testResultsText: string;
    screenshotsNotes: string;
  };
}) {
  return postJson<ProjectEvaluationReport>('/api/ai/evaluate-project', params);
}

export function enhanceResumeApi(params: {
  targetRoleTitle: string;
  studentProfile: StudentProfile;
  resumeAnalysis: ResumeAnalysisData | null;
  completedProjects: unknown[];
  practicallyAssessedSkills: string[];
}) {
  return postJson<{
    professionalSummary: string;
    technicalSkills: string[];
    projectBullets: { title: string; subtitle: string; bullets: string[] }[];
    internshipBullets: { title: string; subtitle: string; bullets: string[] }[];
    achievements: string[];
    roleRecommendations: string[];
    checklist: { id: string; label: string; completed: boolean; evidenceNote: string }[];
  }>('/api/ai/enhance-resume', params);
}

export function generateInterviewPrepApi(params: {
  targetRoleTitle: string;
  studentProfile: StudentProfile;
  skills: SkillGapItem[];
  projects: unknown[];
}) {
  return postJson<{
    questions: {
      id: string;
      category: 'Technical' | 'Project-Based' | 'Practical Exercise' | 'Behavioral';
      question: string;
      difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
      topic: string;
      suggestedAnswerStructure: string[];
      evaluationCriteria: string[];
    }[];
  }>('/api/ai/interview-prep', params);
}

export function evaluateInterviewAnswerApi(question: unknown, studentAnswer: string) {
  return postJson<{
    strengths: string[];
    gaps: string[];
    improvedAnswerTips: string[];
    readinessSignal: 'Well Supported' | 'Needs Refinement' | 'Incomplete';
  }>('/api/ai/evaluate-interview-answer', { question, studentAnswer });
}
