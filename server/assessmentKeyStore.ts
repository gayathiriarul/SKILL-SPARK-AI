import fs from 'fs';
import path from 'path';

export interface McqPrivateKey {
  questionId: string;
  correctIndex: number;
  conceptFocus: string;
}

export interface OpenEndedPrivateKey {
  questionId: string;
  section: 'logical_thinking' | 'debugging' | 'coding';
  prompt: string;
  expectedAnswerOrLogic: string;
  referenceFixOrSolution: string;
  hiddenEdgeCases: string[];
  evaluationRubric: string[];
}

export interface StoredAssessmentKeyRecord {
  attemptId: string;
  skillName: string;
  assessmentVersion: string;
  createdAtIso: string;
  mcqKeys: Record<string, McqPrivateKey>;
  openEndedKeys: Record<string, OpenEndedPrivateKey>;
}

const STORE_PATH = path.resolve(process.cwd(), '.skillspark-assessment-keys.json');
const MAX_STORED_ATTEMPTS = 500;

let loaded = false;
const memoryStore = new Map<string, StoredAssessmentKeyRecord>();

function ensureLoaded(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as Record<string, StoredAssessmentKeyRecord>;
    if (parsed && typeof parsed === 'object') {
      for (const [key, val] of Object.entries(parsed)) {
        if (val && typeof val === 'object' && val.attemptId) {
          memoryStore.set(key, val);
        }
      }
    }
  } catch (err) {
    console.warn('Warning: Unable to load assessment key store:', err);
  }
}

function flushToDisk(): void {
  try {
    if (memoryStore.size > MAX_STORED_ATTEMPTS) {
      const sorted = Array.from(memoryStore.values()).sort((a, b) =>
        a.createdAtIso.localeCompare(b.createdAtIso)
      );
      const excess = sorted.length - MAX_STORED_ATTEMPTS;
      for (let i = 0; i < excess; i++) {
        memoryStore.delete(sorted[i].attemptId);
      }
    }
    const obj: Record<string, StoredAssessmentKeyRecord> = {};
    for (const [k, v] of memoryStore.entries()) {
      obj[k] = v;
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(obj), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('Warning: Unable to persist assessment key store:', err);
  }
}

export function saveAssessmentKeyRecord(record: StoredAssessmentKeyRecord): void {
  ensureLoaded();
  memoryStore.set(record.attemptId, record);
  flushToDisk();
}

export function getAssessmentKeyRecord(attemptId: string): StoredAssessmentKeyRecord | null {
  ensureLoaded();
  return memoryStore.get(attemptId) ?? null;
}
