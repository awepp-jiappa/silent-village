/**
 * GenRank 공식 API 전용 HTTP 가드·속도 제한·한도 헤더 파서·비밀값 가림 유틸.
 * - API 키는 https://www.genrank.com/api/v2/* 주소로만 전송한다.
 * - redirect: "manual" 을 강제해 3xx 이동 응답을 절대 따라가지 않는다.
 * - 오류·로그·저장 문자열에서 키 및 인증 패턴을 가린다.
 */

export const GENRANK_API_ORIGIN = "https://www.genrank.com";
export const GENRANK_API_HOSTNAME = "www.genrank.com";
export const GENRANK_API_BASE_PATH = "/api/v2";
export const GENRANK_API_BASE_URL = `${GENRANK_API_ORIGIN}${GENRANK_API_BASE_PATH}`;

export const HARD_MAX_PER_MINUTE = 20;
export const HARD_MAX_PER_RUN = 200;
const MINUTE_WINDOW_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 15_000;

const FORBIDDEN_SECRET_PATTERNS = [
  { label: "grk_ prefix", regex: /grk_[A-Za-z0-9_-]*/ },
  { label: "Bearer token", regex: /\bBearer\s+/i },
  { label: "serviceKey", regex: /serviceKey/i },
  { label: "Authorization header", regex: /\bAuthorization\b/i },
];

export class UrlGuardError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "UrlGuardError";
  }
}

export class SecretLeakError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "SecretLeakError";
  }
}

/**
 * 요청 대상이 GenRank 공식 HTTPS API 주소인지 엄격히 검사한다.
 * @param {string} rawUrl
 * @returns {URL}
 */
export function assertGenrankApiUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    throw new UrlGuardError("요청 주소가 비어 있습니다.");
  }

  // 퍼센트 인코딩 경로 우회·백슬래시·상위 디렉터리 이동 차단
  const pathSection = rawUrl.split("?")[0].split("#")[0];
  const lowerPathSection = pathSection.toLowerCase();
  if (
    lowerPathSection.includes("..") ||
    lowerPathSection.includes("%2e") ||
    lowerPathSection.includes("%2f") ||
    lowerPathSection.includes("%5c") ||
    pathSection.includes("\\")
  ) {
    throw new UrlGuardError("허용되지 않은 경로 문자가 포함되어 요청을 차단했습니다.");
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UrlGuardError("올바른 URL 형식이 아니어서 요청을 차단했습니다.");
  }

  if (parsed.protocol !== "https:") {
    throw new UrlGuardError("HTTPS가 아닌 주소로 키를 보낼 수 없어 요청을 차단했습니다.");
  }
  if (parsed.hostname !== GENRANK_API_HOSTNAME) {
    throw new UrlGuardError("GenRank 공식 호스트가 아니어서 요청을 차단했습니다.");
  }
  if (parsed.port !== "" && parsed.port !== "443") {
    throw new UrlGuardError("허용되지 않은 포트여서 요청을 차단했습니다.");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new UrlGuardError("URL 자격증명 포함 주소는 허용되지 않아 차단했습니다.");
  }
  if (
    parsed.pathname !== GENRANK_API_BASE_PATH &&
    !parsed.pathname.startsWith(`${GENRANK_API_BASE_PATH}/`)
  ) {
    throw new UrlGuardError("GenRank API v2 경로 밖 주소여서 요청을 차단했습니다.");
  }
  if (parsed.hash !== "") {
    throw new UrlGuardError("URL 프래그먼트가 포함되어 요청을 차단했습니다.");
  }

  return parsed;
}

/**
 * 기본 API 경로와 안전하게 인코딩된 쿼리 파라미터로 공식 URL을 조립하고 검증한다.
 * @param {string} relativePath
 * @param {Record<string, string | number | undefined | null>} [params]
 * @returns {string}
 */
export function buildGenrankUrl(relativePath, params = {}) {
  const cleanPath = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  const url = new URL(`${GENRANK_API_BASE_URL}${cleanPath}`);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  const built = url.toString();
  assertGenrankApiUrl(built);
  return built;
}

/**
 * 문자열에서 API 키 및 인증 헤더 흔적을 모두 가린다.
 * @param {unknown} input
 * @param {string | null | undefined} secret
 * @returns {string}
 */
