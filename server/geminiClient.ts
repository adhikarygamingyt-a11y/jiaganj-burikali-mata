import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const FAST_CHAT_MODEL = 'gemini-3.5-flash-lite';

export type AiKeySource = 'aistudio_env' | 'admin_key';

export interface CandidateApiKey {
  source: AiKeySource;
  key: string;
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export interface ThrottleOptions {
  windowMs?: number;
  maxRequests?: number;
  minSpacingMs?: number;
}

const telemetry: {
  totalRequests: number;
  retries: number;
  rateLimitHits: number;
  throttledCount: number;
  dedupedCount: number;
  lastVerifiedAt: string | null;
  lastLatencyMs: number | null;
  lastModelUsed: string | null;
  lastKeySource: AiKeySource | null;
  lastStatusOk: boolean | null;
  lastError: string | null;
} = {
  totalRequests: 0,
  retries: 0,
  rateLimitHits: 0,
  throttledCount: 0,
  dedupedCount: 0,
  lastVerifiedAt: null,
  lastLatencyMs: null,
  lastModelUsed: null,
  lastKeySource: null,
  lastStatusOk: null,
  lastError: null,
};

const throttleBuckets = new Map<string, number[]>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function getGeminiUsageSnapshot() {
  return {
    ...telemetry,
    activeInFlight: inFlightRequests.size,
  };
}

export function resetRateLimitState() {
  throttleBuckets.clear();
  inFlightRequests.clear();
  telemetry.totalRequests = 0;
  telemetry.retries = 0;
  telemetry.rateLimitHits = 0;
  telemetry.throttledCount = 0;
  telemetry.dedupedCount = 0;
  telemetry.lastVerifiedAt = null;
  telemetry.lastLatencyMs = null;
  telemetry.lastModelUsed = null;
  telemetry.lastKeySource = null;
  telemetry.lastStatusOk = null;
  telemetry.lastError = null;
}

export function buildCandidateApiKeys(
  adminCredential?: string | null,
  envApiKey?: string | null
): CandidateApiKey[] {
  const adminKey = String(adminCredential || '').trim();
  const envKey = String(envApiKey || '').trim();
  const out: CandidateApiKey[] = [];
  if (adminKey) {
    out.push({ source: 'admin_key', key: adminKey });
  }
  if (envKey && envKey !== adminKey) {
    out.push({ source: 'aistudio_env', key: envKey });
  }
  return out;
}

export function buildInteractionInputFromHistory(
  history: { role: 'user' | 'model'; parts: [{ text: string }] }[],
  question: string
) {
  const steps: Array<
    | { type: 'user_input'; content: [{ type: 'text'; text: string }] }
    | { type: 'model_output'; content: [{ type: 'text'; text: string }] }
  > = [];

  for (const turn of history) {
    const text = String(turn?.parts?.[0]?.text ?? '').trim();
    if (!text) continue;
    steps.push({
      type: turn.role === 'model' ? 'model_output' : 'user_input',
      content: [{ type: 'text', text }],
    });
  }

  steps.push({
    type: 'user_input',
    content: [{ type: 'text', text: question }],
  });

  return steps;
}

export function createGeminiClient(apiKey: string, timeoutMs = 20_000): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isRateLimitError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate exceeded') ||
    msg.includes('too many requests') ||
    msg.includes('quota')
  );
}

export function isTransientError(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('abort') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed')
  );
}

