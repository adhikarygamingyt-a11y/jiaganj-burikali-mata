import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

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

const telemetry = {
  totalRequests: 0,
  retries: 0,
  rateLimitHits: 0,
  throttledCount: 0,
  dedupedCount: 0,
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
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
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

export async function generateChatReplyWithRetry(params: {
  apiKey: string;
  history: { role: 'user' | 'model'; parts: [{ text: string }] }[];
  systemInstruction: string;
  question: string;
}): Promise<string> {
  const ai = createGeminiClient(params.apiKey);
  return withGeminiRetry(async () => {
    const chat = ai.chats.create({
      model: GEMINI_MODEL,
      history: params.history,
      config: {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const response = await chat.sendMessage({ message: params.question });
    const text = (response.text || '').trim();
    if (!text) throw new Error('Empty model response');
    return text;
  });
}
