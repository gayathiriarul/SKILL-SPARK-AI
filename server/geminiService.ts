import crypto from 'crypto';
import { ThinkingLevel, Type } from '@google/genai';
import {
  executeManagedAiRequest,
  FALLBACK_MODEL,
  GeminiApiError,
  getAiClient,
  getAiManagerDiagnostics,
  probeGeminiModels,
} from './aiManager.ts';
import {
  getAssessmentKeyRecord,
  saveAssessmentKeyRecord,
  type McqPrivateKey,
  type OpenEndedPrivateKey,
} from './assessmentKeyStore.ts';

export { GeminiApiError, getAiManagerDiagnostics, probeGeminiModels };

export interface AiExecutionResult<T> {
  data: T;
  modelUsed: string;
  cacheHit: boolean;
}

const MAX_PRIORITY_SKILLS = 5;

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

function canonicalizeSkillName(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  return CANONICAL_SKILL_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

function isRelevantTechnicalSkill(raw: string): boolean {
  const canonical = canonicalizeSkillName(raw);
  if (!canonical || canonical.length < 2) return false;
  return !IRRELEVANT_KEYWORDS.has(canonical.toLowerCase());
}

export function cleanResumeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/^\s*page\s+\d+(?:\s+of\s+\d+)?\s*$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim()
    .slice(0, 14000);
}

function compactObject(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined || val === null) continue;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) out[key] = trimmed;
      continue;
    }
    if (Array.isArray(val)) {
      if (val.length > 0) out[key] = val;
      continue;
    }
    out[key] = val;
  }
  return out;
}

function compactProfileForAi(profile: Record<string, unknown>, includeCustomJd = false): Record<string, unknown> {
  const allowed: Record<string, unknown> = {
    name: profile.name,
    degree: profile.degree,
    graduationYear: profile.graduationYear,
    experienceLevel: profile.experienceLevel,
    interestedDomains: profile.interestedDomains,
    preferredRoles: profile.preferredRoles,
    preferredLanguages: profile.preferredLanguages,
    preferredTechnologies: profile.preferredTechnologies,
    preferredWorkType: profile.preferredWorkType,
    careerInterests: profile.careerInterests,
    previousInternships: profile.previousInternships,
    academicProjects: profile.academicProjects,
    personalProjects: profile.personalProjects,
    technicalExperience: profile.technicalExperience,
    selectedRoleTitle: profile.selectedRoleTitle,
  };
  if (includeCustomJd && typeof profile.customJobDescription === 'string') {
    allowed.customJobDescription = profile.customJobDescription.slice(0, 5000);
  }
  return compactObject(allowed);
}

function compactResumeForAi(resumeAnalysis: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!resumeAnalysis) return null;
  const personal = (resumeAnalysis.personalInfo ?? {}) as Record<string, unknown>;
  const tech = (resumeAnalysis.technicalInfo ?? {}) as Record<string, unknown>;
  const summary = (resumeAnalysis.summary ?? {}) as Record<string, unknown>;
  return compactObject({
    education: personal.education,
    degree: personal.degree,
    graduationYear: personal.graduationYear,
    certifications: personal.certifications,
    technicalInfo: compactObject(tech),
    experience: resumeAnalysis.experience,
    projects: resumeAnalysis.projects,
    skillClassifications: resumeAnalysis.skillClassifications,
    existingSkills: summary.existingSkills,
    projectExperience: summary.projectExperience,
  });
}

async function generateStructuredJson<T>(options: {
  operationName: string;
  cacheKeyInput: unknown;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  ttlMs?: number;
  bypassCache?: boolean;
  maxOutputTokens?: number;
}): Promise<AiExecutionResult<T>> {
  const ai = getAiClient();
  return executeManagedAiRequest<T>({
    operationName: options.operationName,
    cacheKeyInput: options.cacheKeyInput,
    ttlMs: options.ttlMs,
    bypassCache: options.bypassCache,
    executeWithModel: async (modelName) => {
      const config: Record<string, unknown> = {
        systemInstruction: options.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: options.responseSchema,
        maxOutputTokens: options.maxOutputTokens ?? 6144,
      };
      if (modelName === FALLBACK_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await ai.models.generateContent({
        model: modelName,
        contents: options.userPrompt,
        config,
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        throw new GeminiApiError('Model returned an empty response.', 502, true, 'SERVICE_UNAVAILABLE');
      }
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new GeminiApiError(
          'Model returned malformed JSON. Please retry.',
          502,
          true,
          'UPSTREAM_ERROR'
        );
      }
    },
  });
}

export async function analyzeResumeWithGemini(
  resumeText: string,
  studentProfile: Record<string, unknown>
) {
  const cleanedText = cleanResumeText(resumeText);
  const compactProfile = compactObject({
    name: studentProfile.name,
    degree: studentProfile.degree,
    graduationYear: studentProfile.graduationYear,
    experienceLevel: studentProfile.experienceLevel,
  });

  const systemInstruction = `You are a careful, evidence-oriented career intelligence analyzer for college students and fresh graduates.
Rules:
1. Extract ONLY facts explicitly stated in the resume text. Never fabricate companies, degrees, certifications, projects, or metrics.
2. A resume, profile mention, or project description NEVER automatically proves practical skill proficiency.
3. Deduplicate skills into standard canonical technical names (e.g., use "JavaScript" instead of "JS", "PostgreSQL" instead of "Postgres", "REST APIs" instead of "REST").
4. EXCLUDE generic soft skills, office suites (MS Office, Word, Excel), OS names, and basic editors/IDEs (VS Code, Eclipse, IntelliJ) from skillClassifications.
5. Classify every extracted technical skill strictly into one of these 3 initial states:
   - "project_evidence": explicitly used in a described project or internship in the resume (supporting context only; practical assessment is still required)
   - "resume_mentioned": listed in skills/summary/coursework without concrete project usage details
   - "assessment_required": mentioned passively or unclear context, requiring practical assessment
6. Set isPriority=true for at most 5 highest-value core technical skills (programming languages, core frameworks, databases). Set isPriority=false for minor/secondary tools.
7. NEVER mark any skill from a resume or project as verified or practically assessed.
8. Keep all notes, summaries, and action items crisp, plain-language, and concise (1-2 sentences each).`;

  const userPrompt = `Profile:${JSON.stringify(compactProfile)}\nResume:\n"""\n${cleanedText}\n"""`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      personalInfo: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          email: { type: Type.STRING },
          education: { type: Type.STRING },
          degree: { type: Type.STRING },
          graduationYear: { type: Type.STRING },
          certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['name', 'email', 'education', 'degree', 'graduationYear', 'certifications'],
      },
      technicalInfo: {
        type: Type.OBJECT,
        properties: {
          programmingLanguages: { type: Type.ARRAY, items: { type: Type.STRING } },
          frameworks: { type: Type.ARRAY, items: { type: Type.STRING } },
          libraries: { type: Type.ARRAY, items: { type: Type.STRING } },
          databases: { type: Type.ARRAY, items: { type: Type.STRING } },
          developerTools: { type: Type.ARRAY, items: { type: Type.STRING } },
          cloudPlatforms: { type: Type.ARRAY, items: { type: Type.STRING } },
          otherTechnologies: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'programmingLanguages',
          'frameworks',
          'libraries',
          'databases',
          'developerTools',
          'cloudPlatforms',
          'otherTechnologies',
        ],
      },
      experience: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            role: { type: Type.STRING },
            organization: { type: Type.STRING },
            duration: { type: Type.STRING },
            responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['role', 'organization', 'duration', 'responsibilities'],
        },
      },
      projects: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            problemStatement: { type: Type.STRING },
            technologiesUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
            features: { type: Type.ARRAY, items: { type: Type.STRING } },
            contributions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['name', 'problemStatement', 'technologiesUsed', 'features', 'contributions'],
        },
      },
      additionalInfo: {
        type: Type.OBJECT,
        properties: {
          areasOfInterest: { type: Type.ARRAY, items: { type: Type.STRING } },
          softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
          careerPreferences: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['areasOfInterest', 'softSkills', 'achievements', 'careerPreferences'],
      },
      skillClassifications: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            category: { type: Type.STRING },
            classification: {
              type: Type.STRING,
              enum: ['resume_mentioned', 'project_evidence', 'assessment_required'],
            },
            evidenceNote: { type: Type.STRING },
            isPriority: { type: Type.BOOLEAN },
          },
          required: ['name', 'category', 'classification', 'evidenceNote', 'isPriority'],
        },
      },
      summary: {
        type: Type.OBJECT,
        properties: {
          existingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          projectExperience: { type: Type.STRING },
          strongestEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
          missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedNextActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'existingSkills',
          'projectExperience',
          'strongestEvidence',
          'missingInformation',
          'recommendedNextActions',
        ],
      },
    },
    required: [
      'personalInfo',
      'technicalInfo',
      'experience',
      'projects',
      'additionalInfo',
      'skillClassifications',
      'summary',
    ],
  };

  const result = await generateStructuredJson<{
    skillClassifications?: {
      name: string;
      category: string;
      classification: string;
      evidenceNote: string;
      isPriority?: boolean;
    }[];
    [key: string]: unknown;
  }>({
    operationName: 'analyze-resume',
    cacheKeyInput: { cleanedText, compactProfile, v: 3 },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });

  if (Array.isArray(result.data.skillClassifications)) {
    const dedupedMap = new Map<
      string,
      {
        name: string;
        category: string;
        classification: 'resume_mentioned' | 'project_evidence' | 'assessment_required';
        evidenceNote: string;
        isPriority: boolean;
      }
    >();

    for (const sk of result.data.skillClassifications) {
      if (!isRelevantTechnicalSkill(sk.name)) continue;
      const canonicalName = canonicalizeSkillName(sk.name);
      const key = canonicalName.toLowerCase();
      const safeClassification: 'resume_mentioned' | 'project_evidence' | 'assessment_required' =
        sk.classification === 'project_evidence'
          ? 'project_evidence'
          : sk.classification === 'resume_mentioned'
          ? 'resume_mentioned'
          : 'assessment_required';

      const prev = dedupedMap.get(key);
      if (!prev) {
        dedupedMap.set(key, {
          name: canonicalName,
          category: sk.category || 'Technical',
          classification: safeClassification,
          evidenceNote: sk.evidenceNote || '',
          isPriority: Boolean(sk.isPriority),
        });
      } else {
        const upgradeToProject = safeClassification === 'project_evidence';
        dedupedMap.set(key, {
          ...prev,
          classification: upgradeToProject
            ? 'project_evidence'
            : prev.classification === 'assessment_required'
            ? safeClassification
            : prev.classification,
          evidenceNote: prev.evidenceNote || sk.evidenceNote || '',
          isPriority: prev.isPriority || Boolean(sk.isPriority),
        });
      }
    }

    const dedupedList = Array.from(dedupedMap.values());
    let priorityAssigned = 0;
    // First pass: honor explicit priority items up to MAX_PRIORITY_SKILLS
    const ranked = [...dedupedList].sort((a, b) => {
      const aScore = (a.isPriority ? 2 : 0) + (a.classification === 'project_evidence' ? 1 : 0);
      const bScore = (b.isPriority ? 2 : 0) + (b.classification === 'project_evidence' ? 1 : 0);
      return bScore - aScore;
    });
    const priorityNames = new Set<string>();
    for (const item of ranked) {
      if (priorityAssigned >= MAX_PRIORITY_SKILLS) break;
      priorityNames.add(item.name.toLowerCase());
      priorityAssigned++;
    }

    result.data.skillClassifications = dedupedList.map((item) => ({
      ...item,
      isPriority: priorityNames.has(item.name.toLowerCase()),
    }));
  }
  return result;
}

