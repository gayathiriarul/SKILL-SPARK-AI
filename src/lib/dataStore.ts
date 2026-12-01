import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type {
  AssessedSkillLevel,
  AssessmentQuestionClient,
  AssessmentQuestionOutcome,
  AssessmentResponseItem,
  AssessmentSectionType,
  InterviewPrepRecord,
  InterviewQuestionItem,
  ProjectEvaluationReport,
  ProjectRecord,
  ProjectSpec,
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
  TargetedLearningRecommendation,
  TrainingModuleContent,
  TrainingModuleRecord,
} from '../types';
import {
  ASSESSMENT_PASSING_SCORE,
  MAX_PRIORITY_ASSESSMENT_SKILLS,
  canonicalizeSkillName,
  deriveAssessedLevel,
  isRelevantTechnicalSkill,
} from './skillStatus';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface WorkspaceSnapshot {
  profile: StudentProfile;
  resumeRecord: ResumeRecord | null;
  roleRecommendations: RoleRecommendation[];
  targetRequirement: TargetRoleRequirement | null;
  skillGaps: SkillGapItem[];
  trainingModules: TrainingModuleRecord[];
  assessmentAttempts: SkillAssessmentAttemptRecord[];
  projects: ProjectRecord[];
  resumeDraft: ResumeDraft | null;
  interviewPrep: InterviewPrepRecord | null;
}

const DEMO_STORAGE_KEY = 'skillspark_ai_demo_workspace_v1';

export function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return cleaned || `id_${Date.now()}`;
}

function clampString(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, max);
}

function clampStringList(val: unknown, maxItems: number, maxItemLen = 160): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.slice(0, maxItemLen));
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function createDefaultProfile(uid: string, name: string, email: string): StudentProfile {
  return {
    uid,
    name: name || 'Student',
    email: email || 'student@example.edu',
    phone: '',
    college: '',
    degree: 'B.S. in Computer Science',
    graduationYear: '2026',
    experienceLevel: 'Beginner',
    interestedDomains: ['Web Engineering', 'Cloud & APIs'],
    preferredRoles: ['Full Stack Developer', 'Backend Developer'],
    preferredLanguages: ['TypeScript', 'Python', 'SQL'],
    preferredTechnologies: ['React', 'Node.js', 'PostgreSQL'],
    preferredWorkType: 'Full-Time Entry Level / Internship',
    careerInterests: '',
    previousInternships: '',
    academicProjects: '',
    personalProjects: '',
    technicalExperience: '',
    selectedRoleId: '',
    selectedRoleTitle: '',
    customJobDescription: '',
    selectedProjectId: '',
  };
}

export function normalizeStudentProfile(
  raw: unknown,
  uid: string,
  fallbackName = 'Student',
  fallbackEmail = 'student@example.edu'
): StudentProfile {
  const defaults = createDefaultProfile(uid, fallbackName, fallbackEmail);
  const data = asObj(raw);
  return {
    uid,
    name: clampString(data.name, 120) || defaults.name,
    email: clampString(data.email, 254) || defaults.email,
    phone: clampString(data.phone, 32),
    college: clampString(data.college, 200),
    degree: clampString(data.degree, 160) || defaults.degree,
    graduationYear: clampString(data.graduationYear, 16) || defaults.graduationYear,
    experienceLevel:
      data.experienceLevel === 'Intermediate' || data.experienceLevel === 'Advanced'
        ? data.experienceLevel
        : 'Beginner',
    interestedDomains: Array.isArray(data.interestedDomains)
      ? clampStringList(data.interestedDomains, 30)
      : defaults.interestedDomains,
    preferredRoles: Array.isArray(data.preferredRoles)
      ? clampStringList(data.preferredRoles, 30)
      : defaults.preferredRoles,
    preferredLanguages: Array.isArray(data.preferredLanguages)
      ? clampStringList(data.preferredLanguages, 30)
      : defaults.preferredLanguages,
    preferredTechnologies: Array.isArray(data.preferredTechnologies)
      ? clampStringList(data.preferredTechnologies, 40)
      : defaults.preferredTechnologies,
    preferredWorkType: clampString(data.preferredWorkType, 80) || defaults.preferredWorkType,
    careerInterests: clampString(data.careerInterests, 2000),
    previousInternships: clampString(data.previousInternships, 3000),
    academicProjects: clampString(data.academicProjects, 3000),
    personalProjects: clampString(data.personalProjects, 3000),
    technicalExperience: clampString(data.technicalExperience, 3000),
    selectedRoleId: clampString(data.selectedRoleId, 128),
    selectedRoleTitle: clampString(data.selectedRoleTitle, 160),
    customJobDescription: clampString(data.customJobDescription, 12000),
    selectedProjectId: clampString(data.selectedProjectId, 128),
  };
}

export function normalizeResumeAnalysisData(raw: unknown): ResumeAnalysisData {
  const data = asObj(raw);
  const personal = asObj(data.personalInfo);
  const tech = asObj(data.technicalInfo);
  const additional = asObj(data.additionalInfo);
  const summary = asObj(data.summary);

  const experience = Array.isArray(data.experience)
    ? data.experience.map((item) => {
        const e = asObj(item);
        return {
          role: clampString(e.role, 160),
          organization: clampString(e.organization, 160),
          duration: clampString(e.duration, 100),
          responsibilities: clampStringList(e.responsibilities, 20, 400),
        };
      })
    : [];

  const projects = Array.isArray(data.projects)
    ? data.projects.map((item) => {
        const p = asObj(item);
        return {
          name: clampString(p.name, 160),
          problemStatement: clampString(p.problemStatement, 600),
          technologiesUsed: clampStringList(p.technologiesUsed, 25, 100),
          features: clampStringList(p.features, 20, 300),
          contributions: clampStringList(p.contributions, 20, 300),
        };
      })
    : [];

  const rawClassifications = Array.isArray(data.skillClassifications)
    ? data.skillClassifications
    : [];
  const dedupedClassifications = new Map<
    string,
    ResumeAnalysisData['skillClassifications'][number]
  >();

  for (const item of rawClassifications) {
    const s = asObj(item);
    const rawName = clampString(s.name, 120);
    if (!rawName || !isRelevantTechnicalSkill(rawName)) continue;
    const canonicalName = canonicalizeSkillName(rawName);
    const key = canonicalName.toLowerCase();

    const cls = s.classification;
    let classification: ResumeAnalysisData['skillClassifications'][number]['classification'] =
      'assessment_required';
    if (
      cls === 'resume_mentioned' ||
      cls === 'project_evidence' ||
      cls === 'assessment_required' ||
      cls === 'assessment_in_progress' ||
      cls === 'assessment_completed' ||
      cls === 'practically_assessed' ||
      cls === 'needs_improvement'
    ) {
      classification = cls;
    } else if (cls === 'project_supported') {
      classification = 'project_evidence';
    } else if (cls === 'self_reported') {
      classification = 'resume_mentioned';
    } else if (cls === 'demonstrated' || cls === 'not_yet_assessed') {
      // Resume or project text never automatically verifies practical mastery
      classification = 'assessment_required';
    }

    const entry: ResumeAnalysisData['skillClassifications'][number] = {
      name: canonicalName,
      category: clampString(s.category, 80) || 'Technical',
      classification,
      evidenceNote: clampString(s.evidenceNote, 400),
      isPriority: Boolean(s.isPriority),
    };

    const existing = dedupedClassifications.get(key);
    if (!existing) {
      dedupedClassifications.set(key, entry);
    } else {
      const preferNewStatus =
        existing.classification === 'assessment_required' &&
        (entry.classification === 'project_evidence' || entry.classification === 'resume_mentioned');
      dedupedClassifications.set(key, {
        ...existing,
        classification: preferNewStatus
          ? entry.classification
          : entry.classification === 'project_evidence' &&
            existing.classification === 'resume_mentioned'
          ? 'project_evidence'
          : existing.classification,
        evidenceNote: existing.evidenceNote || entry.evidenceNote,
        isPriority: Boolean(existing.isPriority || entry.isPriority),
      });
    }
  }

  const normalizedList = Array.from(dedupedClassifications.values());
  const priorityCandidates = normalizedList.filter((item) => item.isPriority);
  const selectedPriorityNames = new Set(
    (priorityCandidates.length > 0
      ? priorityCandidates
      : [...normalizedList].sort((a, b) => {
          const aScore = a.classification === 'project_evidence' ? 1 : 0;
          const bScore = b.classification === 'project_evidence' ? 1 : 0;
          return bScore - aScore;
        })
    )
      .slice(0, MAX_PRIORITY_ASSESSMENT_SKILLS)
      .map((item) => item.name.toLowerCase())
  );

  const skillClassifications = normalizedList.map((item) => ({
    ...item,
    isPriority: selectedPriorityNames.has(item.name.toLowerCase()),
  }));

  return {
    personalInfo: {
      name: clampString(personal.name, 160),
      email: clampString(personal.email, 254),
      phone: clampString(personal.phone, 32),
      education: clampString(personal.education, 300),
      degree: clampString(personal.degree, 160),
      graduationYear: clampString(personal.graduationYear, 20),
      certifications: clampStringList(personal.certifications, 25, 200),
    },
    technicalInfo: {
      programmingLanguages: clampStringList(tech.programmingLanguages, 30, 80),
      frameworks: clampStringList(tech.frameworks, 30, 80),
      libraries: clampStringList(tech.libraries, 30, 80),
      databases: clampStringList(tech.databases, 20, 80),
      developerTools: clampStringList(tech.developerTools, 30, 80),
      cloudPlatforms: clampStringList(tech.cloudPlatforms, 20, 80),
      otherTechnologies: clampStringList(tech.otherTechnologies, 30, 80),
    },
    experience,
    projects,
    additionalInfo: {
      areasOfInterest: clampStringList(additional.areasOfInterest, 25, 120),
      softSkills: clampStringList(additional.softSkills, 25, 120),
      achievements: clampStringList(additional.achievements, 25, 250),
      careerPreferences: clampStringList(additional.careerPreferences, 25, 160),
    },
    skillClassifications,
    summary: {
      existingSkills: clampStringList(summary.existingSkills, 60, 80),
      projectExperience: clampString(summary.projectExperience, 4000),
      strongestEvidence: clampStringList(summary.strongestEvidence, 20, 300),
      missingInformation: clampStringList(summary.missingInformation, 20, 300),
      recommendedNextActions: clampStringList(summary.recommendedNextActions, 20, 300),
    },
  };
}

