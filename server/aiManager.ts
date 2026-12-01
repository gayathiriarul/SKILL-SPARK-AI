import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

export const PRIMARY_MODEL = 'gemini-3.1-flash-lite';
export const FALLBACK_MODEL = 'gemini-4-hydrogen';
const MAX_RETRY_ATTEMPTS = 3;
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MAX_CONCURRENT_REQUESTS = 3;

export type QuotaFailureKind =
  | 'RPD_EXHAUSTED'
  | 'RPM_RATE_LIMIT'
  | 'TPM_RATE_LIMIT'
  | 'SERVICE_UNAVAILABLE'
  | 'AUTH_OR_BILLING'
  | 'MODEL_NOT_FOUND'
  | 'UPSTREAM_ERROR';

export class GeminiApiError extends Error {
  statusCode: number;
  retryable: boolean;
  quotaType: QuotaFailureKind;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode = 500,
    retryable = false,
    quotaType: QuotaFailureKind = 'UPSTREAM_ERROR',
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'GeminiApiError';
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.quotaType = quotaType;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface ParsedGeminiError {
  statusCode: number;
  message: string;
  retryable: boolean;
  shouldFallback: boolean;
  quotaType: QuotaFailureKind;
  retryAfterMs?: number;
}

interface CacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
  modelUsed: string;
}

const responseCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<{ data: unknown; modelUsed: string; cacheHit: boolean }>>();
const dailyQuotaBlockedUntil = new Map<string, number>();
const rateLimitCooldownUntil = new Map<string, number>();

let activeRequests = 0;
const waitQueue: Array<() => void> = [];

async function acquireConcurrencySlot(): Promise<void> {
  if (activeRequests < MAX_CONCURRENT_REQUESTS) {
    activeRequests++;
    return;
  }
  await new Promise<void>((resolve) => {
    waitQueue.push(() => {
      activeRequests++;
      resolve();
    });
  });
}