export function checkAndRecordThrottle(
  bucketKey: string,
  opts: ThrottleOptions = {},
  now = Date.now()
): { allowed: boolean; retryAfterMs: number; reason?: 'burst' | 'quota_window' } {
  const windowMs = opts.windowMs ?? 15_000;
  const maxRequests = opts.maxRequests ?? 8;
  const minSpacingMs = opts.minSpacingMs ?? 500;

  const existing = (throttleBuckets.get(bucketKey) ?? []).filter((ts) => now - ts < windowMs);
  const lastTs = existing[existing.length - 1];

  if (lastTs !== undefined && now - lastTs < minSpacingMs) {
    telemetry.throttledCount += 1;
    throttleBuckets.set(bucketKey, existing);
    return {
      allowed: false,
      retryAfterMs: minSpacingMs - (now - lastTs),
      reason: 'burst',
    };
  }

  if (existing.length >= maxRequests) {
    telemetry.throttledCount += 1;
    throttleBuckets.set(bucketKey, existing);
    return {
      allowed: false,
      retryAfterMs: Math.max(500, windowMs - (now - existing[0])),
      reason: 'quota_window',
    };
  }

  existing.push(now);
  throttleBuckets.set(bucketKey, existing);
  if (throttleBuckets.size > 500) {
    // Prune stale buckets periodically
    for (const [k, list] of throttleBuckets.entries()) {
      if (list.every((ts) => now - ts >= windowMs)) throttleBuckets.delete(k);
    }
  }
  return { allowed: true, retryAfterMs: 0 };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {}
): Promise<T> {
  const maxRetries = opts.maxRetries ?? 2;
  const baseDelayMs = opts.baseDelayMs ?? 650;
  const maxDelayMs = opts.maxDelayMs ?? 4500;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (attempt === 0) telemetry.totalRequests += 1;
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) telemetry.rateLimitHits += 1;
      if (attempt >= maxRetries || !isTransientError(err)) {
        throw err;
      }
      telemetry.retries += 1;
      const jitter = Math.floor(Math.random() * 250);
      const delay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt) + jitter);
      await sleep(delay);
    }
  }
  throw lastErr;
}

export async function dedupeInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    telemetry.dedupedCount += 1;
    return existing;
  }
  const promise = fn().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  opts: RetryOptions = {}
): Promise<globalThis.Response> {
  const maxRetries = opts.maxRetries ?? 2;
  const baseDelayMs = opts.baseDelayMs ?? 500;
  const maxDelayMs = opts.maxDelayMs ?? 4000;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const resp = await fetch(url, init);
    if (resp.status !== 429 && resp.status < 500) {
      return resp;
    }
    if (attempt >= maxRetries) return resp;
    const retryHeader = Number(resp.headers.get('retry-after') || '0');
    const delay =
      Number.isFinite(retryHeader) && retryHeader > 0
        ? Math.min(maxDelayMs, retryHeader * 1000)
        : Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 200));
    await sleep(delay);
  }
  return fetch(url, init);
}