export function redactSecret(input, secret) {
  let text = input instanceof Error ? input.message : String(input ?? "");
  if (typeof secret === "string" && secret.length >= 4) {
    text = text.split(secret).join("[REDACTED]");
  }
  text = text.replace(/grk_[A-Za-z0-9_-]*/g, "[REDACTED]");
  text = text.replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]");
  return text;
}

/**
 * 직렬화된 출력 문자열에 API 키 또는 금지 비밀값 패턴이 없는지 검사한다.
 * 발견 시 SecretLeakError 를 던지며 메시지에는 실제 키 값을 절대 넣지 않는다.
 * @param {string} serialized
 * @param {string | null | undefined} secret
 */
export function assertNoSecretLeak(serialized, secret) {
  if (typeof secret === "string" && secret.length >= 4 && serialized.includes(secret)) {
    throw new SecretLeakError("출력 데이터에 입력 키와 일치하는 문자열이 감지되어 저장을 중단했습니다.");
  }
  for (const pattern of FORBIDDEN_SECRET_PATTERNS) {
    if (pattern.regex.test(serialized)) {
      throw new SecretLeakError(
        `출력 데이터에 금지된 인증 패턴(${pattern.label})이 감지되어 저장을 중단했습니다.`,
      );
    }
  }
}

/**
 * @param {Headers | Record<string, string | undefined> | null | undefined} headers
 * @param {string} name
 * @returns {string | null}
 */
function readHeader(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === "function") {
    const val = headers.get(name);
    return val === null ? null : val;
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && typeof v === "string") {
      return v;
    }
  }
  return null;
}

/**
 * @param {string | null} raw
 * @returns {number | null}
 */
