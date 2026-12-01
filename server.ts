import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  GeminiApiError,
  analyzeResumeWithGemini,
  analyzeSkillGapsWithGemini,
  askProjectMentorWithGemini,
  enhanceResumeWithGemini,
  evaluateInterviewAnswerWithGemini,
  evaluateProjectWithGemini,
  evaluateSkillAssessmentWithGemini,
  evaluateTrainingSubmissionWithGemini,
  generateInterviewPrepWithGemini,
  generateProjectWorkspaceWithGemini,
  generateRoleRequirementsWithGemini,
  generateSkillAssessmentWithGemini,
  generateTrainingModuleWithGemini,
  getAiManagerDiagnostics,
  probeGeminiModels,
  recommendProjectsWithGemini,
  recommendRolesWithGemini,
  type AiExecutionResult,
} from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      cb(new Error('Only PDF files (.pdf) are supported.'));
      return;
    }
    cb(null, true);
  },
});

async function extractPdfText(buffer: Buffer): Promise<string> {
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new Error('The uploaded file is not a valid PDF document.');
  }

  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageTexts: string[] = [];
  const totalPages = Math.min(pdfDoc.numPages, 15);

  for (let i = 1; i <= totalPages; i++) {
    const page = await pdfDoc.getPage(i);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .filter(Boolean);
    pageTexts.push(strings.join(' '));
  }

  return pageTexts.join('\n\n').replace(/\s+\n/g, '\n').trim();
}

function sendAiSuccess<T>(res: express.Response, result: AiExecutionResult<T>) {
  res.setHeader('X-AI-Model', result.modelUsed);
  res.setHeader('X-AI-Cache', result.cacheHit ? 'HIT' : 'MISS');
  res.json(result.data);
}

function sendError(res: express.Response, error: unknown, fallbackStatus = 500) {
  if (error instanceof GeminiApiError) {
    res.status(error.statusCode).json({
      error: error.message,
      quotaType: error.quotaType,
      retryable: error.retryable,
      retryAfterSeconds: error.retryAfterSeconds,
    });
    return;
  }
  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  let status = fallbackStatus;
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    status = 403;
  } else if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    status = 429;
  } else if (
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    message.includes('high demand') ||
    message.includes('not configured')
  ) {
    status = 503;
  }
  res.status(status).json({ error: message, retryable: status === 503 || status === 429 });
}

app.get('/api/health', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const diagnostics = getAiManagerDiagnostics();
  if (req.query.probe === 'true' && geminiConfigured) {
    try {
      const probe = await probeGeminiModels();
      res.json({ ok: true, geminiConfigured, diagnostics, probe });
      return;
    } catch (error) {
      sendError(res, error);
      return;
    }
  }
  res.json({ ok: true, geminiConfigured, diagnostics });
});

app.get('/api/ai/status', (_req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  res.json({
    ok: true,
    geminiConfigured,
    ...getAiManagerDiagnostics(),
  });
});

app.post('/api/resume/extract-pdf', (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Invalid PDF upload.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select a PDF file to upload.' });
      return;
    }

    try {
      const text = await extractPdfText(req.file.buffer);
      const nonWhitespaceLength = text.replace(/\s+/g, '').length;

      if (nonWhitespaceLength < 60) {
        res.status(422).json({
          error:
            'No readable text could be extracted from this PDF. It appears to be a scanned image or an empty document. Please export a text-selectable PDF resume or paste your resume text directly.',
        });
        return;
      }

      res.json({
        fileName: req.file.originalname,
        extractedText: text.slice(0, 24000),
        characterCount: text.length,
      });
    } catch (error) {
      res.status(422).json({
        error:
          error instanceof Error
            ? `Unable to read PDF: ${error.message}`
            : 'Unable to parse the uploaded PDF file.',
      });
    }
  });
});