export async function recommendRolesWithGemini(
  studentProfile: Record<string, unknown>,
  resumeAnalysis: Record<string, unknown> | null,
  practicallyAssessedSkills: string[]
) {
  const compactProfile = compactProfileForAi(studentProfile);
  const compactResume = compactResumeForAi(resumeAnalysis);

  const systemInstruction = `You are a technical career advisor for students and fresh graduates.
Rules:
1. Recommend 4 to 5 entry-level technology job roles that directly fit the student's actual resume (skills, education, projects, experience), preferences, and practically assessed skills. Never recommend generic roles disconnected from the resume when resume evidence is present.
2. Choose realistic roles such as Java Developer, Python Developer, Frontend Developer, Backend Developer, Full Stack Developer, Software Engineer, Mobile Application Developer, Data Analyst, Data Engineer, Machine Learning Engineer, AI Application Developer, QA Engineer, Automation Tester, Cloud Support Engineer, DevOps Engineer, UI/UX Designer, or Cybersecurity Analyst.
3. NEVER guarantee employment or treat resume/project mentions as practically verified skills.
4. Distinguish Role Suitability (why the resume & preferences fit) from Practically Assessed Skills vs Unassessed Resume/Project Claims and Missing Skills.
5. Keep text concise and concrete.`;

  const userPrompt = `Profile:${JSON.stringify(compactProfile)}\nResumeAnalysis:${JSON.stringify(compactResume ?? 'No resume uploaded yet')}\nPracticallyAssessedSkills:${JSON.stringify(practicallyAssessedSkills)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      roles: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            roleId: { type: Type.STRING },
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            matchReason: { type: Type.STRING },
            relevantSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            supportingEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            skillsToImprove: { type: Type.ARRAY, items: { type: Type.STRING } },
            newSkillsRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
            learningPath: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedProjects: { type: Type.ARRAY, items: { type: Type.STRING } },
            effortEstimate: { type: Type.STRING },
            assumptions: { type: Type.STRING },
            rank: { type: Type.INTEGER },
          },
          required: [
            'roleId',
            'title',
            'description',
            'matchReason',
            'relevantSkills',
            'supportingEvidence',
            'skillsToImprove',
            'newSkillsRequired',
            'learningPath',
            'suggestedProjects',
            'effortEstimate',
            'assumptions',
            'rank',
          ],
        },
      },
    },
    required: ['roles'],
  };

  return generateStructuredJson<{ roles: unknown[] }>({
    operationName: 'recommend-roles',
    cacheKeyInput: { compactProfile, compactResume, practicallyAssessedSkills, v: 2 },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });
}

export async function generateRoleRequirementsWithGemini(
  roleTitle: string,
  customJdText: string,
  experienceLevel: string
) {
  const normalizedJd = customJdText.trim().slice(0, 6000);
  const systemInstruction = `You are a senior engineering hiring advisor creating focused, entry-level industry skill requirements.
Rules:
1. Focus strictly on 5 to 8 practical technical skills total: 4 to 5 "Core" skills plus up to 3 "Commonly Useful" or "Optional Advanced" skills. Avoid minor tools or generic soft skills.
2. Explain the practical purpose of every skill concisely in plain language.
3. Explicitly note that different employers use varying tech stacks and tools.
4. If a custom job description is provided, tailor requirements faithfully to that JD.`;

  const userPrompt = `TargetRole:${roleTitle}\nLevel:${experienceLevel}\nCustomJD:${normalizedJd || 'None'}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      roleOverview: { type: Type.STRING },
      stackDisclaimer: { type: Type.STRING },
      skills: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            tier: { type: Type.STRING, enum: ['Core', 'Commonly Useful', 'Optional Advanced'] },
            purpose: { type: Type.STRING },
            keyTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            stackNote: { type: Type.STRING },
          },
          required: ['name', 'tier', 'purpose', 'keyTopics', 'stackNote'],
        },
      },
    },
    required: ['roleOverview', 'stackDisclaimer', 'skills'],
  };

  return generateStructuredJson({
    operationName: 'role-requirements',
    cacheKeyInput: { roleTitle, normalizedJd, experienceLevel, v: 2 },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
    ttlMs: 60 * 60 * 1000,
  });
}

