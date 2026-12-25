export const GENRANK_API_ORIGIN: string;
export const GENRANK_API_HOSTNAME: string;
export const GENRANK_API_BASE_PATH: string;
export const GENRANK_API_BASE_URL: string;
export const HARD_MAX_PER_MINUTE: number;
export const HARD_MAX_PER_RUN: number;

export class UrlGuardError extends Error {
  constructor(message: string);
}

export class SecretLeakError extends Error {
  constructor(message: string);
}

export function assertGenrankApiUrl(rawUrl: string): URL;
export function buildGenrankUrl(
  relativePath: string,
  params?: Record<string, string | number | undefined | null>,
): string;
export function redactSecret(input: unknown, secret: string | null | undefined): string;
export function assertNoSecretLeak(serialized: string, secret: string | null | undefined): void;

export interface ParsedLimitHeaders {
  rateLimitLimit: number | null;
  rateLimitRemaining: number | null;
  rateLimitReset: string | null;
  quotaLimit: number | null;
  quotaRemaining: number | null;
  quotaMonthLimit: number | null;
  quotaMonthRemaining: number | null;
  retryAfterSeconds: number | null;
  isStale: boolean;
  etag: string | null;
}

export function parseLimitHeaders(
  headers: Headers | Record<string, string | undefined> | null | undefined,
): ParsedLimitHeaders;

export class RequestBudget {
  readonly maxPerMinute: number;
  readonly maxPerRun: number;
  requestsThisRun: number;
  constructor(options?: {
    maxPerMinute?: number;
    maxPerRun?: number;
    nowFn?: () => number;
    sleepFn?: (ms: number) => Promise<void>;
  });
  canRequestMore(): boolean;
  waitForSlot(): Promise<void>;
}

export interface SecureGetResult {
  ok: boolean;
  status: number;
  statusKey: string;
  latencyMs: number;
  headers: ParsedLimitHeaders;
  payload: unknown;
  stopReason: string | null;
  errorNote: string | null;
}

export function secureGenrankGet(args: {
  url: string;
  apiKey: string;
  ifNoneMatch?: string | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<SecureGetResult>;