app.post('/api/ai/analyze-resume', async (req, res) => {
  try {
    const { resumeText, studentProfile } = req.body ?? {};
    if (typeof resumeText !== 'string' || resumeText.trim().length < 50) {
      res.status(400).json({ error: 'Resume text must be at least 50 characters.' });
      return;
    }
    const result = await analyzeResumeWithGemini(resumeText, studentProfile ?? {});
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/recommend-roles', async (req, res) => {
  try {
    const {
      studentProfile,
      resumeAnalysis,
      practicallyAssessedSkills,
      demonstratedSkills,
    } = req.body ?? {};
    if (!studentProfile || typeof studentProfile !== 'object') {
      res.status(400).json({ error: 'Student profile is required for role recommendations.' });
      return;
    }
    const assessed = Array.isArray(practicallyAssessedSkills)
      ? practicallyAssessedSkills
      : Array.isArray(demonstratedSkills)
      ? demonstratedSkills
      : [];
    const result = await recommendRolesWithGemini(
      studentProfile,
      resumeAnalysis ?? null,
      assessed
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/role-requirements', async (req, res) => {
  try {
    const { roleTitle, customJdText, experienceLevel } = req.body ?? {};
    if (typeof roleTitle !== 'string' || !roleTitle.trim()) {
      res.status(400).json({ error: 'Target role title is required.' });
      return;
    }
    const result = await generateRoleRequirementsWithGemini(
      roleTitle.trim(),
      typeof customJdText === 'string' ? customJdText : '',
      typeof experienceLevel === 'string' ? experienceLevel : 'Beginner'
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/skill-gaps', async (req, res) => {
  try {
    const {
      roleTitle,
      requirements,
      resumeAnalysis,
      studentProfile,
      existingPracticallyAssessedSkills,
      existingDemonstratedSkills,
      existingNeedsImprovementSkills,
      existingAssessmentInProgressSkills,
      existingAssessmentCompletedSkills,
    } = req.body ?? {};
    if (typeof roleTitle !== 'string' || !requirements) {
      res.status(400).json({ error: 'Role title and requirements are required.' });
      return;
    }
    const assessed = Array.isArray(existingPracticallyAssessedSkills)
      ? existingPracticallyAssessedSkills
      : Array.isArray(existingDemonstratedSkills)
      ? existingDemonstratedSkills
      : [];
    const result = await analyzeSkillGapsWithGemini(
      roleTitle,
      requirements,
      resumeAnalysis ?? null,
      studentProfile ?? {},
      assessed,
      Array.isArray(existingNeedsImprovementSkills) ? existingNeedsImprovementSkills : [],
      Array.isArray(existingAssessmentInProgressSkills) ? existingAssessmentInProgressSkills : [],
      Array.isArray(existingAssessmentCompletedSkills) ? existingAssessmentCompletedSkills : []
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/generate-training', async (req, res) => {
  try {
    const { skillName, roleTitle, difficulty, learningNeeds } = req.body ?? {};
    if (typeof skillName !== 'string' || !skillName.trim()) {
      res.status(400).json({ error: 'Skill name is required.' });
      return;
    }
    const result = await generateTrainingModuleWithGemini(
      skillName.trim(),
      typeof roleTitle === 'string' ? roleTitle : 'Software Engineer',
      typeof difficulty === 'string' ? difficulty : 'Beginner',
      typeof learningNeeds === 'string' ? learningNeeds : ''
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/evaluate-training', async (req, res) => {
  try {
    const {
      skillName,
      practicalPrompt,
      evaluationCriteria,
      studentSubmission,
      quizScorePercent,
    } = req.body ?? {};
    if (typeof skillName !== 'string' || typeof studentSubmission !== 'string') {
      res.status(400).json({ error: 'Skill name and submission text are required.' });
      return;
    }
    const result = await evaluateTrainingSubmissionWithGemini(
      skillName,
      typeof practicalPrompt === 'string' ? practicalPrompt : '',
      Array.isArray(evaluationCriteria) ? evaluationCriteria : [],
      studentSubmission,
      typeof quizScorePercent === 'number' ? quizScorePercent : 0
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/assessment/generate', async (req, res) => {
  try {
    const { skillName, roleTitle, experienceLevel, excludeQuestions } = req.body ?? {};
    if (typeof skillName !== 'string' || !skillName.trim()) {
      res.status(400).json({ error: 'Skill name is required to generate an assessment.' });
      return;
    }
    const result = await generateSkillAssessmentWithGemini(
      skillName.trim(),
      typeof roleTitle === 'string' && roleTitle.trim() ? roleTitle.trim() : 'Software Engineer',
      typeof experienceLevel === 'string' && experienceLevel.trim()
        ? experienceLevel.trim()
        : 'Beginner',
      Array.isArray(excludeQuestions)
        ? excludeQuestions.filter((q): q is string => typeof q === 'string')
        : []
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/assessment/evaluate', async (req, res) => {
  try {
    const { attemptId, skillName, questions, responses } = req.body ?? {};
    if (
      typeof attemptId !== 'string' ||
      !attemptId.trim() ||
      typeof skillName !== 'string' ||
      !skillName.trim() ||
      !Array.isArray(questions) ||
      !responses ||
      typeof responses !== 'object'
    ) {
      res.status(400).json({
        error: 'attemptId, skillName, 20 questions, and responses are required for evaluation.',
      });
      return;
    }
    const result = await evaluateSkillAssessmentWithGemini({
      attemptId: attemptId.trim(),
      skillName: skillName.trim(),
      questions,
      responses,
    });
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/recommend-projects', async (req, res) => {
  try {
    const { roleTitle, studentProfile, skillGaps, excludeTitles } = req.body ?? {};
    if (typeof roleTitle !== 'string' || !roleTitle.trim()) {
      res.status(400).json({ error: 'Target role title is required.' });
      return;
    }
    const result = await recommendProjectsWithGemini(
      roleTitle,
      studentProfile ?? {},
      Array.isArray(skillGaps) ? skillGaps : [],
      Array.isArray(excludeTitles) ? excludeTitles : []
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/project-workspace', async (req, res) => {
  try {
    const { projectSpec, roleTitle } = req.body ?? {};
    if (!projectSpec || typeof projectSpec !== 'object') {
      res.status(400).json({ error: 'Project specification is required.' });
      return;
    }
    const result = await generateProjectWorkspaceWithGemini(
      projectSpec,
      typeof roleTitle === 'string' ? roleTitle : 'Software Engineer'
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/project-mentor', async (req, res) => {
  try {
    const { projectSpec, workspaceSummary, history, studentQuestion } = req.body ?? {};
    if (typeof studentQuestion !== 'string' || !studentQuestion.trim()) {
      res.status(400).json({ error: 'Please enter a question for the project mentor.' });
      return;
    }
    const result = await askProjectMentorWithGemini(
      projectSpec ?? {},
      workspaceSummary ?? {},
      Array.isArray(history) ? history : [],
      studentQuestion.trim()
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/evaluate-project', async (req, res) => {
  try {
    const { projectSpec, submission } = req.body ?? {};
    if (!projectSpec || !submission) {
      res.status(400).json({ error: 'Project specification and submission details are required.' });
      return;
    }
    const aiReview = await evaluateProjectWithGemini(projectSpec, submission);
    res.setHeader('X-AI-Model', aiReview.modelUsed);
    res.setHeader('X-AI-Cache', aiReview.cacheHit ? 'HIT' : 'MISS');
    res.json({
      executionStatusLabel:
        'Unverified Execution (Static & Rubric-Based AI Review Only — No Isolated Sandbox Configured)',
      aiAssistedReview: aiReview.data,
      automatedTestsSummary: {
        status: submission.testResultsText?.trim()
          ? 'Student-Reported Test Notes (Unverified by Server Execution)'
          : 'No Automated Test Results Provided',
        reportedResults: submission.testResultsText?.trim() || 'None submitted.',
      },
      humanReviewChecklist:
        (aiReview.data as { humanReviewChecklist?: string[] }).humanReviewChecklist ?? [],
      evaluatedAtIso: new Date().toISOString(),
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/enhance-resume', async (req, res) => {
  try {
    const {
      targetRoleTitle,
      studentProfile,
      resumeAnalysis,
      completedProjects,
      practicallyAssessedSkills,
      demonstratedSkills,
    } = req.body ?? {};
    const assessed = Array.isArray(practicallyAssessedSkills)
      ? practicallyAssessedSkills
      : Array.isArray(demonstratedSkills)
      ? demonstratedSkills
      : [];
    const result = await enhanceResumeWithGemini(
      typeof targetRoleTitle === 'string' ? targetRoleTitle : 'Software Engineer',
      studentProfile ?? {},
      resumeAnalysis ?? null,
      Array.isArray(completedProjects) ? completedProjects : [],
      assessed
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/interview-prep', async (req, res) => {
  try {
    const { targetRoleTitle, studentProfile, skills, projects } = req.body ?? {};
    const result = await generateInterviewPrepWithGemini(
      typeof targetRoleTitle === 'string' ? targetRoleTitle : 'Software Engineer',
      studentProfile ?? {},
      Array.isArray(skills) ? skills : [],
      Array.isArray(projects) ? projects : []
    );
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post('/api/ai/evaluate-interview-answer', async (req, res) => {
  try {
    const { question, studentAnswer } = req.body ?? {};
    if (!question || typeof studentAnswer !== 'string' || !studentAnswer.trim()) {
      res.status(400).json({ error: 'Question and student answer are required.' });
      return;
    }
    const result = await evaluateInterviewAnswerWithGemini(question, studentAnswer.trim());
    sendAiSuccess(res, result);
  } catch (error) {
    sendError(res, error);
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillSpark AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