export async function analyzeSkillGapsWithGemini(
  roleTitle: string,
  requirements: Record<string, unknown>,
  resumeAnalysis: Record<string, unknown> | null,
  studentProfile: Record<string, unknown>,
  existingPracticallyAssessedSkills: string[],
  existingNeedsImprovementSkills: string[],
  existingAssessmentInProgressSkills: string[] = [],
  existingAssessmentCompletedSkills: string[] = []
) {
  const compactProfile = compactProfileForAi(studentProfile);
  const compactResume = compactResumeForAi(resumeAnalysis);

  const systemInstruction = `You are a personalized skill gap and practical verification analyst.
Rules:
1. Include ONLY skills explicitly supported by TargetRole Requirements or the student's Resume/Profile. Never invent unrelated skills.
2. Deduplicate equivalent skills into canonical technical names and exclude irrelevant non-technical, office, or IDE keywords (e.g., MS Office, VS Code, Communication).
3. CRITICAL: A resume mention, profile claim, or project description NEVER automatically proves practical skill proficiency.
4. Classify each skill strictly into one of 7 categories:
   - "practically_assessed": ONLY if explicitly listed in PracticallyAssessedSkills (passed a real practical assessment).
   - "needs_improvement": if listed in NeedsImprovementSkills (failed or needs revision after assessment).
   - "assessment_completed": if listed in AssessmentCompletedSkills (submitted and awaiting final evaluation).
   - "assessment_in_progress": if listed in AssessmentInProgressSkills.
   - "project_evidence": backed by a described resume or platform project, NOT yet practically assessed.
   - "resume_mentioned": listed in resume or profile without project evidence or practical assessment.
   - "assessment_required": missing from resume/projects or unassessed and requiring practical assessment.
5. Set assessedLevel strictly:
   - "Needs Improvement" for "needs_improvement"
   - "Foundational", "Intermediate", or "Proficient" ONLY for "practically_assessed"
   - "Not Assessed" for all other categories ("resume_mentioned", "project_evidence", "assessment_required", "assessment_in_progress", "assessment_completed").
6. Keep evidence strictly separated:
   - resumeMentioned (boolean) + resumeEvidenceNote (short note of resume/profile mention, or empty string if absent)
   - projectEvidence (boolean) + projectEvidenceNote (short note of project usage, or empty string if absent)
   - assessmentResultSummary (short summary of assessment result, or "Not assessed yet — practical assessment required")
   - evidenceSummary (1 concise combined sentence)
7. Prioritize Core technical skills first (importance 1-100 where 100 is highest). Set isPriority=true for at most 5 highest-impact skills for initial practical assessment; set isPriority=false for remaining secondary skills.`;

  const userPrompt = `TargetRole:${roleTitle}\nRequirements:${JSON.stringify(requirements)}\nProfile:${JSON.stringify(compactProfile)}\nResume:${JSON.stringify(compactResume ?? 'None')}\nPracticallyAssessedSkills:${JSON.stringify(existingPracticallyAssessedSkills)}\nNeedsImprovementSkills:${JSON.stringify(existingNeedsImprovementSkills)}\nAssessmentCompletedSkills:${JSON.stringify(existingAssessmentCompletedSkills)}\nAssessmentInProgressSkills:${JSON.stringify(existingAssessmentInProgressSkills)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      gaps: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            skillId: { type: Type.STRING },
            name: { type: Type.STRING },
            category: { type: Type.STRING, enum: ['Core', 'Commonly Useful', 'Optional Advanced'] },
            importance: { type: Type.INTEGER },
            isPriority: { type: Type.BOOLEAN },
            status: {
              type: Type.STRING,
              enum: [
                'resume_mentioned',
                'project_evidence',
                'assessment_required',
                'assessment_in_progress',
                'assessment_completed',
                'practically_assessed',
                'needs_improvement',
              ],
            },
            assessedLevel: {
              type: Type.STRING,
              enum: ['Not Assessed', 'Foundational', 'Intermediate', 'Proficient', 'Needs Improvement'],
            },
            resumeMentioned: { type: Type.BOOLEAN },
            projectEvidence: { type: Type.BOOLEAN },
            resumeEvidenceNote: { type: Type.STRING },
            projectEvidenceNote: { type: Type.STRING },
            assessmentResultSummary: { type: Type.STRING },
            evidenceSummary: { type: Type.STRING },
            whyItMatters: { type: Type.STRING },
            learningNeeds: { type: Type.STRING },
            recommendedModuleTitle: { type: Type.STRING },
            recommendedExercise: { type: Type.STRING },
            relatedProjectOpportunity: { type: Type.STRING },
          },
          required: [
            'skillId',
            'name',
            'category',
            'importance',
            'isPriority',
            'status',
            'assessedLevel',
            'resumeMentioned',
            'projectEvidence',
            'resumeEvidenceNote',
            'projectEvidenceNote',
            'assessmentResultSummary',
            'evidenceSummary',
            'whyItMatters',
            'learningNeeds',
            'recommendedModuleTitle',
            'recommendedExercise',
            'relatedProjectOpportunity',
          ],
        },
      },
      roadmapPhases: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            phaseTitle: { type: Type.STRING },
            focusSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            goal: { type: Type.STRING },
          },
          required: ['phaseTitle', 'focusSkills', 'goal'],
        },
      },
    },
    required: ['gaps', 'roadmapPhases'],
  };

  const result = await generateStructuredJson<{
    gaps?: {
      name: string;
      category?: string;
      importance?: number;
      isPriority?: boolean;
      status: string;
      assessedLevel: string;
      resumeMentioned?: boolean;
      projectEvidence?: boolean;
      resumeEvidenceNote?: string;
      projectEvidenceNote?: string;
      assessmentResultSummary?: string;
      evidenceSummary?: string;
      [key: string]: unknown;
    }[];
    roadmapPhases?: unknown[];
  }>({
    operationName: 'skill-gaps',
    cacheKeyInput: {
      roleTitle,
      requirements,
      compactResume,
      compactProfile,
      existingPracticallyAssessedSkills,
      existingNeedsImprovementSkills,
      existingAssessmentCompletedSkills,
      existingAssessmentInProgressSkills,
      v: 3,
    },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });

  const assessedSet = new Set(
    existingPracticallyAssessedSkills.map((s) => canonicalizeSkillName(s).toLowerCase())
  );
  const needsImpSet = new Set(
    existingNeedsImprovementSkills.map((s) => canonicalizeSkillName(s).toLowerCase())
  );
  const completedSet = new Set(
    existingAssessmentCompletedSkills.map((s) => canonicalizeSkillName(s).toLowerCase())
  );
  const inProgressSet = new Set(
    existingAssessmentInProgressSkills.map((s) => canonicalizeSkillName(s).toLowerCase())
  );

  if (Array.isArray(result.data.gaps)) {
    const dedupedGaps = new Map<string, (typeof result.data.gaps)[number]>();

    for (const g of result.data.gaps) {
      if (!isRelevantTechnicalSkill(String(g.name || ''))) continue;
      const canonicalName = canonicalizeSkillName(String(g.name || ''));
      const key = canonicalName.toLowerCase();

      let resolvedStatus = g.status;
      let resolvedLevel = g.assessedLevel;

      if (assessedSet.has(key)) {
        resolvedStatus = 'practically_assessed';
      } else if (needsImpSet.has(key)) {
        resolvedStatus = 'needs_improvement';
        resolvedLevel = 'Needs Improvement';
      } else if (completedSet.has(key)) {
        resolvedStatus = 'assessment_completed';
        resolvedLevel = 'Not Assessed';
      } else if (inProgressSet.has(key)) {
        resolvedStatus = 'assessment_in_progress';
        resolvedLevel = 'Not Assessed';
      } else {
        // Unassessed skills can NEVER be marked practically_assessed or assessment_completed
        if (resolvedStatus === 'practically_assessed' || resolvedStatus === 'assessment_completed') {
          resolvedStatus = g.projectEvidence
            ? 'project_evidence'
            : g.resumeMentioned
            ? 'resume_mentioned'
            : 'assessment_required';
        }
        if (
          resolvedStatus !== 'resume_mentioned' &&
          resolvedStatus !== 'project_evidence' &&
          resolvedStatus !== 'assessment_required' &&
          resolvedStatus !== 'assessment_in_progress' &&
          resolvedStatus !== 'needs_improvement'
        ) {
          resolvedStatus = g.projectEvidence
            ? 'project_evidence'
            : g.resumeMentioned
            ? 'resume_mentioned'
            : 'assessment_required';
        }
        resolvedLevel = resolvedStatus === 'needs_improvement' ? 'Needs Improvement' : 'Not Assessed';
      }

      const normalizedGap = {
        ...g,
        name: canonicalName,
        status: resolvedStatus,
        assessedLevel: resolvedLevel,
        resumeMentioned: Boolean(g.resumeMentioned),
        projectEvidence: Boolean(g.projectEvidence),
        resumeEvidenceNote: g.resumeMentioned
          ? String(g.resumeEvidenceNote || '').trim() || `Listed on resume/profile as ${canonicalName}.`
          : '',
        projectEvidenceNote: g.projectEvidence
          ? String(g.projectEvidenceNote || '').trim() || `Applied in described project context.`
          : '',
        assessmentResultSummary:
          resolvedStatus === 'practically_assessed' || resolvedStatus === 'needs_improvement'
            ? String(g.assessmentResultSummary || '').trim() || `Assessed level: ${resolvedLevel}`
            : resolvedStatus === 'assessment_completed'
            ? 'Assessment submitted — awaiting completed AI evaluation.'
            : resolvedStatus === 'assessment_in_progress'
            ? 'Practical assessment started — awaiting final submission.'
            : 'Not assessed yet — practical assessment required.',
      };

      const prev = dedupedGaps.get(key);
      if (!prev || Number(normalizedGap.importance ?? 0) > Number(prev.importance ?? 0)) {
        dedupedGaps.set(key, normalizedGap);
      }
    }

    const tierWeight = (cat: unknown) =>
      cat === 'Core' ? 300 : cat === 'Commonly Useful' ? 200 : 100;

    const sorted = Array.from(dedupedGaps.values()).sort((a, b) => {
      const aScore = tierWeight(a.category) + Number(a.importance ?? 70);
      const bScore = tierWeight(b.category) + Number(b.importance ?? 70);
      return bScore - aScore;
    });

    result.data.gaps = sorted.map((g, idx) => ({
      ...g,
      isPriority: idx < MAX_PRIORITY_SKILLS,
    }));
  }

  return result;
}

export async function generateTrainingModuleWithGemini(
  skillName: string,
  roleTitle: string,
  difficulty: string,
  learningNeeds: string
) {
  const systemInstruction = `You are a patient, crystal-clear technical tutor teaching a college student.
Create a complete, practical learning module with all 14 elements (concise and focused for fast study):
1. introduction
2. whyItMatters
3. prerequisites
4. learningObjectives
5. conceptExplanation
6. practicalExamples (2 examples)
7. codeExamples (1-2 realistic, well-commented snippets)
8. stepByStepImplementation
9. commonMistakes
10. practicalExercises (2 exercises with hints)
11. miniChallenges (1-2 challenges with acceptanceCriteria)
12. knowledgeAssessment (4 multiple-choice questions with 4 options, correctIndex 0-3, and explanation)
13. practicalAssessment (mini coding/design task prompt + evaluationCriteria)
14. recommendedNextTopic`;

  const userPrompt = `Skill:${skillName}\nTargetRole:${roleTitle}\nDifficulty:${difficulty}\nNeeds:${learningNeeds.slice(0, 600)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      introduction: { type: Type.STRING },
      whyItMatters: { type: Type.STRING },
      prerequisites: { type: Type.ARRAY, items: { type: Type.STRING } },
      learningObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
      conceptExplanation: { type: Type.STRING },
      practicalExamples: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: { title: { type: Type.STRING }, description: { type: Type.STRING } },
          required: ['title', 'description'],
        },
      },
      codeExamples: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            language: { type: Type.STRING },
            title: { type: Type.STRING },
            code: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ['language', 'title', 'code', 'explanation'],
        },
      },
      stepByStepImplementation: { type: Type.ARRAY, items: { type: Type.STRING } },
      commonMistakes: { type: Type.ARRAY, items: { type: Type.STRING } },
      practicalExercises: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            hint: { type: Type.STRING },
          },
          required: ['id', 'title', 'instructions', 'hint'],
        },
      },
      miniChallenges: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            title: { type: Type.STRING },
            prompt: { type: Type.STRING },
            acceptanceCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['id', 'title', 'prompt', 'acceptanceCriteria'],
        },
      },
      knowledgeAssessment: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['id', 'question', 'options', 'correctIndex', 'explanation'],
        },
      },
      practicalAssessment: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING },
          evaluationCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['prompt', 'evaluationCriteria'],
      },
      recommendedNextTopic: { type: Type.STRING },
    },
    required: [
      'introduction',
      'whyItMatters',
      'prerequisites',
      'learningObjectives',
      'conceptExplanation',
      'practicalExamples',
      'codeExamples',
      'stepByStepImplementation',
      'commonMistakes',
      'practicalExercises',
      'miniChallenges',
      'knowledgeAssessment',
      'practicalAssessment',
      'recommendedNextTopic',
    ],
  };

  return generateStructuredJson({
    operationName: 'generate-training',
    cacheKeyInput: { skillName, roleTitle, difficulty, learningNeeds },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
    ttlMs: 60 * 60 * 1000,
  });
}

