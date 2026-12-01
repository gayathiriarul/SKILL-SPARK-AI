import type { AssessedSkillLevel, SkillVerificationStatus } from '../types';

export const MAX_PRIORITY_ASSESSMENT_SKILLS = 5;

export const SKILL_VERIFICATION_ORDER: SkillVerificationStatus[] = [
  'resume_mentioned',
  'project_evidence',
  'assessment_required',
  'assessment_in_progress',
  'assessment_completed',
  'practically_assessed',
  'needs_improvement',
];

export interface SkillStatusMeta {
  label: string;
  shortLabel: string;
  description: string;
  textColor: string;
  badgeStyle: string;
  cardAccent: string;
}

export const SKILL_STATUS_META: Record<SkillVerificationStatus, SkillStatusMeta> = {
  resume_mentioned: {
    label: 'Resume Mentioned',
    shortLabel: 'Resume Mentioned',
    description: 'Appears in your resume or profile. Practical assessment is still required.',
    textColor: 'text-slate-700',
    badgeStyle: 'bg-slate-100 text-slate-800 border-slate-200',
    cardAccent: 'text-slate-700',
  },
  project_evidence: {
    label: 'Project Evidence Available',
    shortLabel: 'Project Evidence',
    description:
      'Used in a described or completed project — supporting context only until practically assessed.',
    textColor: 'text-blue-700',
    badgeStyle: 'bg-blue-50 text-blue-800 border-blue-200',
    cardAccent: 'text-blue-700',
  },
  assessment_required: {
    label: 'Assessment Required',
    shortLabel: 'Assessment Required',
    description: 'Practical knowledge has not been evaluated yet.',
    textColor: 'text-rose-700',
    badgeStyle: 'bg-rose-50 text-rose-800 border-rose-200',
    cardAccent: 'text-rose-700',
  },
  assessment_in_progress: {
    label: 'Assessment In Progress',
    shortLabel: 'In Progress',
    description: 'Practical assessment started and awaiting final submission.',
    textColor: 'text-indigo-700',
    badgeStyle: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    cardAccent: 'text-indigo-700',
  },
  assessment_completed: {
    label: 'Assessment Completed',
    shortLabel: 'Completed',
    description: 'Submission received and awaiting completed AI evaluation before final verification.',
    textColor: 'text-violet-700',
    badgeStyle: 'bg-violet-50 text-violet-800 border-violet-200',
    cardAccent: 'text-violet-700',
  },
  practically_assessed: {
    label: 'Practically Assessed',
    shortLabel: 'Practically Assessed',
    description: 'Submitted practical assessment evaluated and passed with an assigned skill level.',
    textColor: 'text-emerald-700',
    badgeStyle: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    cardAccent: 'text-emerald-700',
  },
  needs_improvement: {
    label: 'Needs Improvement',
    shortLabel: 'Needs Improvement',
    description: 'Practical assessment evaluation indicates concepts or implementation need revision.',
    textColor: 'text-amber-700',
    badgeStyle: 'bg-amber-50 text-amber-900 border-amber-200',
    cardAccent: 'text-amber-700',
  },
};

const CANONICAL_SKILL_ALIASES: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  es6: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  py: 'Python',
  python3: 'Python',
  python: 'Python',
  java: 'Java',
  'core java': 'Java',
  'c++': 'C++',
  cpp: 'C++',
  csharp: 'C#',
  'c#': 'C#',
  sql: 'SQL',
  mysql: 'MySQL',
  postgres: 'PostgreSQL',
  postgresql: 'PostgreSQL',
  mongodb: 'MongoDB',
  mongo: 'MongoDB',
  react: 'React',
  reactjs: 'React',
  'react.js': 'React',
  node: 'Node.js',
  nodejs: 'Node.js',
  'node.js': 'Node.js',
  express: 'Express.js',
  expressjs: 'Express.js',
  'express.js': 'Express.js',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  spring: 'Spring Boot',
  'spring boot': 'Spring Boot',
  springboot: 'Spring Boot',
  'rest api': 'REST APIs',
  'rest apis': 'REST APIs',
  restful: 'REST APIs',
  'restful apis': 'REST APIs',
  rest: 'REST APIs',
  git: 'Git',
  github: 'Git & GitHub',
  'git & github': 'Git & GitHub',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
  k8s: 'Kubernetes',
  aws: 'AWS',
  'amazon web services': 'AWS',
  html: 'HTML',
  html5: 'HTML',
  css: 'CSS',
  css3: 'CSS',
  tailwind: 'Tailwind CSS',
  'tailwind css': 'Tailwind CSS',
};