export function normalizeRoleRecommendation(
  raw: unknown,
  uid: string,
  idx = 0
): RoleRecommendation {
  const r = asObj(raw);
  const title = clampString(r.title, 160) || `Recommended Role ${idx + 1}`;
  return {
    uid,
    roleId: sanitizeId(clampString(r.roleId, 128) || title),
    title,
    description: clampString(r.description, 2000),
    matchReason: clampString(r.matchReason, 2000),
    relevantSkills: clampStringList(r.relevantSkills, 40),
    supportingEvidence: clampStringList(r.supportingEvidence, 30, 300),
    skillsToImprove: clampStringList(r.skillsToImprove, 40),
    newSkillsRequired: clampStringList(r.newSkillsRequired, 40),
    learningPath: clampStringList(r.learningPath, 30, 300),
    suggestedProjects: clampStringList(r.suggestedProjects, 20, 300),
    effortEstimate: clampString(r.effortEstimate, 500) || '6-10 weeks',
    assumptions: clampString(r.assumptions, 1500),
    rank: typeof r.rank === 'number' && Number.isFinite(r.rank) ? r.rank : idx + 1,
    isSaved: Boolean(r.isSaved),
    isTarget: Boolean(r.isTarget),
  };
}

export function normalizeTargetRequirement(
  raw: unknown,
  uid: string
): TargetRoleRequirement | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = asObj(raw);
  const reqObj = asObj(d.requirements);
  const skills = Array.isArray(reqObj.skills)
    ? reqObj.skills.map((item) => {
        const s = asObj(item);
        const rawTier = s.tier;
        const tier: TargetRoleRequirement['requirements']['skills'][number]['tier'] =
          rawTier === 'Core' || rawTier === 'Commonly Useful' || rawTier === 'Optional Advanced'
            ? rawTier
            : 'Core';
        return {
          name: clampString(s.name, 120) || 'Skill',
          tier,
          purpose: clampString(s.purpose, 1000),
          keyTopics: clampStringList(s.keyTopics, 20, 140),
          stackNote: clampString(s.stackNote, 400),
        };
      })
    : [];

  const roleTitle = clampString(d.roleTitle, 160) || 'Target Role';
  return {
    uid,
    roleId: sanitizeId(clampString(d.roleId, 128) || roleTitle),
    roleTitle,
    customJdText: clampString(d.customJdText, 12000),
    requirements: {
      roleOverview: clampString(reqObj.roleOverview, 2000),
      stackDisclaimer: clampString(reqObj.stackDisclaimer, 1000),
      skills,
    },
  };
}

const VALID_PASSING_LEVELS: AssessedSkillLevel[] = [
  'Intermediate — Practical Understanding',
  'Strong — Good Practical Understanding',
  'Strong — High Assessment Performance',
  'Foundational',
  'Intermediate',
  'Proficient',
];

const VALID_NEEDS_IMPROVEMENT_LEVELS: AssessedSkillLevel[] = [
  'Beginner — Needs Foundation',
  'Developing — Basic Understanding',
  'Needs Improvement',
];

function normalizeSkillStatus(
  rawStatus: unknown,
  trainingCompleted: boolean,
  assessmentAttempts: number,
  assessmentScore: number
): SkillVerificationStatus {
  const hasRealAssessmentPass =
    trainingCompleted || (assessmentAttempts > 0 && assessmentScore >= ASSESSMENT_PASSING_SCORE);

  if (rawStatus === 'practically_assessed' || rawStatus === 'demonstrated') {
    return hasRealAssessmentPass ? 'practically_assessed' : 'assessment_required';
  }
  if (rawStatus === 'needs_improvement') return 'needs_improvement';
  if (rawStatus === 'assessment_completed') return 'assessment_completed';
  if (rawStatus === 'assessment_in_progress') return 'assessment_in_progress';
  if (rawStatus === 'project_evidence' || rawStatus === 'project_supported') {
    return 'project_evidence';
  }
  if (rawStatus === 'resume_mentioned' || rawStatus === 'self_reported') {
    return 'resume_mentioned';
  }
  return 'assessment_required';
}

function normalizeAssessedLevel(
  rawLevel: unknown,
  status: SkillVerificationStatus,
  assessmentScore: number
): AssessedSkillLevel {
  if (status === 'practically_assessed') {
    if (typeof rawLevel === 'string' && VALID_PASSING_LEVELS.includes(rawLevel as AssessedSkillLevel)) {
      return rawLevel as AssessedSkillLevel;
    }
    return deriveAssessedLevel(assessmentScore, true);
  }
  if (status === 'needs_improvement') {
    if (
      typeof rawLevel === 'string' &&
      VALID_NEEDS_IMPROVEMENT_LEVELS.includes(rawLevel as AssessedSkillLevel)
    ) {
      return rawLevel as AssessedSkillLevel;
    }
    return assessmentScore > 0 ? deriveAssessedLevel(assessmentScore, false) : 'Needs Improvement';
  }
  return 'Not Assessed';
}

export function normalizeSkillGapItem(raw: unknown, uid: string, idx = 0): SkillGapItem {
  const g = asObj(raw);
  const rawName = clampString(g.name, 120) || `Skill ${idx + 1}`;
  const name = canonicalizeSkillName(rawName) || rawName;
  const cat = g.category;
  const trainingCompleted = Boolean(g.trainingCompleted);
  const assessmentScore =
    typeof g.assessmentScore === 'number' && Number.isFinite(g.assessmentScore)
      ? Math.max(0, Math.min(100, g.assessmentScore))
      : 0;
  const assessmentAttempts =
    typeof g.assessmentAttempts === 'number' && Number.isFinite(g.assessmentAttempts)
      ? Math.max(0, Math.round(g.assessmentAttempts))
      : 0;

  const status = normalizeSkillStatus(
    g.status,
    trainingCompleted,
    assessmentAttempts,
    assessmentScore
  );
  const assessedLevel = normalizeAssessedLevel(g.assessedLevel, status, assessmentScore);
  const resumeMentioned =
    typeof g.resumeMentioned === 'boolean' ? g.resumeMentioned : status === 'resume_mentioned';
  const projectEvidence =
    typeof g.projectEvidence === 'boolean' ? g.projectEvidence : status === 'project_evidence';

  const resumeEvidenceNote = clampString(g.resumeEvidenceNote, 400);
  const projectEvidenceNote = clampString(g.projectEvidenceNote, 400);
  const assessmentResultSummary =
    clampString(g.assessmentResultSummary, 600) ||
    (status === 'practically_assessed' || status === 'needs_improvement'
      ? `Assessed Level: ${assessedLevel}${assessmentScore > 0 ? ` (${assessmentScore}/100)` : ''}`
      : status === 'assessment_completed'
      ? 'Assessment submitted — awaiting completed AI evaluation.'
      : status === 'assessment_in_progress'
      ? 'Practical assessment in progress.'
      : 'Not assessed yet — practical assessment required.');

  return {
    uid,
    skillId: sanitizeId(clampString(g.skillId, 128) || name),
    name,
    category:
      cat === 'Core' || cat === 'Commonly Useful' || cat === 'Optional Advanced'
        ? cat
        : 'Core',
    importance:
      typeof g.importance === 'number' && Number.isFinite(g.importance)
        ? Math.max(1, Math.min(100, Math.round(g.importance)))
        : 70,
    isPriority: typeof g.isPriority === 'boolean' ? g.isPriority : idx < MAX_PRIORITY_ASSESSMENT_SKILLS,
    status,
    assessedLevel,
    resumeMentioned,
    projectEvidence,
    resumeEvidenceNote:
      resumeEvidenceNote ||
      (resumeMentioned ? `Listed on resume/profile (${name}).` : ''),
    projectEvidenceNote:
      projectEvidenceNote ||
      (projectEvidence ? `Supporting project usage recorded (${name}).` : ''),
    assessmentResultSummary,
    evidenceSummary: clampString(g.evidenceSummary, 400),
    whyItMatters: clampString(g.whyItMatters, 1500),
    learningNeeds: clampString(g.learningNeeds, 1500),
    recommendedModuleTitle: clampString(g.recommendedModuleTitle, 200),
    recommendedExercise: clampString(g.recommendedExercise, 1000),
    relatedProjectOpportunity: clampString(g.relatedProjectOpportunity, 1000),
    trainingCompleted,
    assessmentScore,
    assessmentAttempts,
  };
}