async function runSingleInteraction(params: {
  apiKey: string;
  model: string;
  input: ReturnType<typeof buildInteractionInputFromHistory> | string;
  systemInstruction?: string;
  thinkingLevel: 'minimal' | 'low';
  timeoutMs: number;
}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const ai = createGeminiClient(params.apiKey, params.timeoutMs);

  try {
    const interaction = await ai.interactions.create(
      {
        model: params.model,
        input: params.input as never,
        ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
        generation_config: { thinking_level: params.thinkingLevel },
        store: false,
      },
      { signal: controller.signal, timeout: params.timeoutMs } as never
    );

    const text = (interaction.output_text || '').trim();
    if (!text) throw new Error('Empty model response');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export interface FastChatResult {
  text: string;
  model: string;
  keySource: AiKeySource;
  latencyMs: number;
}

/**
 * Generates a fast AI reply using Google AI Studio Interactions API with strict per-call
 * timeouts and a hard overall deadline (< 45s) so the chatbot never stalls for 2-5 minutes.
 */
export async function generateFastChatReply(params: {
  apiKeys: CandidateApiKey[];
  history: { role: 'user' | 'model'; parts: [{ text: string }] }[];
  systemInstruction: string;
  question: string;
  totalDeadlineMs?: number;
}): Promise<FastChatResult> {
  const startedAt = Date.now();
  const totalDeadlineMs = params.totalDeadlineMs ?? 45_000;
  const input = buildInteractionInputFromHistory(params.history, params.question);

  // Fast-first plan: gemini-3.5-flash-lite responds in ~1.5-7s; fall back across candidate keys and gemini-4-hydrogen only within the 45s budget.
  const plan: Array<{ candidate: CandidateApiKey; model: string; thinkingLevel: 'minimal' | 'low'; capMs: number }> = [];
  if (params.apiKeys.length > 0) {
    for (const candidate of params.apiKeys) {
      plan.push({ candidate, model: FAST_CHAT_MODEL, thinkingLevel: 'minimal', capMs: 16_000 });
    }
    plan.push({ candidate: params.apiKeys[0], model: GEMINI_MODEL, thinkingLevel: 'low', capMs: 16_000 });
  }

  let lastErr: unknown = new Error('No Gemini API key configured');
  telemetry.totalRequests += 1;

  for (let i = 0; i < plan.length; i++) {
    const step = plan[i];
    const elapsed = Date.now() - startedAt;
    const remaining = totalDeadlineMs - elapsed;
    if (remaining < 2500) break;

    const timeoutMs = Math.min(step.capMs, remaining);
    try {
      if (i > 0) telemetry.retries += 1;
      const text = await runSingleInteraction({
        apiKey: step.candidate.key,
        model: step.model,
        input,
        systemInstruction: params.systemInstruction,
        thinkingLevel: step.thinkingLevel,
        timeoutMs,
      });

      const latencyMs = Date.now() - startedAt;
      telemetry.lastVerifiedAt = new Date().toISOString();
      telemetry.lastLatencyMs = latencyMs;
      telemetry.lastModelUsed = step.model;
      telemetry.lastKeySource = step.candidate.source;
      telemetry.lastStatusOk = true;
      telemetry.lastError = null;

      return {
        text,
        model: step.model,
        keySource: step.candidate.source,
        latencyMs,
      };
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) telemetry.rateLimitHits += 1;
    }
  }

  telemetry.lastVerifiedAt = new Date().toISOString();
  telemetry.lastLatencyMs = Date.now() - startedAt;
  telemetry.lastStatusOk = false;
  telemetry.lastError = lastErr instanceof Error ? lastErr.message.slice(0, 220) : String(lastErr).slice(0, 220);
  throw lastErr;
}

export async function generateChatReplyWithRetry(params: {
  apiKey: string;
  history: { role: 'user' | 'model'; parts: [{ text: string }] }[];
  systemInstruction: string;
  question: string;
}): Promise<string> {
  const result = await generateFastChatReply({
    apiKeys: [{ source: 'aistudio_env', key: params.apiKey }],
    history: params.history,
    systemInstruction: params.systemInstruction,
    question: params.question,
  });
  return result.text;
}

export async function testGoogleAiStudioConnection(candidates: CandidateApiKey[]): Promise<{
  ok: boolean;
  connected: boolean;
  model: string | null;
  keySource: AiKeySource | null;
  latencyMs: number;
  reply?: string;
  error?: string;
}> {
  const startedAt = Date.now();
  if (candidates.length === 0) {
    return {
      ok: false,
      connected: false,
      model: null,
      keySource: null,
      latencyMs: 0,
      error: 'কোনো Google AI Studio API কী সেট করা নেই।',
    };
  }

  let lastErr: unknown = null;
  for (const candidate of candidates) {
    try {
      const reply = await runSingleInteraction({
        apiKey: candidate.key,
        model: FAST_CHAT_MODEL,
        input: 'Reply with only two words: সংযোগ সফল',
        thinkingLevel: 'minimal',
        timeoutMs: 12_000,
      });
      const latencyMs = Date.now() - startedAt;
      telemetry.lastVerifiedAt = new Date().toISOString();
      telemetry.lastLatencyMs = latencyMs;
      telemetry.lastModelUsed = FAST_CHAT_MODEL;
      telemetry.lastKeySource = candidate.source;
      telemetry.lastStatusOk = true;
      telemetry.lastError = null;
      return {
        ok: true,
        connected: true,
        model: FAST_CHAT_MODEL,
        keySource: candidate.source,
        latencyMs,
        reply,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  const latencyMs = Date.now() - startedAt;
  const errMsg = lastErr instanceof Error ? lastErr.message.slice(0, 220) : String(lastErr).slice(0, 220);
  telemetry.lastVerifiedAt = new Date().toISOString();
  telemetry.lastLatencyMs = latencyMs;
  telemetry.lastStatusOk = false;
  telemetry.lastError = errMsg;
  return {
    ok: false,
    connected: false,
    model: FAST_CHAT_MODEL,
    keySource: candidates[0].source,
    latencyMs,
    error: errMsg,
  };
}