function parseOptionalInt(raw) {
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

/**
 * GenRank 응답 헤더에서 속도 제한·일/월 쿼터·ETag·Retry-After를 안전하게 파싱한다.
 * @param {Headers | Record<string, string | undefined> | null | undefined} headers
 */
export function parseLimitHeaders(headers) {
  const retryAfterRaw = readHeader(headers, "retry-after");
  const retryAfterSeconds = parseOptionalInt(retryAfterRaw);
  const staleRaw = readHeader(headers, "x-genrank-stale");
  const etag = readHeader(headers, "etag");

  return {
    rateLimitLimit: parseOptionalInt(readHeader(headers, "x-ratelimit-limit")),
    rateLimitRemaining: parseOptionalInt(readHeader(headers, "x-ratelimit-remaining")),
    rateLimitReset: readHeader(headers, "x-ratelimit-reset"),
    quotaLimit: parseOptionalInt(readHeader(headers, "x-quota-limit")),
    quotaRemaining: parseOptionalInt(readHeader(headers, "x-quota-remaining")),
    quotaMonthLimit: parseOptionalInt(readHeader(headers, "x-quota-month-limit")),
    quotaMonthRemaining: parseOptionalInt(readHeader(headers, "x-quota-month-remaining")),
    retryAfterSeconds,
    isStale: staleRaw === "true" || staleRaw === "1",
    etag: etag && etag.trim() !== "" ? etag.trim() : null,
  };
}

/**
 * 분당 상한(최대 20건) 및 실행당 상한(최대 200건)을 강제하는 슬라이딩 윈도우 예산 관리자.
 */
export class RequestBudget {
  /**
   * @param {{
   *   maxPerMinute?: number,
   *   maxPerRun?: number,
   *   nowFn?: () => number,
   *   sleepFn?: (ms: number) => Promise<void>,
   * }} [options]
   */
  constructor(options = {}) {
    const requestedPerMin = options.maxPerMinute ?? HARD_MAX_PER_MINUTE;
    const requestedPerRun = options.maxPerRun ?? HARD_MAX_PER_RUN;
    this.maxPerMinute = Math.max(1, Math.min(HARD_MAX_PER_MINUTE, Math.floor(requestedPerMin)));
    this.maxPerRun = Math.max(1, Math.min(HARD_MAX_PER_RUN, Math.floor(requestedPerRun)));
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.sleepFn =
      options.sleepFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    /** @type {number[]} */
    this.timestamps = [];
    this.requestsThisRun = 0;
  }

  canRequestMore() {
    return this.requestsThisRun < this.maxPerRun;
  }

  /** 다음 요청 전에 분당 20건 상한을 넘지 않도록 대기한다. */
  async waitForSlot() {
    while (true) {
      const now = this.nowFn();
      this.timestamps = this.timestamps.filter((t) => now - t < MINUTE_WINDOW_MS);
      if (this.timestamps.length < this.maxPerMinute) {
        this.timestamps.push(now);
        this.requestsThisRun += 1;
        return;
      }
      const oldest = this.timestamps[0];
      const waitMs = Math.max(10, MINUTE_WINDOW_MS - (now - oldest) + 5);
      await this.sleepFn(waitMs);
    }
  }
}

/**
 * GenRank 공식 API 전용 GET 요청 실행기.
 * - redirect: "manual" 고정
 * - 3xx(304 제외) 및 redirected 응답 차단
 * - Authorization 헤더는 assertGenrankApiUrl 통과 후에만 첨부
 * @param {{
 *   url: string,
 *   apiKey: string,
 *   ifNoneMatch?: string | null,
 *   fetchImpl?: typeof fetch,
 *   timeoutMs?: number,
 * }} args
 */
export async function secureGenrankGet(args) {
  const { url, apiKey, ifNoneMatch = null, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } =
    args;

  // 주소 검사 실패 시 네트워크 호출·헤더 생성 전에 즉시 중단
  const verifiedUrl = assertGenrankApiUrl(url);

  if (typeof apiKey !== "string" || apiKey.trim() === "") {
    throw new Error("API 키가 비어 있어 요청을 보내지 않았습니다.");
  }

  /** @type {Record<string, string>} */
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };
  if (ifNoneMatch) {
    headers["If-None-Match"] = ifNoneMatch;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  let response;
  try {
    response = await fetchImpl(verifiedUrl.toString(), {
      method: "GET",
      headers,
      redirect: "manual",
      signal: controller.signal,
    });
  } catch (err) {
    const safeMsg = redactSecret(err, apiKey);
    return {
      ok: false,
      status: 0,
      statusKey: "network_error",
      latencyMs: Date.now() - startedAt,
      headers: parseLimitHeaders(null),
      payload: null,
      stopReason: "network_error",
      errorNote: safeMsg,
    };
  } finally {
    clearTimeout(timer);
  }

  const latencyMs = Date.now() - startedAt;
  const parsedHeaders = parseLimitHeaders(response.headers);
  const status = response.status;

  // 일부 구현체가 임의로 리다이렉트를 따라간 경우 즉시 차단
  if (response.redirected) {
    return {
      ok: false,
      status,
      statusKey: "redirect_blocked",
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: "redirect_blocked",
      errorNote: "예상치 못한 리다이렉트가 감지되어 즉시 중단했습니다.",
    };
  }

  // 3xx(304 Not Modified 제외)는 절대 따라가지 않는다.
  if (status >= 300 && status < 400 && status !== 304) {
    return {
      ok: false,
      status,
      statusKey: String(status),
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: "redirect_blocked",
      errorNote: `HTTP ${status} 이동 응답은 따라가지 않고 중단했습니다.`,
    };
  }

  // 304 Not Modified (ETag 재검증 성공)
  if (status === 304) {
    return {
      ok: true,
      status: 304,
      statusKey: "304",
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: null,
      errorNote: null,
    };
  }

  // 한도 초과 또는 인증 거부 시 원문 본문은 읽지/저장하지 않고 중단
  if (status === 429) {
    return {
      ok: false,
      status,
      statusKey: "429",
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: "rate_limited_429",
      errorNote: "HTTP 429 한도 초과 응답을 받아 중단했습니다.",
    };
  }
  if (status === 401 || status === 403) {
    return {
      ok: false,
      status,
      statusKey: String(status),
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: `auth_rejected_${status}`,
      errorNote: `HTTP ${status} 인증·권한 응답을 받아 중단했습니다.`,
    };
  }

  if (status < 200 || status >= 300) {
    return {
      ok: false,
      status,
      statusKey: String(status),
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: `http_${status}`,
      errorNote: `HTTP ${status} 응답을 받아 중단했습니다.`,
    };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      status,
      statusKey: String(status),
      latencyMs,
      headers: parsedHeaders,
      payload: null,
      stopReason: "invalid_json",
      errorNote: "응답 본문을 JSON으로 해석할 수 없어 중단했습니다.",
    };
  }

  return {
    ok: true,
    status,
    statusKey: String(status),
    latencyMs,
    headers: parsedHeaders,
    payload,
    stopReason: null,
    errorNote: null,
  };
}