export async function evaluateTrainingSubmissionWithGemini(
  skillName: string,
  practicalPrompt: string,
  evaluationCriteria: string[],
  studentSubmission: string,
  quizScorePercent: number
) {
  const systemInstruction = `You are a fair, constructive AI coding & career tutor evaluating a student's practical skill assessment submission.
Rules:
1. Evaluate honestly against evaluationCriteria.
2. If empty, superficial, or misses core criteria, set passed=false and provide clear revision guidance.
3. Combine practical mastery with quizScorePercent (require quiz >= 75% AND practical coverage of key criteria for passed=true).
4. Set recommendedStatus to "practically_assessed" if passed=true, otherwise "needs_improvement".
5. Set assessedLevel based on practical mastery:
   - "Proficient": passed=true and overallScore >= 85
   - "Intermediate": passed=true and overallScore >= 75 and < 85
   - "Foundational": passed=true and overallScore < 75
   - "Needs Improvement": passed=false`;

  const userPrompt = `Skill:${skillName}\nQuiz:${quizScorePercent}%\nPrompt:${practicalPrompt}\nCriteria:${JSON.stringify(evaluationCriteria)}\nSubmission:\n"""\n${studentSubmission.slice(0, 7000)}\n"""`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      passed: { type: Type.BOOLEAN },
      overallScore: { type: Type.INTEGER },
      feedbackSummary: { type: Type.STRING },
      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      mistakesOrGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
      revisionGuidance: { type: Type.STRING },
      recommendedStatus: {
        type: Type.STRING,
        enum: ['practically_assessed', 'needs_improvement'],
      },
      assessedLevel: {
        type: Type.STRING,
        enum: ['Foundational', 'Intermediate', 'Proficient', 'Needs Improvement'],
      },
    },
    required: [
      'passed',
      'overallScore',
      'feedbackSummary',
      'strengths',
      'mistakesOrGaps',
      'revisionGuidance',
      'recommendedStatus',
      'assessedLevel',
    ],
  };

  const result = await generateStructuredJson<{
    passed: boolean;
    overallScore: number;
    feedbackSummary: string;
    strengths: string[];
    mistakesOrGaps: string[];
    revisionGuidance: string;
    recommendedStatus: 'practically_assessed' | 'needs_improvement';
    assessedLevel: 'Foundational' | 'Intermediate' | 'Proficient' | 'Needs Improvement';
  }>({
    operationName: 'evaluate-training',
    cacheKeyInput: {
      skillName,
      practicalPrompt,
      evaluationCriteria,
      studentSubmission,
      quizScorePercent,
      v: 2,
    },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });

  const score = Math.max(0, Math.min(100, Math.round(Number(result.data.overallScore) || 0)));
  const passed = Boolean(result.data.passed) && quizScorePercent >= 75;
  result.data.overallScore = score;
  result.data.passed = passed;
  result.data.recommendedStatus = passed ? 'practically_assessed' : 'needs_improvement';
  result.data.assessedLevel = !passed
    ? 'Needs Improvement'
    : score >= 85
    ? 'Proficient'
    : score >= 75
    ? 'Intermediate'
    : 'Foundational';

  return result;
}

export async function recommendProjectsWithGemini(
  roleTitle: string,
  studentProfile: Record<string, unknown>,
  skillGaps: unknown[],
  excludeTitles: string[]
) {
  const compactProfile = compactProfileForAi(studentProfile);
  const compactGaps = (skillGaps as Record<string, unknown>[])
    .slice(0, 10)
    .map((g) => ({ name: g.name, status: g.status, category: g.category }));

  const systemInstruction = `You are a software engineering project mentor designing realistic, domain-authentic portfolio projects.
Rules:
1. Recommend EXACTLY 3 projects: one "Beginner", one "Intermediate", and one "Advanced".
2. Ground every project in real operational problems (Education, Healthcare, Agriculture, Finance, Retail, Small Business, Logistics, Community Services).
3. STRICTLY FORBIDDEN: calculators, basic to-do lists, simple weather apps, or generic CRUD clones.
4. Do NOT claim global uniqueness without evidence. Do NOT repeat titles in excludeTitles. Keep fields crisp and practical.`;

  const userPrompt = `TargetRole:${roleTitle}\nProfile:${JSON.stringify(compactProfile)}\nGaps:${JSON.stringify(compactGaps)}\nExclude:${JSON.stringify(excludeTitles)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      projects: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            projectId: { type: Type.STRING },
            title: { type: Type.STRING },
            domain: { type: Type.STRING },
            difficultyLevel: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
            realWorldProblemStatement: { type: Type.STRING },
            problemBackground: { type: Type.STRING },
            targetUsers: { type: Type.STRING },
            proposedSolution: { type: Type.STRING },
            whyItMatchesStudent: { type: Type.STRING },
            relevantJobRole: { type: Type.STRING },
            skillsAlreadyPossessed: { type: Type.ARRAY, items: { type: Type.STRING } },
            skillsToDevelop: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedTechStack: { type: Type.ARRAY, items: { type: Type.STRING } },
            coreFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
            advancedFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
            expectedDeliverables: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedMilestones: { type: Type.ARRAY, items: { type: Type.STRING } },
            testingRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
            portfolioRelevance: { type: Type.STRING },
            resumeRelevance: { type: Type.STRING },
          },
          required: [
            'projectId',
            'title',
            'domain',
            'difficultyLevel',
            'realWorldProblemStatement',
            'problemBackground',
            'targetUsers',
            'proposedSolution',
            'whyItMatchesStudent',
            'relevantJobRole',
            'skillsAlreadyPossessed',
            'skillsToDevelop',
            'recommendedTechStack',
            'coreFeatures',
            'advancedFeatures',
            'expectedDeliverables',
            'suggestedMilestones',
            'testingRequirements',
            'portfolioRelevance',
            'resumeRelevance',
          ],
        },
      },
    },
    required: ['projects'],
  };

  return generateStructuredJson<{ projects: unknown[] }>({
    operationName: 'recommend-projects',
    cacheKeyInput: { roleTitle, compactProfile, compactGaps, excludeTitles },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });
}

export async function generateProjectWorkspaceWithGemini(
  projectSpec: Record<string, unknown>,
  roleTitle: string
) {
  const systemInstruction = `You are a senior staff engineer building a structured development workspace and milestone roadmap for a student project.
Rules:
1. Tailor architecture, tech plan, and 5-8 milestones to the project's complexity.
2. Each milestone has 2 to 3 concrete, actionable tasks with prerequisites, expectedOutput, implementationGuidance, and testingSteps.`;

  const userPrompt = `TargetRole:${roleTitle}\nProjectSpec:${JSON.stringify(projectSpec)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      overview: {
        type: Type.OBJECT,
        properties: {
          problemStatement: { type: Type.STRING },
          objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
          targetUsers: { type: Type.STRING },
          features: { type: Type.ARRAY, items: { type: Type.STRING } },
          scope: { type: Type.STRING },
        },
        required: ['problemStatement', 'objectives', 'targetUsers', 'features', 'scope'],
      },
      technologyPlanning: {
        type: Type.OBJECT,
        properties: {
          frontend: { type: Type.ARRAY, items: { type: Type.STRING } },
          backend: { type: Type.ARRAY, items: { type: Type.STRING } },
          database: { type: Type.ARRAY, items: { type: Type.STRING } },
          apis: { type: Type.ARRAY, items: { type: Type.STRING } },
          externalIntegrations: { type: Type.ARRAY, items: { type: Type.STRING } },
          devTools: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['frontend', 'backend', 'database', 'apis', 'externalIntegrations', 'devTools'],
      },
      architecture: {
        type: Type.OBJECT,
        properties: {
          systemArchitecture: { type: Type.STRING },
          componentStructure: { type: Type.ARRAY, items: { type: Type.STRING } },
          dataFlow: { type: Type.ARRAY, items: { type: Type.STRING } },
          databaseSchema: { type: Type.STRING },
          apiStructure: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'systemArchitecture',
          'componentStructure',
          'dataFlow',
          'databaseSchema',
          'apiStructure',
        ],
      },
      milestones: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            number: { type: Type.INTEGER },
            title: { type: Type.STRING },
            objective: { type: Type.STRING },
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  prerequisites: { type: Type.ARRAY, items: { type: Type.STRING } },
                  expectedOutput: { type: Type.STRING },
                  implementationGuidance: { type: Type.STRING },
                  testingSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'id',
                  'title',
                  'description',
                  'prerequisites',
                  'expectedOutput',
                  'implementationGuidance',
                  'testingSteps',
                ],
              },
            },
          },
          required: ['id', 'number', 'title', 'objective', 'tasks'],
        },
      },
    },
    required: ['overview', 'technologyPlanning', 'architecture', 'milestones'],
  };

  return generateStructuredJson({
    operationName: 'project-workspace',
    cacheKeyInput: { projectSpec, roleTitle },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
    ttlMs: 60 * 60 * 1000,
  });
}

