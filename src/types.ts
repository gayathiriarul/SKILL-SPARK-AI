export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type SkillVerificationStatus =
  | 'resume_mentioned'
  | 'project_evidence'
  | 'assessment_required'
  | 'assessment_in_progress'
  | 'assessment_completed'
  | 'practically_assessed'
  | 'needs_improvement';

export type AssessedSkillLevel =
  | 'Not Assessed'
  | 'Beginner — Needs Foundation'
  | 'Developing — Basic Understanding'
  | 'Intermediate — Practical Understanding'
  | 'Strong — Good Practical Understanding'
  | 'Strong — High Assessment Performance'
  | 'Foundational'
  | 'Intermediate'
  | 'Proficient'
  | 'Needs Improvement';

export type SkillEvidenceStatus = SkillVerificationStatus;

export type ResumeSkillClassification = SkillVerificationStatus;

export type RequirementTier = 'Core' | 'Commonly Useful' | 'Optional Advanced';

export type NavSectionId =
  | 'overview'
  | 'profile'
  | 'resume-analysis'
  | 'career-recommendations'
  | 'career-path'
  | 'skill-gaps'
  | 'assessment'
  | 'learning'
  | 'projects'
  | 'workspace'
  | 'resume-builder'
  | 'interview-prep'
  | 'readiness'
  | 'settings';

export interface StudentProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  degree: string;
  graduationYear: string;
  experienceLevel: ExperienceLevel;
  interestedDomains: string[];
  preferredRoles: string[];
  preferredLanguages: string[];
  preferredTechnologies: string[];
  preferredWorkType: string;
  careerInterests: string;
  previousInternships: string;
  academicProjects: string;
  personalProjects: string;
  technicalExperience: string;
  selectedRoleId: string;
  selectedRoleTitle: string;
  customJobDescription: string;
  selectedProjectId: string;
}

export interface ResumeProjectEntry {
  name: string;
  problemStatement: string;
  technologiesUsed: string[];
  features: string[];
  contributions: string[];
}

export interface ResumeExperienceEntry {
  role: string;
  organization: string;
  duration: string;
  responsibilities: string[];
}

export interface ClassifiedResumeSkill {
  name: string;
  category: string;
  classification: ResumeSkillClassification;
  evidenceNote: string;
  isPriority?: boolean;
}

export interface ResumeAnalysisData {
  personalInfo: {
    name: string;
    email: string;
    phone: string;
    education: string;
    degree: string;
    graduationYear: string;
    certifications: string[];
  };
  technicalInfo: {
    programmingLanguages: string[];
    frameworks: string[];
    libraries: string[];
    databases: string[];
    developerTools: string[];
    cloudPlatforms: string[];
    otherTechnologies: string[];
  };
  experience: ResumeExperienceEntry[];
  projects: ResumeProjectEntry[];
  additionalInfo: {
    areasOfInterest: string[];
    softSkills: string[];
    achievements: string[];
    careerPreferences: string[];
  };
  skillClassifications: ClassifiedResumeSkill[];
  summary: {
    existingSkills: string[];
    projectExperience: string;
    strongestEvidence: string[];
    missingInformation: string[];
    recommendedNextActions: string[];
  };
}

export interface ResumeRecord {
  id: string;
  uid: string;
  fileName: string;
  extractedText: string;
  analysisData: ResumeAnalysisData;
  updatedAtIso: string;
}

export interface RoleRecommendation {
  uid: string;
  roleId: string;
  title: string;
  description: string;
  matchReason: string;
  relevantSkills: string[];
  supportingEvidence: string[];
  skillsToImprove: string[];
  newSkillsRequired: string[];
  learningPath: string[];
  suggestedProjects: string[];
  effortEstimate: string;
  assumptions: string;
  rank: number;
  isSaved: boolean;
  isTarget: boolean;
}

export interface RoleSkillRequirementItem {
  name: string;
  tier: RequirementTier;
  purpose: string;
  keyTopics: string[];
  stackNote: string;
}