function releaseConcurrencySlot(): void {
  activeRequests = Math.max(0, activeRequests - 1);
  const next = waitQueue.shift();
  if (next) {
    next();
  }
}

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiApiError(
      'GEMINI_API_KEY is not configured on the server. Add a valid Gemini API key in Settings > Secrets.',
      503,
      false,
      'AUTH_OR_BILLING'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDurationMs(rawDuration: unknown): number | undefined {
  if (typeof rawDuration !== 'string') return undefined;
  const trimmed = rawDuration.trim();
  const secOnly = trimmed.match(/^(\d+(?:\.\d+)?)s$/i);
  if (secOnly) {
    return Math.ceil(Number(secOnly[1]) * 1000);
  }
  let totalMs = 0;
  const hours = trimmed.match(/(\d+)h/i);
  const mins = trimmed.match(/(\d+)m(?!s)/i);
  const secs = trimmed.match(/(\d+(?:\.\d+)?)s/i);
  if (hours) totalMs += Number(hours[1]) * 3600 * 1000;
  if (mins) totalMs += Number(mins[1]) * 60 * 1000;
  if (secs) totalMs += Math.ceil(Number(secs[1]) * 1000);
  return totalMs > 0 ? totalMs : undefined;
}

export function parseGeminiError(error: unknown): ParsedGeminiError {
  if (error instanceof GeminiApiError) {
    return {
      statusCode: error.statusCode,
      message: error.message,
      retryable: error.retryable,
      shouldFallback:
        error.quotaType === 'SERVICE_UNAVAILABLE' ||
        error.quotaType === 'RPD_EXHAUSTED' ||
        error.quotaType === 'RPM_RATE_LIMIT' ||
        error.quotaType === 'TPM_RATE_LIMIT' ||
        error.quotaType === 'MODEL_NOT_FOUND',
      quotaType: error.quotaType,
      retryAfterMs: error.retryAfterSeconds ? error.retryAfterSeconds * 1000 : undefined,
    };
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  let statusCode =
    typeof (error as { status?: unknown })?.status === 'number'
      ? (error as { status: number }).status
      : 500;
  let cleanMessage = rawMessage;
  let retryAfterMs: number | undefined;
  let detailsText = '';

  const maybeHeaders = (error as { headers?: Record<string, string> })?.headers;
  const retryAfterHeader = maybeHeaders?.['retry-after'] ?? maybeHeaders?.['Retry-After'];
  if (retryAfterHeader) {
    const asNumber = Number(retryAfterHeader);
    if (!Number.isNaN(asNumber) && asNumber > 0) {
      retryAfterMs = asNumber * 1000;
    }
  }

  const inspectPayload = (obj: Record<string, unknown>) => {
    const errObj = (obj?.error && typeof obj.error === 'object' ? obj.error : obj) as Record<
      string,
      unknown
    >;
    if (typeof errObj.code === 'number') statusCode = errObj.code;
    if (typeof errObj.message === 'string') cleanMessage = errObj.message;
    if (Array.isArray(errObj.details)) {
      detailsText = JSON.stringify(errObj.details);
      for (const item of errObj.details) {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          if (typeof rec.retryDelay === 'string') {
            retryAfterMs = parseDurationMs(rec.retryDelay) ?? retryAfterMs;
          }
        }
      }
    }
  };

  try {
    const parsed = JSON.parse(rawMessage) as Record<string, unknown>;
    inspectPayload(parsed);
  } catch {
    const jsonMatch = rawMessage.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const inner = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
        inspectPayload(inner);
      } catch {
        // keep rawMessage
      }
    }
  }

  if (!retryAfterMs) {
    const retryTextMatch = cleanMessage.match(/retry in\s+([0-9hms.]+)/i);
    if (retryTextMatch) {
      retryAfterMs = parseDurationMs(retryTextMatch[1]);
    }
  }

  const lower = `${rawMessage} ${cleanMessage} ${detailsText}`.toLowerCase();
  const retryAfterSeconds = retryAfterMs ? Math.max(1, Math.ceil(retryAfterMs / 1000)) : undefined;

  if (
    statusCode === 503 ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      statusCode: 503,
      message:
        'The Gemini AI service is temporarily experiencing high demand (503 UNAVAILABLE). Your inputs and previous progress are preserved—please retry in a few seconds.',
      retryable: true,
      shouldFallback: true,
      quotaType: 'SERVICE_UNAVAILABLE',
      retryAfterMs,
    };
  }

  if (statusCode === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    const isDaily =
      lower.includes('perday') ||
      lower.includes('per day') ||
      lower.includes('requestsperday') ||
      (retryAfterMs !== undefined && retryAfterMs > 120_000);
    const isTokenLimit =
      lower.includes('tokensperminute') ||
      lower.includes('input_token') ||
      lower.includes('token limit') ||
      lower.includes('tpm');

    if (isDaily) {
      return {
        statusCode: 429,
        message:
          'Daily free-tier Gemini API quota (RPD) has been reached. Your uploaded data and progress are safely saved—wait for quota reset or attach a billing-enabled API key in Settings > Secrets.',
        retryable: false,
        shouldFallback: true,
        quotaType: 'RPD_EXHAUSTED',
        retryAfterMs: retryAfterMs ?? 60 * 60 * 1000,
      };
    }

    if (isTokenLimit) {
      return {
        statusCode: 429,
        message: `AI token rate limit reached (429 TPM). Your progress is saved—please wait ${
          retryAfterSeconds ?? 15
        }s and try again.`,
        retryable: (retryAfterMs ?? 0) <= 20_000,
        shouldFallback: true,
        quotaType: 'TPM_RATE_LIMIT',
        retryAfterMs,
      };
    }

    return {
      statusCode: 429,
      message: `AI request rate limit reached (429 RPM). Your progress is saved—please wait ${
        retryAfterSeconds ?? 10
      }s and try again.`,
      retryable: (retryAfterMs ?? 0) <= 20_000,
      shouldFallback: true,
      quotaType: 'RPM_RATE_LIMIT',
      retryAfterMs,
    };
  }

  if (
    statusCode === 403 ||
    statusCode === 401 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('billing')
  ) {
    return {
      statusCode: 403,
      message:
        'Gemini API key authentication or billing permission was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
      shouldFallback: false,
      quotaType: 'AUTH_OR_BILLING',
    };
  }

  if (statusCode === 404 || lower.includes('not_found')) {
    return {
      statusCode: 404,
      message: `Requested Gemini model was not found (${cleanMessage}).`,
      retryable: false,
      shouldFallback: true,
      quotaType: 'MODEL_NOT_FOUND',
    };
  }

  return {
    statusCode,
    message: cleanMessage || 'Unexpected Gemini AI error.',
    retryable: statusCode >= 500,
    shouldFallback: statusCode >= 500,
    quotaType: 'UPSTREAM_ERROR',
    retryAfterMs,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isModelBlocked(modelName: string): number | null {
  const now = Date.now();
  const dailyUntil = dailyQuotaBlockedUntil.get(modelName);
  if (dailyUntil && dailyUntil > now) {
    return dailyUntil - now;
  }
  const cooldownUntil = rateLimitCooldownUntil.get(modelName);
  if (cooldownUntil && cooldownUntil > now) {
    return cooldownUntil - now;
  }
  return null;
}

async function runWithModelRetries<T>(
  modelName: string,
  operation: (model: string) => Promise<T>
): Promise<T> {
  const blockedMs = isModelBlocked(modelName);
  if (blockedMs !== null && blockedMs > 15_000) {
    const isDaily = (dailyQuotaBlockedUntil.get(modelName) ?? 0) > Date.now();
    throw new GeminiApiError(
      isDaily
        ? `Model ${modelName} daily quota is currently exhausted.`
        : `Model ${modelName} is cooling down after rate limit.`,
      429,
      false,
      isDaily ? 'RPD_EXHAUSTED' : 'RPM_RATE_LIMIT',
      Math.ceil(blockedMs / 1000)
    );
  }
  if (blockedMs !== null && blockedMs > 0) {
    await sleep(Math.min(blockedMs, 5000));
  }

  let lastParsed: ParsedGeminiError | null = null;
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      return await operation(modelName);
    } catch (error) {
      const parsed = parseGeminiError(error);
      lastParsed = parsed;

      if (parsed.quotaType === 'RPD_EXHAUSTED') {
        const blockDuration = Math.min(parsed.retryAfterMs ?? 60 * 60 * 1000, 12 * 60 * 60 * 1000);
        dailyQuotaBlockedUntil.set(modelName, Date.now() + blockDuration);
      } else if (
        (parsed.quotaType === 'RPM_RATE_LIMIT' || parsed.quotaType === 'TPM_RATE_LIMIT') &&
        parsed.retryAfterMs
      ) {
        rateLimitCooldownUntil.set(modelName, Date.now() + Math.min(parsed.retryAfterMs, 60_000));
      }

      if (!parsed.retryable || attempt === MAX_RETRY_ATTEMPTS) {
        throw new GeminiApiError(
          parsed.message,
          parsed.statusCode,
          parsed.retryable,
          parsed.quotaType,
          parsed.retryAfterMs ? Math.ceil(parsed.retryAfterMs / 1000) : undefined
        );
      }

      const expBackoff = 900 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250);
      const waitMs = parsed.retryAfterMs
        ? Math.min(Math.max(expBackoff, parsed.retryAfterMs), 15_000)
        : expBackoff;
      await sleep(waitMs);
    }
  }

  throw new GeminiApiError(
    lastParsed?.message ?? 'Gemini API request failed.',
    lastParsed?.statusCode ?? 500,
    lastParsed?.retryable ?? false,
    lastParsed?.quotaType ?? 'UPSTREAM_ERROR'
  );
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const val = (value as Record<string, unknown>)[key];
      if (val !== undefined) {
        sorted[key] = canonicalize(val);
      }
    }
    return sorted;
  }
  return value;
}