export function normalizeTrainingModuleContent(raw: unknown): TrainingModuleContent {
  const c = asObj(raw);
  const practical = asObj(c.practicalAssessment);
  return {
    introduction: clampString(c.introduction, 4000),
    whyItMatters: clampString(c.whyItMatters, 4000),
    prerequisites: clampStringList(c.prerequisites, 20, 200),
    learningObjectives: clampStringList(c.learningObjectives, 20, 300),
    conceptExplanation: clampString(c.conceptExplanation, 12000),
    practicalExamples: Array.isArray(c.practicalExamples)
      ? c.practicalExamples.map((e) => {
          const obj = asObj(e);
          return {
            title: clampString(obj.title, 200),
            description: clampString(obj.description, 2000),
          };
        })
      : [],
    codeExamples: Array.isArray(c.codeExamples)
      ? c.codeExamples.map((e) => {
          const obj = asObj(e);
          return {
            language: clampString(obj.language, 40) || 'typescript',
            title: clampString(obj.title, 200),
            code: clampString(obj.code, 8000),
            explanation: clampString(obj.explanation, 2000),
          };
        })
      : [],
    stepByStepImplementation: clampStringList(c.stepByStepImplementation, 30, 500),
    commonMistakes: clampStringList(c.commonMistakes, 25, 400),
    practicalExercises: Array.isArray(c.practicalExercises)
      ? c.practicalExercises.map((e, i) => {
          const obj = asObj(e);
          return {
            id: clampString(obj.id, 80) || `ex_${i + 1}`,
            title: clampString(obj.title, 200),
            instructions: clampString(obj.instructions, 2000),
            hint: clampString(obj.hint, 1000),
          };
        })
      : [],
    miniChallenges: Array.isArray(c.miniChallenges)
      ? c.miniChallenges.map((e, i) => {
          const obj = asObj(e);
          return {
            id: clampString(obj.id, 80) || `ch_${i + 1}`,
            title: clampString(obj.title, 200),
            prompt: clampString(obj.prompt, 2000),
            acceptanceCriteria: clampStringList(obj.acceptanceCriteria, 15, 300),
          };
        })
      : [],
    knowledgeAssessment: Array.isArray(c.knowledgeAssessment)
      ? c.knowledgeAssessment.map((q, i) => {
          const obj = asObj(q);
          return {
            id: clampString(obj.id, 80) || `q_${i + 1}`,
            question: clampString(obj.question, 600),
            options: clampStringList(obj.options, 6, 300),
            correctIndex:
              typeof obj.correctIndex === 'number' && Number.isFinite(obj.correctIndex)
                ? obj.correctIndex
                : 0,
            explanation: clampString(obj.explanation, 1000),
          };
        })
      : [],
    practicalAssessment: {
      prompt: clampString(practical.prompt, 3000),
      evaluationCriteria: clampStringList(practical.evaluationCriteria, 15, 300),
    },
    recommendedNextTopic: clampString(c.recommendedNextTopic, 200),
  };
}

export function normalizeTrainingModule(raw: unknown, uid: string): TrainingModuleRecord {
  const m = asObj(raw);
  const skillName = clampString(m.skillName, 120) || 'Skill Module';
  const diff = m.difficulty;
  const lastScore = typeof m.lastScore === 'number' ? Math.max(0, Math.min(100, m.lastScore)) : 0;
  const passed = Boolean(m.passed);
  const assessmentAttempts =
    typeof m.assessmentAttempts === 'number' ? Math.max(0, Math.round(m.assessmentAttempts)) : 0;
  const rawLvl = m.assessedLevel;
  const allValidLevels: AssessedSkillLevel[] = [
    ...VALID_PASSING_LEVELS,
    ...VALID_NEEDS_IMPROVEMENT_LEVELS,
  ];
  const assessedLevel: AssessedSkillLevel =
    typeof rawLvl === 'string' && allValidLevels.includes(rawLvl as AssessedSkillLevel)
      ? (rawLvl as AssessedSkillLevel)
      : assessmentAttempts > 0
      ? deriveAssessedLevel(lastScore, passed)
      : 'Not Assessed';
  return {
    uid,
    moduleId: sanitizeId(clampString(m.moduleId, 128) || skillName),
    skillName,
    difficulty: diff === 'Intermediate' || diff === 'Advanced' ? diff : 'Beginner',
    moduleContent: normalizeTrainingModuleContent(m.moduleContent),
    completedLessons: clampStringList(m.completedLessons, 50),
    completedExercises: clampStringList(m.completedExercises, 50),
    assessmentAttempts,
    lastScore,
    passed,
    assessedLevel,
  };
}

function normalizeAssessmentSection(raw: unknown): AssessmentSectionType {
  if (
    raw === 'mcq' ||
    raw === 'logical_thinking' ||
    raw === 'debugging' ||
    raw === 'coding'
  ) {
    return raw;
  }
  return 'mcq';
}

function sanitizeClientQuestions(rawQuestions: unknown): AssessmentQuestionClient[] {
  if (!Array.isArray(rawQuestions)) return [];
  return rawQuestions.slice(0, 20).map((item, idx) => {
    const q = asObj(item);
    const section = normalizeAssessmentSection(q.section);
    const sanitized: AssessmentQuestionClient = {
      id: clampString(q.id, 80) || `q_${idx + 1}`,
      index:
        typeof q.index === 'number' && Number.isFinite(q.index)
          ? Math.max(1, Math.min(20, Math.round(q.index)))
          : idx + 1,
      section,
      sectionLabel:
        clampString(q.sectionLabel, 80) ||
        (section === 'mcq'
          ? 'Section A — MCQ'
          : section === 'logical_thinking'
          ? 'Section B — Logical Thinking'
          : section === 'debugging'
          ? 'Section C — Debugging'
          : 'Section D — Coding'),
      difficulty: q.difficulty === 'Intermediate' ? 'Intermediate' : 'Basic',
      prompt: clampString(q.prompt, 4000),
    };
    if (Array.isArray(q.options)) {
      sanitized.options = clampStringList(q.options, 4, 500);
    }
    if (typeof q.codeSnippet === 'string' && q.codeSnippet.trim()) {
      sanitized.codeSnippet = clampString(q.codeSnippet, 8000);
    }
    if (typeof q.language === 'string' && q.language.trim()) {
      sanitized.language = clampString(q.language, 60);
    }
    if (typeof q.inputOutputSpec === 'string' && q.inputOutputSpec.trim()) {
      sanitized.inputOutputSpec = clampString(q.inputOutputSpec, 2000);
    }
    if (typeof q.constraints === 'string' && q.constraints.trim()) {
      sanitized.constraints = clampString(q.constraints, 1500);
    }
    if (Array.isArray(q.sampleTestCases)) {
      sanitized.sampleTestCases = q.sampleTestCases.slice(0, 4).map((tc) => {
        const obj = asObj(tc);
        return {
          input: clampString(obj.input, 800),
          expectedOutput: clampString(obj.expectedOutput, 800),
          isEdgeCase: Boolean(obj.isEdgeCase),
        };
      });
    }
    return sanitized;
  });
}