export interface TargetRoleRequirement {
  uid: string;
  roleId: string;
  roleTitle: string;
  customJdText: string;
  requirements: {
    roleOverview: string;
    stackDisclaimer: string;
    skills: RoleSkillRequirementItem[];
  };
}

export interface SkillGapItem {
  uid: string;
  skillId: string;
  name: string;
  category: RequirementTier;
  importance: number;
  isPriority: boolean;
  status: SkillVerificationStatus;
  assessedLevel: AssessedSkillLevel;
  resumeMentioned: boolean;
  projectEvidence: boolean;
  resumeEvidenceNote?: string;
  projectEvidenceNote?: string;
  assessmentResultSummary?: string;
  evidenceSummary: string;
  whyItMatters: string;
  learningNeeds: string;
  recommendedModuleTitle: string;
  recommendedExercise: string;
  relatedProjectOpportunity: string;
  trainingCompleted: boolean;
  assessmentScore: number;
  assessmentAttempts: number;
}

export interface TrainingQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TrainingModuleContent {
  introduction: string;
  whyItMatters: string;
  prerequisites: string[];
  learningObjectives: string[];
  conceptExplanation: string;
  practicalExamples: { title: string; description: string }[];
  codeExamples: { language: string; title: string; code: string; explanation: string }[];
  stepByStepImplementation: string[];
  commonMistakes: string[];
  practicalExercises: { id: string; title: string; instructions: string; hint: string }[];
  miniChallenges: { id: string; title: string; prompt: string; acceptanceCriteria: string[] }[];
  knowledgeAssessment: TrainingQuizQuestion[];
  practicalAssessment: {
    prompt: string;
    evaluationCriteria: string[];
  };
  recommendedNextTopic: string;
}

export interface TrainingModuleRecord {
  uid: string;
  moduleId: string;
  skillName: string;
  difficulty: ExperienceLevel;
  moduleContent: TrainingModuleContent;
  completedLessons: string[];
  completedExercises: string[];
  assessmentAttempts: number;
  lastScore: number;
  passed: boolean;
  assessedLevel?: AssessedSkillLevel;
}

export type AssessmentSectionType = 'mcq' | 'logical_thinking' | 'debugging' | 'coding';

export interface AssessmentSampleTestCase {
  input: string;
  expectedOutput: string;
  isEdgeCase: boolean;
}

export interface AssessmentQuestionClient {
  id: string;
  index: number;
  section: AssessmentSectionType;
  sectionLabel: string;
  difficulty: 'Basic' | 'Intermediate';
  prompt: string;
  options?: string[];
  codeSnippet?: string;
  language?: string;
  inputOutputSpec?: string;
  constraints?: string;
  sampleTestCases?: AssessmentSampleTestCase[];
}

export interface AssessmentResponseItem {
  questionId: string;
  selectedOptionIndex?: number;
  textAnswer?: string;
  updatedAtIso?: string;
}

export interface AssessmentSectionScores {
  mcq: number;
  logicalThinking: number;
  debugging: number;
  coding: number;
}

export interface AssessmentQuestionOutcome {
  questionId: string;
  section: AssessmentSectionType;
  scorePercent: number;
  feedback: string;
}

export interface TargetedLearningRecommendation {
  section: AssessmentSectionType;
  sectionLabel: string;
  scorePercent: number;
  priority: 'High' | 'Medium' | 'Reinforcement';
  focusAreas: string[];
  recommendedActions: string[];
  practiceTasks: string[];
  suggestedProjectIdea: string;
}

export interface SkillAssessmentAttemptRecord {
  uid: string;
  attemptId: string;
  skillId: string;
  skillName: string;
  attemptNumber: number;
  assessmentVersion: string;
  questions: AssessmentQuestionClient[];
  responses: Record<string, AssessmentResponseItem>;
  status: 'in_progress' | 'submitted_pending_evaluation' | 'evaluated';
  locked: boolean;
  startedAtIso: string;
  submittedAtIso?: string;
  evaluatedAtIso?: string;
  evaluationMethodNote?: string;
  sectionScores?: AssessmentSectionScores;
  finalScore?: number;
  assessedLevel?: AssessedSkillLevel;
  recommendedStatus?: 'practically_assessed' | 'needs_improvement';
  strengths?: string[];
  areasForImprovement?: string[];
  recommendedNextSteps?: string[];
  targetedLearningPlan?: TargetedLearningRecommendation[];
  questionOutcomes?: AssessmentQuestionOutcome[];
}