const IRRELEVANT_KEYWORDS = new Set([
  'ms office',
  'microsoft office',
  'ms word',
  'microsoft word',
  'ms excel',
  'microsoft excel',
  'powerpoint',
  'vs code',
  'visual studio code',
  'vscode',
  'intellij',
  'eclipse',
  'notepad++',
  'communication',
  'teamwork',
  'leadership',
  'time management',
  'problem solving',
  'critical thinking',
  'hardworking',
  'adaptability',
  'english',
  'windows',
  'macos',
  'linux basics',
  'google docs',
  'canva',
  'figma basics',
  'agile',
  'scrum',
]);

export function canonicalizeSkillName(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const alias = CANONICAL_SKILL_ALIASES[trimmed.toLowerCase()];
  return alias ?? trimmed;
}

export function isRelevantTechnicalSkill(raw: string): boolean {
  const canonical = canonicalizeSkillName(raw);
  if (!canonical || canonical.length < 2) return false;
  return !IRRELEVANT_KEYWORDS.has(canonical.toLowerCase());
}

export const ASSESSMENT_PASSING_SCORE = 60;

export const ASSESSMENT_SECTION_META = {
  mcq: {
    key: 'mcq' as const,
    label: 'Section A — MCQ',
    shortLabel: 'MCQ',
    count: 10,
    weightPercent: 20,
    weight: 0.2,
    difficulty: 'Basic to Intermediate',
  },
  logical_thinking: {
    key: 'logical_thinking' as const,
    label: 'Section B — Logical Thinking',
    shortLabel: 'Logical Thinking',
    count: 5,
    weightPercent: 30,
    weight: 0.3,
    difficulty: 'Basic to Intermediate',
  },
  debugging: {
    key: 'debugging' as const,
    label: 'Section C — Debugging',
    shortLabel: 'Debugging',
    count: 3,
    weightPercent: 30,
    weight: 0.3,
    difficulty: 'Intermediate',
  },
  coding: {
    key: 'coding' as const,
    label: 'Section D — Coding',
    shortLabel: 'Coding',
    count: 2,
    weightPercent: 20,
    weight: 0.2,
    difficulty: 'Basic to Intermediate',
  },
};

export function computeWeightedAssessmentScore(scores: {
  mcq: number;
  logicalThinking: number;
  debugging: number;
  coding: number;
}): number {
  const clamp = (n: number) => Math.max(0, Math.min(100, Number(n) || 0));
  const weighted =
    clamp(scores.mcq) * 0.2 +
    clamp(scores.logicalThinking) * 0.3 +
    clamp(scores.debugging) * 0.3 +
    clamp(scores.coding) * 0.2;
  return Math.max(0, Math.min(100, Math.round(weighted)));
}

export function deriveAssessmentLevelBand(finalScore: number): {
  level: AssessedSkillLevel;
  passed: boolean;
  status: 'practically_assessed' | 'needs_improvement';
} {
  const score = Math.max(0, Math.min(100, Math.round(finalScore)));
  if (score <= 39) {
    return {
      level: 'Beginner — Needs Foundation',
      passed: false,
      status: 'needs_improvement',
    };
  }
  if (score <= 59) {
    return {
      level: 'Developing — Basic Understanding',
      passed: false,
      status: 'needs_improvement',
    };
  }
  if (score <= 74) {
    return {
      level: 'Intermediate — Practical Understanding',
      passed: true,
      status: 'practically_assessed',
    };
  }
  if (score <= 89) {
    return {
      level: 'Strong — Good Practical Understanding',
      passed: true,
      status: 'practically_assessed',
    };
  }
  return {
    level: 'Strong — High Assessment Performance',
    passed: true,
    status: 'practically_assessed',
  };
}

export function deriveAssessedLevel(score: number, passed: boolean): AssessedSkillLevel {
  if (!passed && score < 60) {
    return deriveAssessmentLevelBand(score).level;
  }
  if (!passed) return 'Needs Improvement';
  return deriveAssessmentLevelBand(score).level;
}

export function isSkillPracticallyAssessed(status: SkillVerificationStatus): boolean {
  return status === 'practically_assessed';
}

export function requiresSkillAssessment(status: SkillVerificationStatus): boolean {
  return status !== 'practically_assessed';
}