function sanitizeAssessmentResponses(raw: unknown): Record<string, AssessmentResponseItem> {
  const obj = asObj(raw);
  const result: Record<string, AssessmentResponseItem> = {};
  for (const [key, value] of Object.entries(obj).slice(0, 25)) {
    const r = asObj(value);
    const qId = clampString(r.questionId || key, 80);
    if (!qId) continue;
    const item: AssessmentResponseItem = { questionId: qId };
    if (
      typeof r.selectedOptionIndex === 'number' &&
      Number.isInteger(r.selectedOptionIndex) &&
      r.selectedOptionIndex >= 0 &&
      r.selectedOptionIndex <= 3
    ) {
      item.selectedOptionIndex = r.selectedOptionIndex;
    }
    if (typeof r.textAnswer === 'string') {
      item.textAnswer = clampString(r.textAnswer, 8000);
    }
    if (typeof r.updatedAtIso === 'string' && r.updatedAtIso.trim()) {
      item.updatedAtIso = clampString(r.updatedAtIso, 60);
    }
    result[qId] = item;
  }
  return result;
}

export function normalizeSkillAssessmentAttempt(
  raw: unknown,
  uid: string
): SkillAssessmentAttemptRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = asObj(raw);
  const questions = sanitizeClientQuestions(a.questions);
  if (questions.length !== 20) return null;

  const skillName =
    canonicalizeSkillName(clampString(a.skillName, 120)) || clampString(a.skillName, 120);
  if (!skillName) return null;

  const rawStatus = a.status;
  const status: SkillAssessmentAttemptRecord['status'] =
    rawStatus === 'evaluated' || rawStatus === 'submitted_pending_evaluation'
      ? rawStatus
      : 'in_progress';

  const allAllowedLevels: AssessedSkillLevel[] = [
    'Not Assessed',
    ...VALID_PASSING_LEVELS,
    ...VALID_NEEDS_IMPROVEMENT_LEVELS,
  ];

  const attemptId = sanitizeId(clampString(a.attemptId, 128) || `assess_${Date.now()}`);
  const record: SkillAssessmentAttemptRecord = {
    uid,
    attemptId,
    skillId: sanitizeId(clampString(a.skillId, 128) || skillName),
    skillName,
    attemptNumber:
      typeof a.attemptNumber === 'number' && Number.isFinite(a.attemptNumber)
        ? Math.max(1, Math.min(500, Math.round(a.attemptNumber)))
        : 1,
    assessmentVersion: clampString(a.assessmentVersion, 40) || 'v2_20q_weighted',
    questions,
    responses: sanitizeAssessmentResponses(a.responses),
    status,
    locked: status !== 'in_progress' ? true : Boolean(a.locked),
    startedAtIso: clampString(a.startedAtIso, 60) || new Date().toISOString(),
  };

  if (typeof a.submittedAtIso === 'string' && a.submittedAtIso.trim()) {
    record.submittedAtIso = clampString(a.submittedAtIso, 60);
  }
  if (typeof a.evaluatedAtIso === 'string' && a.evaluatedAtIso.trim()) {
    record.evaluatedAtIso = clampString(a.evaluatedAtIso, 60);
  }
  if (typeof a.evaluationMethodNote === 'string' && a.evaluationMethodNote.trim()) {
    record.evaluationMethodNote = clampString(a.evaluationMethodNote, 500);
  }
  if (a.sectionScores && typeof a.sectionScores === 'object') {
    const ss = asObj(a.sectionScores);
    const clampPct = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0;
    record.sectionScores = {
      mcq: clampPct(ss.mcq),
      logicalThinking: clampPct(ss.logicalThinking),
      debugging: clampPct(ss.debugging),
      coding: clampPct(ss.coding),
    };
  }
  if (typeof a.finalScore === 'number' && Number.isFinite(a.finalScore)) {
    record.finalScore = Math.max(0, Math.min(100, Math.round(a.finalScore)));
  }
  if (
    typeof a.assessedLevel === 'string' &&
    allAllowedLevels.includes(a.assessedLevel as AssessedSkillLevel)
  ) {
    record.assessedLevel = a.assessedLevel as AssessedSkillLevel;
  }
  if (
    a.recommendedStatus === 'practically_assessed' ||
    a.recommendedStatus === 'needs_improvement'
  ) {
    record.recommendedStatus = a.recommendedStatus;
  }
  if (Array.isArray(a.strengths)) {
    record.strengths = clampStringList(a.strengths, 20, 400);
  }
  if (Array.isArray(a.areasForImprovement)) {
    record.areasForImprovement = clampStringList(a.areasForImprovement, 20, 400);
  }
  if (Array.isArray(a.recommendedNextSteps)) {
    record.recommendedNextSteps = clampStringList(a.recommendedNextSteps, 20, 400);
  }
  if (Array.isArray(a.targetedLearningPlan)) {
    record.targetedLearningPlan = a.targetedLearningPlan.slice(0, 6).map((item) => {
      const p = asObj(item);
      const priority =
        p.priority === 'High' || p.priority === 'Medium' || p.priority === 'Reinforcement'
          ? p.priority
          : ('Medium' as const);
      return {
        section: normalizeAssessmentSection(p.section),
        sectionLabel: clampString(p.sectionLabel, 100),
        scorePercent:
          typeof p.scorePercent === 'number' && Number.isFinite(p.scorePercent)
            ? Math.max(0, Math.min(100, Math.round(p.scorePercent)))
            : 0,
        priority,
        focusAreas: clampStringList(p.focusAreas, 10, 300),
        recommendedActions: clampStringList(p.recommendedActions, 10, 400),
        practiceTasks: clampStringList(p.practiceTasks, 10, 400),
        suggestedProjectIdea: clampString(p.suggestedProjectIdea, 400),
      } satisfies TargetedLearningRecommendation;
    });
  }
  if (Array.isArray(a.questionOutcomes)) {
    record.questionOutcomes = a.questionOutcomes.slice(0, 20).map((item, idx) => {
      const o = asObj(item);
      return {
        questionId: clampString(o.questionId, 80) || `q_${idx + 1}`,
        section: normalizeAssessmentSection(o.section),
        scorePercent:
          typeof o.scorePercent === 'number' && Number.isFinite(o.scorePercent)
            ? Math.max(0, Math.min(100, Math.round(o.scorePercent)))
            : 0,
        feedback: clampString(o.feedback, 500),
      } satisfies AssessmentQuestionOutcome;
    });
  }
  return record;
}

export function normalizeProjectSpec(raw: unknown): ProjectSpec {
  const s = asObj(raw);
  const diff = s.difficultyLevel;
  return {
    title: clampString(s.title, 200) || 'Project',
    realWorldProblemStatement: clampString(s.realWorldProblemStatement, 2000),
    problemBackground: clampString(s.problemBackground, 3000),
    targetUsers: clampString(s.targetUsers, 600),
    proposedSolution: clampString(s.proposedSolution, 3000),
    whyItMatchesStudent: clampString(s.whyItMatchesStudent, 1500),
    relevantJobRole: clampString(s.relevantJobRole, 160),
    skillsAlreadyPossessed: clampStringList(s.skillsAlreadyPossessed, 30),
    skillsToDevelop: clampStringList(s.skillsToDevelop, 30),
    recommendedTechStack: clampStringList(s.recommendedTechStack, 30),
    difficultyLevel: diff === 'Intermediate' || diff === 'Advanced' ? diff : 'Beginner',
    domain: clampString(s.domain, 100) || 'Software Engineering',
    coreFeatures: clampStringList(s.coreFeatures, 25, 300),
    advancedFeatures: clampStringList(s.advancedFeatures, 20, 300),
    expectedDeliverables: clampStringList(s.expectedDeliverables, 20, 300),
    suggestedMilestones: clampStringList(s.suggestedMilestones, 20, 300),
    testingRequirements: clampStringList(s.testingRequirements, 20, 300),
    portfolioRelevance: clampString(s.portfolioRelevance, 1500),
    resumeRelevance: clampString(s.resumeRelevance, 1500),
  };
}