export async function askProjectMentorWithGemini(
  projectSpec: Record<string, unknown>,
  workspaceSummary: Record<string, unknown>,
  history: { role: string; content: string }[],
  studentQuestion: string
): Promise<AiExecutionResult<{ reply: string }>> {
  const ai = getAiClient();
  const compactSpec = compactObject({
    title: projectSpec.title,
    domain: projectSpec.domain,
    difficultyLevel: projectSpec.difficultyLevel,
    recommendedTechStack: projectSpec.recommendedTechStack,
    coreFeatures: projectSpec.coreFeatures,
  });

  const systemInstruction = `You are a patient, practical AI Engineering Mentor guiding a student on their real-world project.
Rules:
1. Give structured hints and reasoning before full solutions where appropriate.
2. Explain architecture, debugging, edge cases, database decisions, GitHub workflows, or deployment clearly.
3. NEVER claim code was executed or verified fixed without student evidence.
4. Stay concise and grounded in the student's project.`;

  const conversationText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Mentor'}: ${m.content.slice(0, 1200)}`)
    .join('\n\n');

  const prompt = `Project:${JSON.stringify(compactSpec)}\nProgress:${JSON.stringify(workspaceSummary)}\nHistory:\n${conversationText}\nQuestion:${studentQuestion}`;

  return executeManagedAiRequest<{ reply: string }>({
    operationName: 'project-mentor',
    cacheKeyInput: { compactSpec, workspaceSummary, conversationText, studentQuestion },
    ttlMs: 10 * 60 * 1000,
    executeWithModel: async (modelName) => {
      const config: Record<string, unknown> = { systemInstruction };
      if (modelName === FALLBACK_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config,
      });
      const text = (response.text ?? '').trim();
      if (!text) {
        throw new GeminiApiError('Mentor returned an empty response.', 502, true, 'SERVICE_UNAVAILABLE');
      }
      return { reply: text };
    },
  });
}

export async function evaluateProjectWithGemini(
  projectSpec: Record<string, unknown>,
  submission: Record<string, unknown>
) {
  const systemInstruction = `You are a meticulous engineering project reviewer performing a static, rubric-based review.
Rules:
1. Evaluate all 12 criteria: Requirement completion, Functionality, Code organization, Readability, Architecture, Database design, API design, Error handling, Security practices, Testing evidence, Documentation, Deployment evidence.
2. Be strictly truthful: if GitHub contents, tests, or deployment URL are missing or unverified, rate "Missing Evidence" or "Needs Work".
3. Do NOT claim any code was executed.`;

  const userPrompt = `ProjectSpec:${JSON.stringify(projectSpec)}\nSubmission:${JSON.stringify(submission)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      dimensions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            dimension: { type: Type.STRING },
            rating: {
              type: Type.STRING,
              enum: ['Strong', 'Adequate', 'Needs Work', 'Missing Evidence'],
            },
            notes: { type: Type.STRING },
          },
          required: ['dimension', 'rating', 'notes'],
        },
      },
      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      issues: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
      suggestedImprovements: { type: Type.ARRAY, items: { type: Type.STRING } },
      nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
      humanReviewChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      'dimensions',
      'strengths',
      'issues',
      'missingRequirements',
      'suggestedImprovements',
      'nextSteps',
      'humanReviewChecklist',
    ],
  };

  return generateStructuredJson({
    operationName: 'evaluate-project',
    cacheKeyInput: { projectSpec, submission },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });
}

export async function enhanceResumeWithGemini(
  targetRoleTitle: string,
  studentProfile: Record<string, unknown>,
  resumeAnalysis: Record<string, unknown> | null,
  completedProjects: unknown[],
  practicallyAssessedSkills: string[]
) {
  const compactProfile = compactProfileForAi(studentProfile);
  const compactResume = compactResumeForAi(resumeAnalysis);

  const systemInstruction = `You are a factual technical resume coach.
CRITICAL RULES:
1. NEVER invent project features, technologies, work experience, certifications, numerical metrics, or internships.
2. Only include facts explicitly supported by the student's profile, resume, practically assessed platform skills, or completed project workspace.
3. Format project bullets as: Action + Technical contribution + Implemented feature.`;

  const userPrompt = `TargetRole:${targetRoleTitle}\nProfile:${JSON.stringify(compactProfile)}\nResume:${JSON.stringify(compactResume ?? 'None')}\nProjects:${JSON.stringify(completedProjects)}\nPracticallyAssessedSkills:${JSON.stringify(practicallyAssessedSkills)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      professionalSummary: { type: Type.STRING },
      technicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      projectBullets: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'subtitle', 'bullets'],
        },
      },
      internshipBullets: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'subtitle', 'bullets'],
        },
      },
      achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
      roleRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
      checklist: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            label: { type: Type.STRING },
            completed: { type: Type.BOOLEAN },
            evidenceNote: { type: Type.STRING },
          },
          required: ['id', 'label', 'completed', 'evidenceNote'],
        },
      },
    },
    required: [
      'professionalSummary',
      'technicalSkills',
      'projectBullets',
      'internshipBullets',
      'achievements',
      'roleRecommendations',
      'checklist',
    ],
  };

  return generateStructuredJson({
    operationName: 'enhance-resume',
    cacheKeyInput: {
      targetRoleTitle,
      compactProfile,
      compactResume,
      completedProjects,
      practicallyAssessedSkills,
      v: 2,
    },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });
}