function buildRequestKey(operationName: string, cacheInput: unknown): string {
  const canonical = JSON.stringify(canonicalize(cacheInput));
  const digest = crypto.createHash('sha256').update(`${operationName}:${canonical}`).digest('hex');
  return `${operationName}:${digest}`;
}

function setCacheEntry<T>(key: string, value: T, modelUsed: string, ttlMs = CACHE_TTL_MS): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  const now = Date.now();
  responseCache.set(key, {
    value,
    createdAt: now,
    expiresAt: now + ttlMs,
    modelUsed,
  });
}

export async function executeManagedAiRequest<T>(options: {
  operationName: string;
  cacheKeyInput: unknown;
  ttlMs?: number;
  bypassCache?: boolean;
  executeWithModel: (modelName: string) => Promise<T>;
}): Promise<{ data: T; modelUsed: string; cacheHit: boolean }> {
  const key = buildRequestKey(options.operationName, options.cacheKeyInput);

  if (!options.bypassCache) {
    const cached = responseCache.get(key) as CacheEntry<T> | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return { data: cached.value, modelUsed: cached.modelUsed, cacheHit: true };
    }
    if (cached) {
      responseCache.delete(key);
    }
  }

  const existingInFlight = inFlightRequests.get(key);
  if (existingInFlight) {
    const result = await existingInFlight;
    return {
      data: result.data as T,
      modelUsed: result.modelUsed,
      cacheHit: result.cacheHit,
    };
  }

  const runPromise = (async () => {
    await acquireConcurrencySlot();
    try {
      const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
      let lastError: unknown = null;

      for (const model of modelsToTry) {
        try {
          const data = await runWithModelRetries(model, options.executeWithModel);
          setCacheEntry(key, data, model, options.ttlMs ?? CACHE_TTL_MS);
          return { data, modelUsed: model, cacheHit: false };
        } catch (err) {
          lastError = err;
          const parsed = parseGeminiError(err);
          if (!parsed.shouldFallback) {
            throw err;
          }
        }
      }

      throw lastError ?? new GeminiApiError('All configured Gemini models are currently unavailable.', 503, true, 'SERVICE_UNAVAILABLE');
    } finally {
      releaseConcurrencySlot();
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, runPromise);
  const result = await runPromise;
  return {
    data: result.data as T,
    modelUsed: result.modelUsed,
    cacheHit: result.cacheHit,
  };
}

export function getAiManagerDiagnostics() {
  const now = Date.now();
  const models = [PRIMARY_MODEL, FALLBACK_MODEL].map((model) => {
    const dailyUntil = dailyQuotaBlockedUntil.get(model);
    const cooldownUntil = rateLimitCooldownUntil.get(model);
    return {
      model,
      dailyQuotaBlocked: Boolean(dailyUntil && dailyUntil > now),
      rateLimitCooldown: Boolean(cooldownUntil && cooldownUntil > now),
      blockedSecondsRemaining: dailyUntil && dailyUntil > now
        ? Math.ceil((dailyUntil - now) / 1000)
        : cooldownUntil && cooldownUntil > now
        ? Math.ceil((cooldownUntil - now) / 1000)
        : 0,
    };
  });

  return {
    primaryModel: PRIMARY_MODEL,
    fallbackModel: FALLBACK_MODEL,
    cacheEntries: responseCache.size,
    inFlightRequests: inFlightRequests.size,
    activeRequests,
    models,
  };
}

export async function probeGeminiModels(): Promise<{
  primaryModel: string;
  primaryAvailable: boolean;
  fallbackModel: string;
  fallbackAvailable: boolean;
  details: Record<string, string>;
}> {
  const ai = getAiClient();
  const details: Record<string, string> = {};

  const checkModel = async (model: string): Promise<boolean> => {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: 'Reply with OK',
      });
      details[model] = `available (${(res.text ?? '').trim().slice(0, 20)})`;
      return true;
    } catch (error) {
      const parsed = parseGeminiError(error);
      details[model] = `${parsed.statusCode} (${parsed.quotaType}): ${parsed.message}`;
      return false;
    }
  };

  const primaryAvailable = await checkModel(PRIMARY_MODEL);
  const fallbackAvailable = await checkModel(FALLBACK_MODEL);

  return {
    primaryModel: PRIMARY_MODEL,
    primaryAvailable,
    fallbackModel: FALLBACK_MODEL,
    fallbackAvailable,
    details,
  };
}