export function normalizeProjectWorkspaceData(raw: unknown): ProjectWorkspaceData {
  const w = asObj(raw);
  const ov = asObj(w.overview);
  const tp = asObj(w.technologyPlanning);
  const ar = asObj(w.architecture);
  const sub = asObj(w.submission);

  return {
    overview: {
      problemStatement: clampString(ov.problemStatement, 2000),
      objectives: clampStringList(ov.objectives, 20, 300),
      targetUsers: clampString(ov.targetUsers, 600),
      features: clampStringList(ov.features, 30, 300),
      scope: clampString(ov.scope, 2000),
    },
    technologyPlanning: {
      frontend: clampStringList(tp.frontend, 20),
      backend: clampStringList(tp.backend, 20),
      database: clampStringList(tp.database, 20),
      apis: clampStringList(tp.apis, 20),
      externalIntegrations: clampStringList(tp.externalIntegrations, 20),
      devTools: clampStringList(tp.devTools, 20),
    },
    architecture: {
      systemArchitecture: clampString(ar.systemArchitecture, 4000),
      componentStructure: clampStringList(ar.componentStructure, 30, 300),
      dataFlow: clampStringList(ar.dataFlow, 30, 300),
      databaseSchema: clampString(ar.databaseSchema, 8000),
      apiStructure: clampStringList(ar.apiStructure, 40, 300),
    },
    milestones: Array.isArray(w.milestones)
      ? w.milestones.map((m, idx) => {
          const ms = asObj(m);
          return {
            id: clampString(ms.id, 80) || `ms_${idx + 1}`,
            number: typeof ms.number === 'number' ? ms.number : idx + 1,
            title: clampString(ms.title, 200) || `Milestone ${idx + 1}`,
            objective: clampString(ms.objective, 1000),
            tasks: Array.isArray(ms.tasks)
              ? ms.tasks.map((t, tIdx) => {
                  const tk = asObj(t);
                  const st = tk.status;
                  return {
                    id: clampString(tk.id, 80) || `task_${idx + 1}_${tIdx + 1}`,
                    title: clampString(tk.title, 200) || `Task ${tIdx + 1}`,
                    description: clampString(tk.description, 2000),
                    prerequisites: clampStringList(tk.prerequisites, 15, 200),
                    expectedOutput: clampString(tk.expectedOutput, 1000),
                    implementationGuidance: clampString(tk.implementationGuidance, 2000),
                    testingSteps: clampStringList(tk.testingSteps, 15, 300),
                    status:
                      st === 'completed' || st === 'in_progress' || st === 'pending'
                        ? st
                        : ('pending' as const),
                  };
                })
              : [],
          };
        })
      : [],
    mentorHistory: Array.isArray(w.mentorHistory)
      ? w.mentorHistory.map((msg, i) => {
          const m = asObj(msg);
          return {
            id: clampString(m.id, 80) || `msg_${i}`,
            role: m.role === 'user' ? ('user' as const) : ('mentor' as const),
            content: clampString(m.content, 12000),
            timestampIso: clampString(m.timestampIso, 60) || new Date().toISOString(),
          };
        })
      : [],
    submission: {
      githubUrl: clampString(sub.githubUrl, 500),
      deploymentUrl: clampString(sub.deploymentUrl, 500),
      readmeText: clampString(sub.readmeText, 12000),
      sourceCodeNotes: clampString(sub.sourceCodeNotes, 12000),
      testResultsText: clampString(sub.testResultsText, 8000),
      screenshotsNotes: clampString(sub.screenshotsNotes, 4000),
    },
  };
}

export function normalizeProjectEvaluationReport(raw: unknown): ProjectEvaluationReport | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = asObj(raw);
  const aiRev = asObj(r.aiAssistedReview);
  const autoTests = asObj(r.automatedTestsSummary);
  return {
    executionStatusLabel: clampString(r.executionStatusLabel, 500),
    aiAssistedReview: {
      dimensions: Array.isArray(aiRev.dimensions)
        ? aiRev.dimensions.map((d) => {
            const dim = asObj(d);
            const rating = dim.rating;
            return {
              dimension: clampString(dim.dimension, 120),
              rating:
                rating === 'Strong' ||
                rating === 'Adequate' ||
                rating === 'Needs Work' ||
                rating === 'Missing Evidence'
                  ? rating
                  : ('Needs Work' as const),
              notes: clampString(dim.notes, 1000),
            };
          })
        : [],
      strengths: clampStringList(aiRev.strengths, 20, 400),
      issues: clampStringList(aiRev.issues, 20, 400),
      missingRequirements: clampStringList(aiRev.missingRequirements, 20, 400),
      suggestedImprovements: clampStringList(aiRev.suggestedImprovements, 20, 400),
      nextSteps: clampStringList(aiRev.nextSteps, 20, 400),
    },
    automatedTestsSummary: {
      status: clampString(autoTests.status, 300),
      reportedResults: clampString(autoTests.reportedResults, 4000),
    },
    humanReviewChecklist: clampStringList(r.humanReviewChecklist, 20, 300),
    evaluatedAtIso: clampString(r.evaluatedAtIso, 60) || new Date().toISOString(),
  };
}

export function normalizeProjectRecord(raw: unknown, uid: string): ProjectRecord {
  const p = asObj(raw);
  const spec = normalizeProjectSpec(p.projectSpec);
  const diff = p.difficultyLevel;
  const title = clampString(p.title, 200) || spec.title;
  return {
    uid,
    projectId: sanitizeId(clampString(p.projectId, 128) || title),
    title,
    domain: clampString(p.domain, 100) || spec.domain,
    difficultyLevel:
      diff === 'Intermediate' || diff === 'Advanced' ? diff : spec.difficultyLevel,
    isSaved: Boolean(p.isSaved),
    isSelected: Boolean(p.isSelected),
    projectSpec: spec,
    workspaceData: p.workspaceData ? normalizeProjectWorkspaceData(p.workspaceData) : undefined,
    evaluationReport: normalizeProjectEvaluationReport(p.evaluationReport),
  };
}

export function normalizeResumeDraft(raw: unknown, uid: string): ResumeDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = asObj(raw);
  const normalizeGroups = (arr: unknown) =>
    Array.isArray(arr)
      ? arr.map((item) => {
          const g = asObj(item);
          return {
            title: clampString(g.title, 200),
            subtitle: clampString(g.subtitle, 200),
            bullets: clampStringList(g.bullets, 15, 500),
          };
        })
      : [];

  return {
    uid,
    draftId: sanitizeId(clampString(d.draftId, 128) || 'current'),
    targetRoleTitle: clampString(d.targetRoleTitle, 160),
    professionalSummary: clampString(d.professionalSummary, 3000),
    technicalSkills: clampStringList(d.technicalSkills, 60),
    projectBullets: normalizeGroups(d.projectBullets),
    internshipBullets: normalizeGroups(d.internshipBullets),
    achievements: clampStringList(d.achievements, 30, 300),
    roleRecommendations: clampStringList(d.roleRecommendations, 30, 300),
    checklist: Array.isArray(d.checklist)
      ? d.checklist.map((item, idx) => {
          const c = asObj(item);
          return {
            id: clampString(c.id, 80) || `chk_${idx + 1}`,
            label: clampString(c.label, 250),
            completed: Boolean(c.completed),
            evidenceNote: clampString(c.evidenceNote, 400),
          };
        })
      : [],
  };
}

export function normalizeInterviewPrep(raw: unknown, uid: string): InterviewPrepRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = asObj(raw);
  const prepData = asObj(p.prepData);
  const questions: InterviewQuestionItem[] = Array.isArray(prepData.questions)
    ? prepData.questions.map((item, idx) => {
        const q = asObj(item);
        const cat = q.category;
        const diff = q.difficulty;
        return {
          id: clampString(q.id, 80) || `iq_${idx + 1}`,
          category:
            cat === 'Technical' ||
            cat === 'Project-Based' ||
            cat === 'Practical Exercise' ||
            cat === 'Behavioral'
              ? cat
              : 'Technical',
          question: clampString(q.question, 1000),
          difficulty: diff === 'Intermediate' || diff === 'Advanced' ? diff : 'Beginner',
          topic: clampString(q.topic, 160),
          suggestedAnswerStructure: clampStringList(q.suggestedAnswerStructure, 12, 300),
          evaluationCriteria: clampStringList(q.evaluationCriteria, 12, 300),
        };
      })
    : [];

  return {
    uid,
    prepId: sanitizeId(clampString(p.prepId, 128) || 'current'),
    targetRoleTitle: clampString(p.targetRoleTitle, 160),
    prepData: { questions },
    practiceHistory: Array.isArray(p.practiceHistory)
      ? p.practiceHistory.map((item) => {
          const h = asObj(item);
          const fb = asObj(h.feedback);
          const sig = fb.readinessSignal;
          return {
            questionId: clampString(h.questionId, 80),
            questionText: clampString(h.questionText, 1000),
            studentAnswer: clampString(h.studentAnswer, 6000),
            feedback: {
              strengths: clampStringList(fb.strengths, 15, 400),
              gaps: clampStringList(fb.gaps, 15, 400),
              improvedAnswerTips: clampStringList(fb.improvedAnswerTips, 15, 400),
              readinessSignal:
                sig === 'Well Supported' || sig === 'Needs Refinement' || sig === 'Incomplete'
                  ? sig
                  : 'Needs Refinement',
            },
            timestampIso: clampString(h.timestampIso, 60) || new Date().toISOString(),
          };
        })
      : [],
  };
}