export async function generateInterviewPrepWithGemini(
  targetRoleTitle: string,
  studentProfile: Record<string, unknown>,
  skills: unknown[],
  projects: unknown[]
) {
  const compactProfile = compactProfileForAi(studentProfile);
  const compactSkills = (skills as Record<string, unknown>[])
    .slice(0, 12)
    .map((s) => ({
      name: s.name,
      status: s.status,
      assessedLevel: s.assessedLevel ?? 'Not Assessed',
    }));

  const systemInstruction = `You are a technical interview coach preparing an entry-level candidate.
Rules:
1. Generate 8 to 10 realistic questions spanning all 4 categories: "Technical", "Project-Based", "Practical Exercise", and "Behavioral".
2. Probe both unassessed resume/project skill claims and practically assessed skills so the candidate can prove real depth.
3. Every question includes difficulty ("Beginner"|"Intermediate"|"Advanced"), topic, suggestedAnswerStructure (array), and evaluationCriteria (array).`;

  const userPrompt = `TargetRole:${targetRoleTitle}\nProfile:${JSON.stringify(compactProfile)}\nSkills:${JSON.stringify(compactSkills)}\nProjects:${JSON.stringify(projects)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: ['Technical', 'Project-Based', 'Practical Exercise', 'Behavioral'],
            },
            question: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
            topic: { type: Type.STRING },
            suggestedAnswerStructure: { type: Type.ARRAY, items: { type: Type.STRING } },
            evaluationCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'id',
            'category',
            'question',
            'difficulty',
            'topic',
            'suggestedAnswerStructure',
            'evaluationCriteria',
          ],
        },
      },
    },
    required: ['questions'],
  };

  return generateStructuredJson<{ questions: unknown[] }>({
    operationName: 'interview-prep',
    cacheKeyInput: { targetRoleTitle, compactProfile, compactSkills, projects },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });
}

export async function evaluateInterviewAnswerWithGemini(
  question: Record<string, unknown>,
  studentAnswer: string
) {
  const systemInstruction = `You are an encouraging yet rigorous technical interviewer evaluating a student's practice response.
Rules:
1. Assess the answer strictly against evaluationCriteria.
2. Provide concise strengths, gaps, improvedAnswerTips, and readinessSignal ("Well Supported" | "Needs Refinement" | "Incomplete").`;

  const userPrompt = `Question:${JSON.stringify(question)}\nAnswer:\n"""\n${studentAnswer.slice(0, 6000)}\n"""`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
      improvedAnswerTips: { type: Type.ARRAY, items: { type: Type.STRING } },
      readinessSignal: {
        type: Type.STRING,
        enum: ['Well Supported', 'Needs Refinement', 'Incomplete'],
      },
    },
    required: ['strengths', 'gaps', 'improvedAnswerTips', 'readinessSignal'],
  };

  return generateStructuredJson({
    operationName: 'evaluate-interview-answer',
    cacheKeyInput: { question, studentAnswer },
    systemInstruction,
    userPrompt,
    responseSchema: schema,
  });
}

// ============================================================================
// Practical Skill Assessment Engine (20 Questions: 10 MCQ + 5 Logic + 3 Debug + 2 Coding)
// ============================================================================

export interface GeneratedAssessmentClientQuestion {
  id: string;
  index: number;
  section: 'mcq' | 'logical_thinking' | 'debugging' | 'coding';
  sectionLabel: string;
  difficulty: 'Basic' | 'Intermediate';
  prompt: string;
  options?: string[];
  codeSnippet?: string;
  language?: string;
  inputOutputSpec?: string;
  constraints?: string;
  sampleTestCases?: { input: string; expectedOutput: string; isEdgeCase: boolean }[];
}

interface RawGeneratedAssessmentPayload {
  mcq?: {
    prompt: string;
    difficulty?: string;
    conceptFocus?: string;
    options: string[];
    correctIndex: number;
  }[];
  logicalThinking?: {
    prompt: string;
    difficulty?: string;
    codeSnippet?: string;
    language?: string;
    expectedAnswerOrLogic: string;
    evaluationRubric: string[];
  }[];
  debugging?: {
    prompt: string;
    difficulty?: string;
    language?: string;
    codeSnippet: string;
    expectedBugAndFix: string;
    referenceFix: string;
    evaluationRubric: string[];
  }[];
  coding?: {
    prompt: string;
    difficulty?: string;
    language?: string;
    inputOutputSpec: string;
    constraints: string;
    sampleTestCases: { input: string; expectedOutput: string; isEdgeCase: boolean }[];
    hiddenEdgeCases: string[];
    referenceSolution: string;
    evaluationRubric: string[];
  }[];
}

function normalizePromptKey(prompt: string): string {
  return String(prompt || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 140);
}

function shuffleArrayCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function shuffleMcqOptions(options: string[], correctIndex: number): {
  options: string[];
  correctIndex: number;
} {
  const indexed = options.map((text, idx) => ({ text, isCorrect: idx === correctIndex }));
  const shuffled = shuffleArrayCrypto(indexed);
  const nextCorrect = shuffled.findIndex((item) => item.isCorrect);
  return {
    options: shuffled.map((item) => item.text),
    correctIndex: nextCorrect >= 0 ? nextCorrect : 0,
  };
}

function deriveAssessmentBandServer(finalScore: number): {
  level:
    | 'Beginner — Needs Foundation'
    | 'Developing — Basic Understanding'
    | 'Intermediate — Practical Understanding'
    | 'Strong — Good Practical Understanding'
    | 'Strong — High Assessment Performance';
  recommendedStatus: 'practically_assessed' | 'needs_improvement';
  passed: boolean;
} {
  const score = Math.max(0, Math.min(100, Math.round(finalScore)));
  if (score <= 39) {
    return {
      level: 'Beginner — Needs Foundation',
      recommendedStatus: 'needs_improvement',
      passed: false,
    };
  }
  if (score <= 59) {
    return {
      level: 'Developing — Basic Understanding',
      recommendedStatus: 'needs_improvement',
      passed: false,
    };
  }
  if (score <= 74) {
    return {
      level: 'Intermediate — Practical Understanding',
      recommendedStatus: 'practically_assessed',
      passed: true,
    };
  }
  if (score <= 89) {
    return {
      level: 'Strong — Good Practical Understanding',
      recommendedStatus: 'practically_assessed',
      passed: true,
    };
  }
  return {
    level: 'Strong — High Assessment Performance',
    recommendedStatus: 'practically_assessed',
    passed: true,
  };
}

const ASSESSMENT_GENERATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    mcq: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['Basic', 'Intermediate'] },
          conceptFocus: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER },
        },
        required: ['prompt', 'difficulty', 'conceptFocus', 'options', 'correctIndex'],
      },
    },
    logicalThinking: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['Basic', 'Intermediate'] },
          codeSnippet: { type: Type.STRING },
          language: { type: Type.STRING },
          expectedAnswerOrLogic: { type: Type.STRING },
          evaluationRubric: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['prompt', 'difficulty', 'expectedAnswerOrLogic', 'evaluationRubric'],
      },
    },
    debugging: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['Basic', 'Intermediate'] },
          language: { type: Type.STRING },
          codeSnippet: { type: Type.STRING },
          expectedBugAndFix: { type: Type.STRING },
          referenceFix: { type: Type.STRING },
          evaluationRubric: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'prompt',
          'difficulty',
          'language',
          'codeSnippet',
          'expectedBugAndFix',
          'referenceFix',
          'evaluationRubric',
        ],
      },
    },
    coding: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['Basic', 'Intermediate'] },
          language: { type: Type.STRING },
          inputOutputSpec: { type: Type.STRING },
          constraints: { type: Type.STRING },
          sampleTestCases: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                input: { type: Type.STRING },
                expectedOutput: { type: Type.STRING },
                isEdgeCase: { type: Type.BOOLEAN },
              },
              required: ['input', 'expectedOutput', 'isEdgeCase'],
            },
          },
          hiddenEdgeCases: { type: Type.ARRAY, items: { type: Type.STRING } },
          referenceSolution: { type: Type.STRING },
          evaluationRubric: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'prompt',
          'difficulty',
          'language',
          'inputOutputSpec',
          'constraints',
          'sampleTestCases',
          'hiddenEdgeCases',
          'referenceSolution',
          'evaluationRubric',
        ],
      },
    },
  },
  required: ['mcq', 'logicalThinking', 'debugging', 'coding'],
};

export async function generateSkillAssessmentWithGemini(
  skillName: string,
  roleTitle: string,
  experienceLevel: string,
  excludeQuestions: string[] = []
): Promise<
  AiExecutionResult<{
    attemptId: string;
    assessmentVersion: string;
    skillName: string;
    questions: GeneratedAssessmentClientQuestion[];
  }>
> {
  const cleanSkill = canonicalizeSkillName(skillName) || skillName.trim();
  const excludedSet = new Set(excludeQuestions.map((p) => normalizePromptKey(p)).filter(Boolean));
  const excludePreview = excludeQuestions
    .slice(-25)
    .map((q) => q.slice(0, 110))
    .filter(Boolean);

  const systemInstruction = `You are a senior technical assessment architect designing a rigorous, practical 20-question skill verification exam for "${cleanSkill}".
STRICT REQUIREMENTS:
1. Generate EXACT counts across 4 sections:
   - mcq: EXACTLY 10 conceptual & scenario-based questions (Basic to Intermediate). Each MUST have 4 distinct, plausible options and correctIndex (0..3). Never include hints or explanations in the prompt/options.
   - logicalThinking: EXACTLY 5 programming logic, output prediction, trace, or algorithmic reasoning scenarios directly in ${cleanSkill} (Basic to Intermediate). Include a concise codeSnippet when tracing code.
   - debugging: EXACTLY 3 realistic buggy code snippets in ${cleanSkill} (Intermediate) containing logical, edge-case, off-by-one, null/boundary, or runtime bugs. Prompt asks the candidate to identify the bug and provide the corrected code/fix.
   - coding: EXACTLY 2 practical coding/implementation tasks in ${cleanSkill} (Basic to Intermediate) with clear problem statement, inputOutputSpec, constraints, and at least 2 sampleTestCases (including at least 1 normal case and 1 edge case).
2. All 20 questions MUST be directly about "${cleanSkill}", unique, non-trivial, and solvable without external libraries unless standard to ${cleanSkill}.
3. NEVER repeat or closely paraphrase any prompt listed in ExcludePreviousPrompts.
4. Keep prompts and code snippets crisp, self-contained, and completely free of hints, sample answers, or spoilers inside student-facing fields.`;

  const userPrompt = `Skill:${cleanSkill}\nTargetRole:${roleTitle}\nCandidateLevel:${experienceLevel}\nExcludePreviousPrompts:${JSON.stringify(excludePreview)}\nRequiredCounts:{"mcq":10,"logicalThinking":5,"debugging":3,"coding":2}`;

  const firstCall = await generateStructuredJson<RawGeneratedAssessmentPayload>({
    operationName: 'generate-skill-assessment',
    cacheKeyInput: {
      cleanSkill,
      roleTitle,
      experienceLevel,
      excludePreview,
      nonce: crypto.randomBytes(6).toString('hex'),
    },
    systemInstruction,
    userPrompt,
    responseSchema: ASSESSMENT_GENERATION_SCHEMA,
    bypassCache: true,
    maxOutputTokens: 12000,
  });

  const seenPrompts = new Set<string>(excludedSet);

  const validMcqs: NonNullable<RawGeneratedAssessmentPayload['mcq']> = [];
  const validLogical: NonNullable<RawGeneratedAssessmentPayload['logicalThinking']> = [];
  const validDebugging: NonNullable<RawGeneratedAssessmentPayload['debugging']> = [];
  const validCoding: NonNullable<RawGeneratedAssessmentPayload['coding']> = [];

  const absorbPayload = (payload: RawGeneratedAssessmentPayload) => {
    for (const item of payload.mcq ?? []) {
      if (validMcqs.length >= 10) break;
      const prompt = String(item?.prompt || '').trim();
      const key = normalizePromptKey(prompt);
      const opts = Array.isArray(item?.options)
        ? item.options.map((o) => String(o || '').trim()).filter(Boolean)
        : [];
      const uniqueOpts = Array.from(new Set(opts));
      const idx = Number(item?.correctIndex);
      if (
        !prompt ||
        !key ||
        seenPrompts.has(key) ||
        opts.length !== 4 ||
        uniqueOpts.length !== 4 ||
        !Number.isInteger(idx) ||
        idx < 0 ||
        idx > 3
      ) {
        continue;
      }
      seenPrompts.add(key);
      validMcqs.push({ ...item, prompt, options: opts, correctIndex: idx });
    }

    for (const item of payload.logicalThinking ?? []) {
      if (validLogical.length >= 5) break;
      const prompt = String(item?.prompt || '').trim();
      const key = normalizePromptKey(prompt);
      if (!prompt || !key || seenPrompts.has(key)) continue;
      seenPrompts.add(key);
      validLogical.push({ ...item, prompt });
    }

    for (const item of payload.debugging ?? []) {
      if (validDebugging.length >= 3) break;
      const prompt = String(item?.prompt || '').trim();
      const code = String(item?.codeSnippet || '').trim();
      const key = normalizePromptKey(`${prompt} ${code.slice(0, 60)}`);
      if (!prompt || !code || !key || seenPrompts.has(key)) continue;
      seenPrompts.add(key);
      validDebugging.push({ ...item, prompt, codeSnippet: code });
    }

    for (const item of payload.coding ?? []) {
      if (validCoding.length >= 2) break;
      const prompt = String(item?.prompt || '').trim();
      const key = normalizePromptKey(prompt);
      const testCases = Array.isArray(item?.sampleTestCases) ? item.sampleTestCases : [];
      if (!prompt || !key || seenPrompts.has(key) || testCases.length === 0) continue;
      seenPrompts.add(key);
      validCoding.push({ ...item, prompt, sampleTestCases: testCases });
    }
  };

  absorbPayload(firstCall.data);

  const missingCounts = {
    mcq: Math.max(0, 10 - validMcqs.length),
    logicalThinking: Math.max(0, 5 - validLogical.length),
    debugging: Math.max(0, 3 - validDebugging.length),
    coding: Math.max(0, 2 - validCoding.length),
  };

  let lastModelUsed = firstCall.modelUsed;
  if (
    missingCounts.mcq > 0 ||
    missingCounts.logicalThinking > 0 ||
    missingCounts.debugging > 0 ||
    missingCounts.coding > 0
  ) {
    const refillPrompt = `Skill:${cleanSkill}\nTargetRole:${roleTitle}\nGenerate ONLY the exact missing items needed to finish the exam:\n${JSON.stringify(missingCounts)}\nDo NOT duplicate any of these existing prompts:\n${JSON.stringify([
      ...validMcqs.map((q) => q.prompt.slice(0, 90)),
      ...validLogical.map((q) => q.prompt.slice(0, 90)),
      ...validDebugging.map((q) => q.prompt.slice(0, 90)),
      ...validCoding.map((q) => q.prompt.slice(0, 90)),
      ...excludePreview,
    ])}`;

    const refillCall = await generateStructuredJson<RawGeneratedAssessmentPayload>({
      operationName: 'generate-skill-assessment-refill',
      cacheKeyInput: { cleanSkill, missingCounts, nonce: crypto.randomBytes(6).toString('hex') },
      systemInstruction,
      userPrompt: refillPrompt,
      responseSchema: ASSESSMENT_GENERATION_SCHEMA,
      bypassCache: true,
      maxOutputTokens: 10000,
    });
    lastModelUsed = refillCall.modelUsed;
    absorbPayload(refillCall.data);
  }

  if (
    validMcqs.length !== 10 ||
    validLogical.length !== 5 ||
    validDebugging.length !== 3 ||
    validCoding.length !== 2
  ) {
    throw new GeminiApiError(
      `Generated assessment was incomplete (${validMcqs.length}/10 MCQ, ${validLogical.length}/5 Logical, ${validDebugging.length}/3 Debugging, ${validCoding.length}/2 Coding). Please try generating the assessment again.`,
      502,
      true,
      'UPSTREAM_ERROR'
    );
  }

  const attemptId = `assess_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
  const assessmentVersion = 'v2_20q_weighted';

  const mcqKeys: Record<string, McqPrivateKey> = {};
  const openEndedKeys: Record<string, OpenEndedPrivateKey> = {};
  const clientQuestions: GeneratedAssessmentClientQuestion[] = [];

  const shuffledMcqs = shuffleArrayCrypto(validMcqs);
  shuffledMcqs.forEach((m, idx) => {
    const qId = `q_mcq_${idx + 1}`;
    const shuffledOpts = shuffleMcqOptions(m.options, m.correctIndex);
    mcqKeys[qId] = {
      questionId: qId,
      correctIndex: shuffledOpts.correctIndex,
      conceptFocus: String(m.conceptFocus || cleanSkill).trim(),
    };
    clientQuestions.push({
      id: qId,
      index: clientQuestions.length + 1,
      section: 'mcq',
      sectionLabel: 'Section A — MCQ',
      difficulty: m.difficulty === 'Intermediate' ? 'Intermediate' : 'Basic',
      prompt: m.prompt,
      options: shuffledOpts.options,
    });
  });

  validLogical.forEach((l, idx) => {
    const qId = `q_logic_${idx + 1}`;
    openEndedKeys[qId] = {
      questionId: qId,
      section: 'logical_thinking',
      prompt: l.prompt,
      expectedAnswerOrLogic: String(l.expectedAnswerOrLogic || '').trim(),
      referenceFixOrSolution: String(l.expectedAnswerOrLogic || '').trim(),
      hiddenEdgeCases: [],
      evaluationRubric: Array.isArray(l.evaluationRubric) ? l.evaluationRubric : [],
    };
    clientQuestions.push({
      id: qId,
      index: clientQuestions.length + 1,
      section: 'logical_thinking',
      sectionLabel: 'Section B — Logical Thinking',
      difficulty: l.difficulty === 'Intermediate' ? 'Intermediate' : 'Basic',
      prompt: l.prompt,
      codeSnippet: l.codeSnippet ? String(l.codeSnippet).trim() : undefined,
      language: l.language ? String(l.language).trim() : cleanSkill,
    });
  });

  validDebugging.forEach((d, idx) => {
    const qId = `q_debug_${idx + 1}`;
    openEndedKeys[qId] = {
      questionId: qId,
      section: 'debugging',
      prompt: d.prompt,
      expectedAnswerOrLogic: String(d.expectedBugAndFix || '').trim(),
      referenceFixOrSolution: String(d.referenceFix || '').trim(),
      hiddenEdgeCases: [],
      evaluationRubric: Array.isArray(d.evaluationRubric) ? d.evaluationRubric : [],
    };
    clientQuestions.push({
      id: qId,
      index: clientQuestions.length + 1,
      section: 'debugging',
      sectionLabel: 'Section C — Debugging',
      difficulty: 'Intermediate',
      prompt: d.prompt,
      codeSnippet: d.codeSnippet,
      language: String(d.language || cleanSkill).trim(),
    });
  });

  validCoding.forEach((c, idx) => {
    const qId = `q_code_${idx + 1}`;
    openEndedKeys[qId] = {
      questionId: qId,
      section: 'coding',
      prompt: c.prompt,
      expectedAnswerOrLogic: String(c.inputOutputSpec || '').trim(),
      referenceFixOrSolution: String(c.referenceSolution || '').trim(),
      hiddenEdgeCases: Array.isArray(c.hiddenEdgeCases) ? c.hiddenEdgeCases : [],
      evaluationRubric: Array.isArray(c.evaluationRubric) ? c.evaluationRubric : [],
    };
    clientQuestions.push({
      id: qId,
      index: clientQuestions.length + 1,
      section: 'coding',
      sectionLabel: 'Section D — Coding',
      difficulty: c.difficulty === 'Intermediate' ? 'Intermediate' : 'Basic',
      prompt: c.prompt,
      language: String(c.language || cleanSkill).trim(),
      inputOutputSpec: String(c.inputOutputSpec || '').trim(),
      constraints: String(c.constraints || '').trim(),
      sampleTestCases: c.sampleTestCases.slice(0, 4).map((tc) => ({
        input: String(tc.input ?? ''),
        expectedOutput: String(tc.expectedOutput ?? ''),
        isEdgeCase: Boolean(tc.isEdgeCase),
      })),
    });
  });

  saveAssessmentKeyRecord({
    attemptId,
    skillName: cleanSkill,
    assessmentVersion,
    createdAtIso: new Date().toISOString(),
    mcqKeys,
    openEndedKeys,
  });

  return {
    data: {
      attemptId,
      assessmentVersion,
      skillName: cleanSkill,
      questions: clientQuestions,
    },
    modelUsed: lastModelUsed,
    cacheHit: false,
  };
}