export interface ProjectSpec {
  title: string;
  realWorldProblemStatement: string;
  problemBackground: string;
  targetUsers: string;
  proposedSolution: string;
  whyItMatchesStudent: string;
  relevantJobRole: string;
  skillsAlreadyPossessed: string[];
  skillsToDevelop: string[];
  recommendedTechStack: string[];
  difficultyLevel: ExperienceLevel;
  domain: string;
  coreFeatures: string[];
  advancedFeatures: string[];
  expectedDeliverables: string[];
  suggestedMilestones: string[];
  testingRequirements: string[];
  portfolioRelevance: string;
  resumeRelevance: string;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  description: string;
  prerequisites: string[];
  expectedOutput: string;
  implementationGuidance: string;
  testingSteps: string[];
  status: 'pending' | 'in_progress' | 'completed';
}

export interface WorkspaceMilestone {
  id: string;
  number: number;
  title: string;
  objective: string;
  tasks: WorkspaceTask[];
}

export interface MentorMessage {
  id: string;
  role: 'user' | 'mentor';
  content: string;
  timestampIso: string;
}

export interface ProjectWorkspaceData {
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
  milestones: WorkspaceMilestone[];
  mentorHistory: MentorMessage[];
  submission: {
    githubUrl: string;
    deploymentUrl: string;
    readmeText: string;
    sourceCodeNotes: string;
    testResultsText: string;
    screenshotsNotes: string;
  };
}

export interface ProjectDimensionEvaluation {
  dimension: string;
  rating: 'Strong' | 'Adequate' | 'Needs Work' | 'Missing Evidence';
  notes: string;
}

export interface ProjectEvaluationReport {
  executionStatusLabel: string;
  aiAssistedReview: {
    dimensions: ProjectDimensionEvaluation[];
    strengths: string[];
    issues: string[];
    missingRequirements: string[];
    suggestedImprovements: string[];
    nextSteps: string[];
  };
  automatedTestsSummary: {
    status: string;
    reportedResults: string;
  };
  humanReviewChecklist: string[];
  evaluatedAtIso: string;
}

export interface ProjectRecord {
  uid: string;
  projectId: string;
  title: string;
  domain: string;
  difficultyLevel: ExperienceLevel;
  isSaved: boolean;
  isSelected: boolean;
  projectSpec: ProjectSpec;
  workspaceData?: ProjectWorkspaceData;
  evaluationReport?: ProjectEvaluationReport;
}

export interface ResumeBulletGroup {
  title: string;
  subtitle: string;
  bullets: string[];
}

export interface ResumeChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  evidenceNote: string;
}

export interface ResumeDraft {
  uid: string;
  draftId: string;
  targetRoleTitle: string;
  professionalSummary: string;
  technicalSkills: string[];
  projectBullets: ResumeBulletGroup[];
  internshipBullets: ResumeBulletGroup[];
  achievements: string[];
  roleRecommendations: string[];
  checklist: ResumeChecklistItem[];
}

export interface InterviewQuestionItem {
  id: string;
  category: 'Technical' | 'Project-Based' | 'Practical Exercise' | 'Behavioral';
  question: string;
  difficulty: ExperienceLevel;
  topic: string;
  suggestedAnswerStructure: string[];
  evaluationCriteria: string[];
}

export interface InterviewPracticeEntry {
  questionId: string;
  questionText: string;
  studentAnswer: string;
  feedback: {
    strengths: string[];
    gaps: string[];
    improvedAnswerTips: string[];
    readinessSignal: 'Well Supported' | 'Needs Refinement' | 'Incomplete';
  };
  timestampIso: string;
}

export interface InterviewPrepRecord {
  uid: string;
  prepId: string;
  targetRoleTitle: string;
  prepData: {
    questions: InterviewQuestionItem[];
  };
  practiceHistory: InterviewPracticeEntry[];
}