export function loadDemoWorkspace(): WorkspaceSnapshot {
  const uid = 'demo_student';
  const fallback: WorkspaceSnapshot = {
    profile: createDefaultProfile(uid, 'Maya Patel (Demo)', 'maya.patel@demo.edu'),
    resumeRecord: null,
    roleRecommendations: [],
    targetRequirement: null,
    skillGaps: [],
    trainingModules: [],
    assessmentAttempts: [],
    projects: [],
    resumeDraft: null,
    interviewPrep: null,
  };
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
      return {
        profile: normalizeStudentProfile(parsed.profile, uid, fallback.profile.name, fallback.profile.email),
        resumeRecord: parsed.resumeRecord
          ? {
              id: parsed.resumeRecord.id || 'primary',
              uid,
              fileName: clampString(parsed.resumeRecord.fileName, 255) || 'resume.pdf',
              extractedText: clampString(parsed.resumeRecord.extractedText, 25000),
              analysisData: normalizeResumeAnalysisData(parsed.resumeRecord.analysisData),
              updatedAtIso: parsed.resumeRecord.updatedAtIso || new Date().toISOString(),
            }
          : null,
        roleRecommendations: Array.isArray(parsed.roleRecommendations)
          ? parsed.roleRecommendations.map((r, i) => normalizeRoleRecommendation(r, uid, i))
          : [],
        targetRequirement: normalizeTargetRequirement(parsed.targetRequirement, uid),
        skillGaps: Array.isArray(parsed.skillGaps)
          ? parsed.skillGaps.map((g, i) => normalizeSkillGapItem(g, uid, i))
          : [],
        trainingModules: Array.isArray(parsed.trainingModules)
          ? parsed.trainingModules.map((m) => normalizeTrainingModule(m, uid))
          : [],
        assessmentAttempts: Array.isArray(parsed.assessmentAttempts)
          ? parsed.assessmentAttempts
              .map((a) => normalizeSkillAssessmentAttempt(a, uid))
              .filter((a): a is SkillAssessmentAttemptRecord => Boolean(a))
          : [],
        projects: Array.isArray(parsed.projects)
          ? parsed.projects.map((p) => normalizeProjectRecord(p, uid))
          : [],
        resumeDraft: normalizeResumeDraft(parsed.resumeDraft, uid),
        interviewPrep: normalizeInterviewPrep(parsed.interviewPrep, uid),
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return fallback;
}

export function saveDemoWorkspace(snapshot: WorkspaceSnapshot): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function clearDemoWorkspace(): void {
  try {
    localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function ensureUserAnchor(uid: string, displayName: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: clampString(displayName || 'Student', 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function loadFirestoreWorkspace(
  uid: string,
  fallbackName: string,
  fallbackEmail: string
): Promise<WorkspaceSnapshot> {
  await ensureUserAnchor(uid, fallbackName);

  const profilePath = `users/${uid}/private/profile`;
  let profile = createDefaultProfile(uid, fallbackName, fallbackEmail);

  try {
    const profileSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (profileSnap.exists()) {
      profile = normalizeStudentProfile(profileSnap.data(), uid, fallbackName, fallbackEmail);
    } else {
      await saveFirestoreProfile(uid, profile, true);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  let resumeRecord: ResumeRecord | null = null;
  try {
    const resumesSnap = await getDocs(collection(db, 'users', uid, 'resumes'));
    const primary = resumesSnap.docs.find((d) => d.id === 'primary') ?? resumesSnap.docs[0];
    if (primary) {
      const d = primary.data();
      resumeRecord = {
        id: primary.id,
        uid,
        fileName: typeof d.fileName === 'string' ? d.fileName : 'resume.pdf',
        extractedText: typeof d.extractedText === 'string' ? d.extractedText : '',
        analysisData: normalizeResumeAnalysisData(d.analysisData),
        updatedAtIso: new Date().toISOString(),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/resumes`);
  }

  let roleRecommendations: RoleRecommendation[] = [];
  try {
    const rolesSnap = await getDocs(collection(db, 'users', uid, 'roleRecommendations'));
    roleRecommendations = rolesSnap.docs
      .map((d, i) => normalizeRoleRecommendation(d.data(), uid, i))
      .sort((a, b) => a.rank - b.rank);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/roleRecommendations`);
  }

  let targetRequirement: TargetRoleRequirement | null = null;
  try {
    const reqSnap = await getDocs(collection(db, 'users', uid, 'targetRequirements'));
    const match =
      reqSnap.docs.find((d) => d.id === profile.selectedRoleId) ?? reqSnap.docs[0];
    if (match) {
      targetRequirement = normalizeTargetRequirement(match.data(), uid);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/targetRequirements`);
  }

  let skillGaps: SkillGapItem[] = [];
  try {
    const skillsSnap = await getDocs(collection(db, 'users', uid, 'skills'));
    skillGaps = skillsSnap.docs
      .map((d, i) => normalizeSkillGapItem(d.data(), uid, i))
      .sort((a, b) => b.importance - a.importance);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/skills`);
  }

  let trainingModules: TrainingModuleRecord[] = [];
  try {
    const trainSnap = await getDocs(collection(db, 'users', uid, 'trainingModules'));
    trainingModules = trainSnap.docs.map((d) => normalizeTrainingModule(d.data(), uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/trainingModules`);
  }

  let assessmentAttempts: SkillAssessmentAttemptRecord[] = [];
  try {
    const attemptSnap = await getDocs(collection(db, 'users', uid, 'assessmentAttempts'));
    assessmentAttempts = attemptSnap.docs
      .map((d) => normalizeSkillAssessmentAttempt(d.data(), uid))
      .filter((a): a is SkillAssessmentAttemptRecord => Boolean(a))
      .sort((a, b) => b.attemptNumber - a.attemptNumber);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/assessmentAttempts`);
  }

  let projects: ProjectRecord[] = [];
  try {
    const projSnap = await getDocs(collection(db, 'users', uid, 'projects'));
    projects = projSnap.docs.map((d) => normalizeProjectRecord(d.data(), uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/projects`);
  }

  let resumeDraft: ResumeDraft | null = null;
  try {
    const draftSnap = await getDocs(collection(db, 'users', uid, 'resumeDrafts'));
    const primaryDraft = draftSnap.docs.find((d) => d.id === 'current') ?? draftSnap.docs[0];
    if (primaryDraft) {
      resumeDraft = normalizeResumeDraft(primaryDraft.data(), uid);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/resumeDrafts`);
  }

  let interviewPrep: InterviewPrepRecord | null = null;
  try {
    const prepSnap = await getDocs(collection(db, 'users', uid, 'interviewPreps'));
    const primaryPrep = prepSnap.docs.find((d) => d.id === 'current') ?? prepSnap.docs[0];
    if (primaryPrep) {
      interviewPrep = normalizeInterviewPrep(primaryPrep.data(), uid);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/interviewPreps`);
  }

  return {
    profile,
    resumeRecord,
    roleRecommendations,
    targetRequirement,
    skillGaps,
    trainingModules,
    assessmentAttempts,
    projects,
    resumeDraft,
    interviewPrep,
  };
}

export async function saveFirestoreProfile(
  uid: string,
  profile: StudentProfile,
  isCreate = false
): Promise<void> {
  const path = `users/${uid}/private/profile`;
  try {
    const ref = doc(db, 'users', uid, 'private', 'profile');
    const sanitized = {
      uid,
      name: clampString(profile.name || 'Student', 120),
      email: clampString(profile.email || 'student@example.edu', 254),
      phone: clampString(profile.phone || '', 32),
      college: clampString(profile.college, 200),
      degree: clampString(profile.degree, 160),
      graduationYear: clampString(profile.graduationYear, 16),
      experienceLevel: profile.experienceLevel,
      interestedDomains: clampStringList(profile.interestedDomains, 30),
      preferredRoles: clampStringList(profile.preferredRoles, 30),
      preferredLanguages: clampStringList(profile.preferredLanguages, 30),
      preferredTechnologies: clampStringList(profile.preferredTechnologies, 40),
      preferredWorkType: clampString(profile.preferredWorkType, 80),
      careerInterests: clampString(profile.careerInterests, 2000),
      previousInternships: clampString(profile.previousInternships, 3000),
      academicProjects: clampString(profile.academicProjects, 3000),
      personalProjects: clampString(profile.personalProjects, 3000),
      technicalExperience: clampString(profile.technicalExperience, 3000),
      selectedRoleId: clampString(profile.selectedRoleId, 128),
      selectedRoleTitle: clampString(profile.selectedRoleTitle, 160),
      customJobDescription: clampString(profile.customJobDescription, 12000),
      selectedProjectId: clampString(profile.selectedProjectId, 128),
    };

    const existing = !isCreate ? await getDoc(ref) : null;
    if (isCreate || !existing?.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: sanitized.name,
        email: sanitized.email,
        phone: sanitized.phone,
        college: sanitized.college,
        degree: sanitized.degree,
        graduationYear: sanitized.graduationYear,
        experienceLevel: sanitized.experienceLevel,
        interestedDomains: sanitized.interestedDomains,
        preferredRoles: sanitized.preferredRoles,
        preferredLanguages: sanitized.preferredLanguages,
        preferredTechnologies: sanitized.preferredTechnologies,
        preferredWorkType: sanitized.preferredWorkType,
        careerInterests: sanitized.careerInterests,
        previousInternships: sanitized.previousInternships,
        academicProjects: sanitized.academicProjects,
        personalProjects: sanitized.personalProjects,
        technicalExperience: sanitized.technicalExperience,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateFirestoreRoleSelection(
  uid: string,
  selectedRoleId: string,
  selectedRoleTitle: string,
  customJobDescription: string
): Promise<void> {
  const path = `users/${uid}/private/profile`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'profile'), {
      selectedRoleId: clampString(selectedRoleId, 128),
      selectedRoleTitle: clampString(selectedRoleTitle, 160),
      customJobDescription: clampString(customJobDescription, 12000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateFirestoreSelectedProject(
  uid: string,
  selectedProjectId: string
): Promise<void> {
  const path = `users/${uid}/private/profile`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'profile'), {
      selectedProjectId: clampString(selectedProjectId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveFirestoreResume(uid: string, record: ResumeRecord): Promise<void> {
  const path = `users/${uid}/resumes/primary`;
  try {
    const ref = doc(db, 'users', uid, 'resumes', 'primary');
    const existing = await getDoc(ref);
    const payload = {
      uid,
      fileName: clampString(record.fileName || 'resume.pdf', 255),
      extractedText: clampString(record.extractedText, 25000),
      analysisData: normalizeResumeAnalysisData(record.analysisData),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveFirestoreRoles(uid: string, roles: RoleRecommendation[]): Promise<void> {
  try {
    const existing = await getDocs(collection(db, 'users', uid, 'roleRecommendations'));
    await Promise.all(existing.docs.map((d) => deleteDoc(d.ref)));

    await Promise.all(
      roles.map((r) => {
        const id = sanitizeId(r.roleId);
        return setDoc(doc(db, 'users', uid, 'roleRecommendations', id), {
          uid,
          roleId: id,
          title: clampString(r.title, 160),
          description: clampString(r.description, 2000),
          matchReason: clampString(r.matchReason, 2000),
          relevantSkills: clampStringList(r.relevantSkills, 40),
          supportingEvidence: clampStringList(r.supportingEvidence, 30, 300),
          skillsToImprove: clampStringList(r.skillsToImprove, 40),
          newSkillsRequired: clampStringList(r.newSkillsRequired, 40),
          learningPath: clampStringList(r.learningPath, 30, 300),
          suggestedProjects: clampStringList(r.suggestedProjects, 20, 300),
          effortEstimate: clampString(r.effortEstimate, 500),
          assumptions: clampString(r.assumptions, 1500),
          rank: Math.max(1, Math.min(50, Math.round(r.rank))),
          isSaved: Boolean(r.isSaved),
          isTarget: Boolean(r.isTarget),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/roleRecommendations`);
  }
}

export async function updateFirestoreRoleFlags(
  uid: string,
  roleId: string,
  flags: { isSaved?: boolean; isTarget?: boolean }
): Promise<void> {
  const id = sanitizeId(roleId);
  try {
    await updateDoc(doc(db, 'users', uid, 'roleRecommendations', id), {
      ...flags,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/roleRecommendations/${id}`);
  }
}

export async function saveFirestoreTargetRequirement(
  uid: string,
  req: TargetRoleRequirement
): Promise<void> {
  const id = sanitizeId(req.roleId);
  try {
    const ref = doc(db, 'users', uid, 'targetRequirements', id);
    const existing = await getDoc(ref);
    const payload = {
      uid,
      roleId: id,
      roleTitle: clampString(req.roleTitle, 160),
      customJdText: clampString(req.customJdText, 12000),
      requirements: req.requirements,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/targetRequirements/${id}`);
  }
}

export async function saveFirestoreSkillGaps(uid: string, gaps: SkillGapItem[]): Promise<void> {
  try {
    const existing = await getDocs(collection(db, 'users', uid, 'skills'));
    await Promise.all(existing.docs.map((d) => deleteDoc(d.ref)));

    await Promise.all(
      gaps.map((g) => {
        const id = sanitizeId(g.skillId);
        return setDoc(doc(db, 'users', uid, 'skills', id), {
          uid,
          skillId: id,
          name: clampString(g.name, 120),
          category: g.category,
          importance: Math.max(1, Math.min(100, Math.round(g.importance))),
          isPriority: Boolean(g.isPriority),
          status: g.status,
          assessedLevel: g.assessedLevel || 'Not Assessed',
          resumeMentioned: Boolean(g.resumeMentioned),
          projectEvidence: Boolean(g.projectEvidence),
          resumeEvidenceNote: clampString(g.resumeEvidenceNote ?? '', 400),
          projectEvidenceNote: clampString(g.projectEvidenceNote ?? '', 400),
          assessmentResultSummary: clampString(g.assessmentResultSummary ?? '', 600),
          evidenceSummary: clampString(g.evidenceSummary, 400),
          whyItMatters: clampString(g.whyItMatters, 1500),
          learningNeeds: clampString(g.learningNeeds, 1500),
          recommendedModuleTitle: clampString(g.recommendedModuleTitle, 200),
          recommendedExercise: clampString(g.recommendedExercise, 1000),
          relatedProjectOpportunity: clampString(g.relatedProjectOpportunity, 1000),
          trainingCompleted: Boolean(g.trainingCompleted),
          assessmentScore: Math.max(0, Math.min(100, Number(g.assessmentScore) || 0)),
          assessmentAttempts: Math.max(0, Math.round(Number(g.assessmentAttempts) || 0)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/skills`);
  }
}

export async function saveFirestoreSingleSkillGap(
  uid: string,
  gap: SkillGapItem
): Promise<void> {
  const id = sanitizeId(gap.skillId || gap.name);
  try {
    const ref = doc(db, 'users', uid, 'skills', id);
    const existing = await getDoc(ref);
    const payload = {
      uid,
      skillId: id,
      name: clampString(gap.name, 120),
      category: gap.category,
      importance: Math.max(1, Math.min(100, Math.round(gap.importance))),
      isPriority: Boolean(gap.isPriority),
      status: gap.status,
      assessedLevel: gap.assessedLevel || 'Not Assessed',
      resumeMentioned: Boolean(gap.resumeMentioned),
      projectEvidence: Boolean(gap.projectEvidence),
      resumeEvidenceNote: clampString(gap.resumeEvidenceNote ?? '', 400),
      projectEvidenceNote: clampString(gap.projectEvidenceNote ?? '', 400),
      assessmentResultSummary: clampString(gap.assessmentResultSummary ?? '', 600),
      evidenceSummary: clampString(gap.evidenceSummary, 400),
      whyItMatters: clampString(gap.whyItMatters, 1500),
      learningNeeds: clampString(gap.learningNeeds, 1500),
      recommendedModuleTitle: clampString(gap.recommendedModuleTitle, 200),
      recommendedExercise: clampString(gap.recommendedExercise, 1000),
      relatedProjectOpportunity: clampString(gap.relatedProjectOpportunity, 1000),
      trainingCompleted: Boolean(gap.trainingCompleted),
      assessmentScore: Math.max(0, Math.min(100, Number(gap.assessmentScore) || 0)),
      assessmentAttempts: Math.max(0, Math.round(Number(gap.assessmentAttempts) || 0)),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/skills/${id}`);
  }
}

export async function updateFirestoreSkillProgress(
  uid: string,
  skillId: string,
  patch: Partial<
    Pick<
      SkillGapItem,
      | 'isPriority'
      | 'status'
      | 'assessedLevel'
      | 'projectEvidence'
      | 'projectEvidenceNote'
      | 'assessmentResultSummary'
      | 'evidenceSummary'
      | 'trainingCompleted'
      | 'assessmentScore'
      | 'assessmentAttempts'
    >
  >
): Promise<void> {
  const id = sanitizeId(skillId);
  try {
    const clamped: Record<string, unknown> = { ...patch, updatedAt: serverTimestamp() };
    if (typeof patch.projectEvidenceNote === 'string') {
      clamped.projectEvidenceNote = clampString(patch.projectEvidenceNote, 400);
    }
    if (typeof patch.assessmentResultSummary === 'string') {
      clamped.assessmentResultSummary = clampString(patch.assessmentResultSummary, 600);
    }
    if (typeof patch.evidenceSummary === 'string') {
      clamped.evidenceSummary = clampString(patch.evidenceSummary, 400);
    }
    await updateDoc(doc(db, 'users', uid, 'skills', id), clamped);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/skills/${id}`);
  }
}

export async function saveFirestoreTrainingModule(
  uid: string,
  mod: TrainingModuleRecord
): Promise<void> {
  const id = sanitizeId(mod.moduleId);
  try {
    const ref = doc(db, 'users', uid, 'trainingModules', id);
    const existing = await getDoc(ref);
    const payload = {
      uid,
      moduleId: id,
      skillName: clampString(mod.skillName, 120),
      difficulty: mod.difficulty,
      moduleContent: mod.moduleContent,
      completedLessons: clampStringList(mod.completedLessons, 50),
      completedExercises: clampStringList(mod.completedExercises, 50),
      assessmentAttempts: Math.max(0, Math.round(mod.assessmentAttempts)),
      lastScore: Math.max(0, Math.min(100, mod.lastScore)),
      passed: Boolean(mod.passed),
      assessedLevel: mod.assessedLevel || 'Not Assessed',
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/trainingModules/${id}`);
  }
}

export async function saveFirestoreProject(uid: string, proj: ProjectRecord): Promise<void> {
  const id = sanitizeId(proj.projectId);
  try {
    const ref = doc(db, 'users', uid, 'projects', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      uid,
      projectId: id,
      title: clampString(proj.title, 200),
      domain: clampString(proj.domain, 100),
      difficultyLevel: proj.difficultyLevel,
      isSaved: Boolean(proj.isSaved),
      isSelected: Boolean(proj.isSelected),
      projectSpec: proj.projectSpec,
      updatedAt: serverTimestamp(),
    };
    if (proj.workspaceData) {
      payload.workspaceData = proj.workspaceData;
    }
    if (proj.evaluationReport) {
      payload.evaluationReport = proj.evaluationReport;
    }
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/projects/${id}`);
  }
}

export async function saveFirestoreResumeDraft(uid: string, draft: ResumeDraft): Promise<void> {
  const id = sanitizeId(draft.draftId || 'current');
  try {
    const ref = doc(db, 'users', uid, 'resumeDrafts', id);
    const existing = await getDoc(ref);
    const payload = {
      uid,
      draftId: id,
      targetRoleTitle: clampString(draft.targetRoleTitle, 160),
      professionalSummary: clampString(draft.professionalSummary, 3000),
      technicalSkills: clampStringList(draft.technicalSkills, 60),
      projectBullets: (draft.projectBullets ?? []).slice(0, 30),
      internshipBullets: (draft.internshipBullets ?? []).slice(0, 30),
      achievements: clampStringList(draft.achievements, 30, 300),
      roleRecommendations: clampStringList(draft.roleRecommendations, 30, 300),
      checklist: (draft.checklist ?? []).slice(0, 30),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/resumeDrafts/${id}`);
  }
}

export async function saveFirestoreInterviewPrep(
  uid: string,
  prep: InterviewPrepRecord
): Promise<void> {
  const id = sanitizeId(prep.prepId || 'current');
  try {
    const ref = doc(db, 'users', uid, 'interviewPreps', id);
    const existing = await getDoc(ref);
    const payload = {
      uid,
      prepId: id,
      targetRoleTitle: clampString(prep.targetRoleTitle, 160),
      prepData: prep.prepData,
      practiceHistory: (prep.practiceHistory ?? []).slice(0, 60),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/interviewPreps/${id}`);
  }
}

function sanitizeQuestionsForFirestore(questions: AssessmentQuestionClient[]): AssessmentQuestionClient[] {
  return sanitizeClientQuestions(questions).map((q) => {
    const clean: AssessmentQuestionClient = {
      id: q.id,
      index: q.index,
      section: q.section,
      sectionLabel: q.sectionLabel,
      difficulty: q.difficulty,
      prompt: q.prompt,
    };
    if (q.options) clean.options = q.options;
    if (q.codeSnippet) clean.codeSnippet = q.codeSnippet;
    if (q.language) clean.language = q.language;
    if (q.inputOutputSpec) clean.inputOutputSpec = q.inputOutputSpec;
    if (q.constraints) clean.constraints = q.constraints;
    if (q.sampleTestCases) clean.sampleTestCases = q.sampleTestCases;
    return clean;
  });
}

export async function createFirestoreAssessmentAttempt(
  uid: string,
  attempt: SkillAssessmentAttemptRecord
): Promise<void> {
  const id = sanitizeId(attempt.attemptId);
  try {
    const ref = doc(db, 'users', uid, 'assessmentAttempts', id);
    await setDoc(ref, {
      uid,
      attemptId: id,
      skillId: sanitizeId(attempt.skillId || attempt.skillName),
      skillName: clampString(attempt.skillName, 120),
      attemptNumber: Math.max(1, Math.min(500, Math.round(attempt.attemptNumber))),
      assessmentVersion: clampString(attempt.assessmentVersion, 40) || 'v2_20q_weighted',
      questions: sanitizeQuestionsForFirestore(attempt.questions),
      responses: sanitizeAssessmentResponses(attempt.responses),
      status: 'in_progress',
      locked: false,
      startedAtIso: clampString(attempt.startedAtIso, 60) || new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/assessmentAttempts/${id}`);
  }
}

export async function saveFirestoreAssessmentResponses(
  uid: string,
  attemptId: string,
  responses: Record<string, AssessmentResponseItem>
): Promise<void> {
  const id = sanitizeId(attemptId);
  try {
    await updateDoc(doc(db, 'users', uid, 'assessmentAttempts', id), {
      responses: sanitizeAssessmentResponses(responses),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/assessmentAttempts/${id}`);
  }
}

export async function lockFirestoreAssessmentSubmission(
  uid: string,
  attemptId: string,
  responses: Record<string, AssessmentResponseItem>,
  submittedAtIso: string
): Promise<void> {
  const id = sanitizeId(attemptId);
  try {
    await updateDoc(doc(db, 'users', uid, 'assessmentAttempts', id), {
      responses: sanitizeAssessmentResponses(responses),
      status: 'submitted_pending_evaluation',
      locked: true,
      submittedAtIso: clampString(submittedAtIso, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/assessmentAttempts/${id}`);
  }
}

export async function finalizeFirestoreAssessmentEvaluation(
  uid: string,
  attempt: SkillAssessmentAttemptRecord
): Promise<void> {
  const id = sanitizeId(attempt.attemptId);
  try {
    await updateDoc(doc(db, 'users', uid, 'assessmentAttempts', id), {
      status: 'evaluated',
      evaluatedAtIso: clampString(attempt.evaluatedAtIso || new Date().toISOString(), 60),
      evaluationMethodNote: clampString(attempt.evaluationMethodNote || '', 500),
      sectionScores: attempt.sectionScores ?? {
        mcq: 0,
        logicalThinking: 0,
        debugging: 0,
        coding: 0,
      },
      finalScore: Math.max(0, Math.min(100, Math.round(attempt.finalScore ?? 0))),
      assessedLevel: attempt.assessedLevel ?? 'Beginner — Needs Foundation',
      recommendedStatus: attempt.recommendedStatus ?? 'needs_improvement',
      strengths: clampStringList(attempt.strengths ?? [], 20, 400),
      areasForImprovement: clampStringList(attempt.areasForImprovement ?? [], 20, 400),
      recommendedNextSteps: clampStringList(attempt.recommendedNextSteps ?? [], 20, 400),
      targetedLearningPlan: (attempt.targetedLearningPlan ?? []).slice(0, 6),
      questionOutcomes: (attempt.questionOutcomes ?? []).slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/assessmentAttempts/${id}`);
  }
}