export async function evaluateSkillAssessmentWithGemini(params: {
  attemptId: string;
  skillName: string;
  questions: GeneratedAssessmentClientQuestion[];
  responses: Record<
    string,
    { questionId?: string; selectedOptionIndex?: number; textAnswer?: string }
  >;
}) {
  const { attemptId, skillName, questions, responses } = params;
  const cleanSkill = canonicalizeSkillName(skillName) || skillName.trim();

  if (!Array.isArray(questions) || questions.length !== 20) {
    throw new GeminiApiError(
      'Assessment submission must contain all 20 questions.',
      400,
      false,
      'UPSTREAM_ERROR'
    );
  }

  const keyRecord = getAssessmentKeyRecord(attemptId);
  if (!keyRecord) {
    throw new GeminiApiError(
      'The private answer key for this assessment attempt is unavailable or expired. Please start a fresh assessment attempt.',
      410,
      false,
      'UPSTREAM_ERROR'
    );
  }

  const mcqQuestions = questions.filter((q) => q.section === 'mcq');
  const openQuestions = questions.filter((q) => q.section !== 'mcq');
  if (mcqQuestions.length !== 10 || openQuestions.length !== 10) {
    throw new GeminiApiError(
      'Assessment question distribution is invalid (expected 10 MCQ and 10 open/coding questions).',
      400,
      false,
      'UPSTREAM_ERROR'
    );
  }

  const missingQuestionNumbers: number[] = [];
  for (const q of questions) {
    const resp = responses[q.id];
    if (q.section === 'mcq') {
      const idx = resp?.selectedOptionIndex;
      if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx > 3) {
        missingQuestionNumbers.push(q.index);
      }
    } else {
      const txt = typeof resp?.textAnswer === 'string' ? resp.textAnswer.trim() : '';
      if (!txt) {
        missingQuestionNumbers.push(q.index);
      }
    }
  }

  if (missingQuestionNumbers.length > 0) {
    throw new GeminiApiError(
      `All 20 questions must be answered before final evaluation. Missing question(s): ${missingQuestionNumbers.join(', ')}.`,
      400,
      false,
      'UPSTREAM_ERROR'
    );
  }

  // 1. Deterministic server-side MCQ grading (10 questions -> 20% total weight)
  let mcqCorrectCount = 0;
  const mcqOutcomes: {
    questionId: string;
    section: 'mcq';
    scorePercent: number;
    feedback: string;
  }[] = [];
  const missedMcqConcepts: string[] = [];

  for (const q of mcqQuestions) {
    const privateKey = keyRecord.mcqKeys[q.id];
    const selected = responses[q.id]?.selectedOptionIndex;
    const isCorrect = Boolean(privateKey && selected === privateKey.correctIndex);
    if (isCorrect) {
      mcqCorrectCount++;
    } else if (privateKey?.conceptFocus) {
      missedMcqConcepts.push(privateKey.conceptFocus);
    }
    mcqOutcomes.push({
      questionId: q.id,
      section: 'mcq',
      scorePercent: isCorrect ? 100 : 0,
      feedback: isCorrect
        ? `Correct understanding of ${privateKey?.conceptFocus ?? cleanSkill}.`
        : `Review concept: ${privateKey?.conceptFocus ?? cleanSkill}.`,
    });
  }

  const mcqScore = Math.round((mcqCorrectCount / 10) * 100);

  // 2. AI Functional & Edge-Case Rubric Evaluation for Sections B, C, D (10 questions)
  const gradingBundle = openQuestions.map((q) => {
    const key = keyRecord.openEndedKeys[q.id];
    return {
      questionId: q.id,
      section: q.section,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet ?? '',
      sampleTestCases: q.sampleTestCases ?? [],
      expectedAnswerOrLogic: key?.expectedAnswerOrLogic ?? '',
      referenceFixOrSolution: key?.referenceFixOrSolution ?? '',
      hiddenEdgeCases: key?.hiddenEdgeCases ?? [],
      evaluationRubric: key?.evaluationRubric ?? [],
      studentAnswer: String(responses[q.id]?.textAnswer ?? '').slice(0, 6000),
    };
  });

  const evalSystemInstruction = `You are a strict, fair technical assessor grading a student's practical responses for "${cleanSkill}".
RULES:
1. Evaluate functional correctness, algorithmic reasoning, bug diagnosis & fix accuracy, edge-case handling, and boundary safety against each item's expectedAnswerOrLogic, referenceFixOrSolution, hiddenEdgeCases, and evaluationRubric.
2. NEVER grade purely by keyword matching. If an answer is empty, gibberish, off-topic, or functionally broken, give 0-20.
3. For Debugging: require identifying the root bug AND providing an accurate fix. Partial credit (40-70) if only bug is identified without a clean fix.
4. For Coding: trace the logic statically against normal and hidden edge test cases; deduct for missing edge-case handling, syntax/logic bugs, or wrong I/O behavior.
5. NEVER claim code was compiled or executed in a runtime sandbox; describe static functional and edge-case analysis honestly.
6. Return one entry in questionScores for EVERY questionId provided, with scorePercent (integer 0-100) and crisp 1-sentence feedback.`;

  const evalUserPrompt = `Skill:${cleanSkill}\nMCQScore:${mcqScore}% (${mcqCorrectCount}/10)\nMissedMCQConcepts:${JSON.stringify(missedMcqConcepts)}\nOpenEndedBundle:${JSON.stringify(gradingBundle)}`;

  const evalSchema = {
    type: Type.OBJECT,
    properties: {
      questionScores: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            questionId: { type: Type.STRING },
            scorePercent: { type: Type.INTEGER },
            feedback: { type: Type.STRING },
          },
          required: ['questionId', 'scorePercent', 'feedback'],
        },
      },
      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      areasForImprovement: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommendedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
      sectionLearningFocus: {
        type: Type.OBJECT,
        properties: {
          mcqActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          logicalActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          debuggingActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          codingTasks: { type: Type.ARRAY, items: { type: Type.STRING } },
          suggestedProjectIdea: { type: Type.STRING },
        },
        required: [
          'mcqActions',
          'logicalActions',
          'debuggingActions',
          'codingTasks',
          'suggestedProjectIdea',
        ],
      },
    },
    required: [
      'questionScores',
      'strengths',
      'areasForImprovement',
      'recommendedNextSteps',
      'sectionLearningFocus',
    ],
  };

  const aiEval = await generateStructuredJson<{
    questionScores: { questionId: string; scorePercent: number; feedback: string }[];
    strengths: string[];
    areasForImprovement: string[];
    recommendedNextSteps: string[];
    sectionLearningFocus: {
      mcqActions: string[];
      logicalActions: string[];
      debuggingActions: string[];
      codingTasks: string[];
      suggestedProjectIdea: string;
    };
  }>({
    operationName: 'evaluate-skill-assessment',
    cacheKeyInput: { attemptId, responses, v: 1 },
    systemInstruction: evalSystemInstruction,
    userPrompt: evalUserPrompt,
    responseSchema: evalSchema,
    maxOutputTokens: 8192,
  });

  const aiScoreMap = new Map<string, { scorePercent: number; feedback: string }>();
  for (const qs of aiEval.data.questionScores ?? []) {
    if (qs?.questionId) {
      aiScoreMap.set(qs.questionId, {
        scorePercent: Math.max(0, Math.min(100, Math.round(Number(qs.scorePercent) || 0))),
        feedback: String(qs.feedback || '').trim() || 'Evaluated against rubric.',
      });
    }
  }

  const openOutcomes = openQuestions.map((q) => {
    const scored = aiScoreMap.get(q.id) ?? {
      scorePercent: 0,
      feedback: 'No detailed score returned; evaluated as incomplete.',
    };
    return {
      questionId: q.id,
      section: q.section,
      scorePercent: scored.scorePercent,
      feedback: scored.feedback,
    };
  });

  const avgSection = (section: 'logical_thinking' | 'debugging' | 'coding') => {
    const matching = openOutcomes.filter((o) => o.section === section);
    if (matching.length === 0) return 0;
    const sum = matching.reduce((acc, item) => acc + item.scorePercent, 0);
    return Math.round(sum / matching.length);
  };

  const logicalThinkingScore = avgSection('logical_thinking');
  const debuggingScore = avgSection('debugging');
  const codingScore = avgSection('coding');

  const sectionScores = {
    mcq: mcqScore,
    logicalThinking: logicalThinkingScore,
    debugging: debuggingScore,
    coding: codingScore,
  };

  const finalScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        sectionScores.mcq * 0.2 +
          sectionScores.logicalThinking * 0.3 +
          sectionScores.debugging * 0.3 +
          sectionScores.coding * 0.2
      )
    )
  );

  const band = deriveAssessmentBandServer(finalScore);
  const focus = aiEval.data.sectionLearningFocus ?? {
    mcqActions: [],
    logicalActions: [],
    debuggingActions: [],
    codingTasks: [],
    suggestedProjectIdea: `Build a focused mini-project applying ${cleanSkill}.`,
  };

  const sectionMeta = [
    {
      section: 'mcq' as const,
      sectionLabel: 'Section A — MCQ (20%)',
      scorePercent: sectionScores.mcq,
      focusAreas:
        missedMcqConcepts.length > 0
          ? Array.from(new Set(missedMcqConcepts)).slice(0, 5)
          : [`${cleanSkill} core concepts`],
      recommendedActions:
        focus.mcqActions?.length > 0
          ? focus.mcqActions
          : [`Revise foundational ${cleanSkill} concepts and edge-case semantics.`],
      practiceTasks: [`Complete targeted conceptual review drills for ${cleanSkill}.`],
      suggestedProjectIdea: focus.suggestedProjectIdea,
    },
    {
      section: 'logical_thinking' as const,
      sectionLabel: 'Section B — Logical Thinking (30%)',
      scorePercent: sectionScores.logicalThinking,
      focusAreas: [`Dry-run execution tracing and control-flow logic in ${cleanSkill}`],
      recommendedActions:
        focus.logicalActions?.length > 0
          ? focus.logicalActions
          : [`Practice step-by-step trace exercises on loops, state, and edge inputs.`],
      practiceTasks: [`Solve 3 progressive logical-reasoning traces in ${cleanSkill}.`],
      suggestedProjectIdea: focus.suggestedProjectIdea,
    },
    {
      section: 'debugging' as const,
      sectionLabel: 'Section C — Debugging (30%)',
      scorePercent: sectionScores.debugging,
      focusAreas: [`Identifying off-by-one, boundary, and runtime faults in ${cleanSkill}`],
      recommendedActions:
        focus.debuggingActions?.length > 0
          ? focus.debuggingActions
          : [`Inspect failing snippets methodically for state mutations and boundary bugs.`],
      practiceTasks: [`Complete 3 defect-isolation and regression-fix exercises in ${cleanSkill}.`],
      suggestedProjectIdea: focus.suggestedProjectIdea,
    },
    {
      section: 'coding' as const,
      sectionLabel: 'Section D — Coding (20%)',
      scorePercent: sectionScores.coding,
      focusAreas: [`Structured problem solving and edge-case test coverage in ${cleanSkill}`],
      recommendedActions:
        focus.codingTasks?.length > 0
          ? focus.codingTasks
          : [`Implement clean, well-tested functions handling empty and boundary inputs.`],
      practiceTasks:
        focus.codingTasks?.length > 0
          ? focus.codingTasks
          : [`Build and verify a small ${cleanSkill} module with normal and edge cases.`],
      suggestedProjectIdea: focus.suggestedProjectIdea,
    },
  ];

  // Prioritize weak sections (< 75%), or include lowest section as reinforcement if all >= 75%
  const weakSections = sectionMeta
    .filter((s) => s.scorePercent < 75)
    .sort((a, b) => a.scorePercent - b.scorePercent);
  const selectedLearningSections =
    weakSections.length > 0
      ? weakSections
      : [sectionMeta.slice().sort((a, b) => a.scorePercent - b.scorePercent)[0]];

  const targetedLearningPlan = selectedLearningSections.map((item) => ({
    section: item.section,
    sectionLabel: item.sectionLabel,
    scorePercent: item.scorePercent,
    priority:
      item.scorePercent < 50
        ? ('High' as const)
        : item.scorePercent < 75
        ? ('Medium' as const)
        : ('Reinforcement' as const),
    focusAreas: item.focusAreas,
    recommendedActions: item.recommendedActions,
    practiceTasks: item.practiceTasks,
    suggestedProjectIdea: item.suggestedProjectIdea,
  }));

  return {
    data: {
      attemptId,
      skillName: cleanSkill,
      evaluatedAtIso: new Date().toISOString(),
      evaluationMethodNote:
        'MCQ graded deterministically against server key; Logical Thinking, Debugging & Coding evaluated via AI Functional & Edge-Case Rubric Analysis (static trace & logic verification — no arbitrary code execution sandbox).',
      sectionScores,
      finalScore,
      assessedLevel: band.level,
      recommendedStatus: band.recommendedStatus,
      passed: band.passed,
      strengths: aiEval.data.strengths ?? [],
      areasForImprovement: aiEval.data.areasForImprovement ?? [],
      recommendedNextSteps: aiEval.data.recommendedNextSteps ?? [],
      targetedLearningPlan,
      questionOutcomes: [...mcqOutcomes, ...openOutcomes],
    },
    modelUsed: aiEval.modelUsed,
    cacheHit: aiEval.cacheHit,
  };
}

