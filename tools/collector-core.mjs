/**
 * 「말 없는 마을」 GenRank API v2.13.1 수집·집계 엔진 (T1~T7 순차 실행).
 * - 분당 20건 이하, 실행당 200건 이하 강제
 * - 응답 한도 헤더·429·리다이렉트 차단 시 체크포인트 저장 후 즉시 중단
 * - 재실행 시 완료된 세부 작업은 건너뛰고 이어서 진행
 * - API 키는 어떤 파일에도 저장하지 않는다. 집계·상태 JSON에는 응답 원문을 넣지 않는다.
 * - rawCacheDir 를 주면 받은 응답을 그 폴더(Git 비추적)에 보관해 다시 받지 않고 재집계할 수 있게 한다.
 */

import fs from "node:fs";
import path from "node:path";
import {
  HARD_MAX_PER_MINUTE,
  HARD_MAX_PER_RUN,
  RequestBudget,
  assertNoSecretLeak,
  buildGenrankUrl,
  redactSecret,
  secureGenrankGet,
} from "./genrank-http.mjs";
import { inspectSchemaMismatch, mergeSchemaMismatch } from "./genrank-schema.mjs";
import {
  buildMatcherIndex,
  buildSigunguCatalog,
  detectSigunguMentionsInResponse,
} from "./sigungu-matcher.mjs";

export const CATEGORY_KEYWORDS = ["여행", "관광", "주말", "국내", "명소", "나들이"];
export const RESULTS_BATCH_SIZE = 50;
export const QUESTIONS_PAGE_LIMIT = 200;
/** 국내 지역이 답변에 나올 만한 여행·나들이 카테고리만 조사한다(카드·보험·음악 등 검색어에 걸린 무관 항목 제외). */
export const TRAVEL_CATEGORY_RE = /^(places-travel(?!-countries)|places-cities|places-cultural|places-accommodations|events-cultural)/;
const MINUTE_WAIT_MAX_MS = 70_000;
const MAX_DISCOVERED_QUESTIONS = 500;
const STATE_FILENAME = "collect-state.json";
const AGGREGATE_FILENAME = "genrank-aggregate.json";
const REQUIRED_ATTRIBUTION = "출처: GenRank.com";

/** @param {string} isoDate @param {number} days */
function shiftDateDays(isoDate, days) {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** @param {string} isoDate */
function formatDotDate(isoDate) {
  return isoDate.replace(/-/g, ".");
}

/** @param {string[]} weekStarts */
function computePeriod(weekStarts) {
  const valid = Array.from(new Set(weekStarts.filter((w) => /^\d{4}-\d{2}-\d{2}$/.test(w)))).sort();
  if (valid.length === 0) {
    return {
      fromWeekStart: null,
      toWeekStart: null,
      displayRange: "확인 안 됨",
      weeksCount: 0,
    };
  }
  const fromWeekStart = valid[0];
  const toWeekStart = valid[valid.length - 1];
  const endDate = shiftDateDays(toWeekStart, 6) ?? toWeekStart;
  return {
    fromWeekStart,
    toWeekStart,
    displayRange: `${formatDotDate(fromWeekStart)}~${formatDotDate(endDate)}`,
    weeksCount: valid.length,
  };
}

/** @param {unknown} payload */
function findLatestCompletedWeek(payload) {
  const runs =
    payload && typeof payload === "object" && Array.isArray(/** @type {any} */ (payload).runs)
      ? /** @type {Array<Record<string, any>>} */ (/** @type {any} */ (payload).runs)
      : [];
  const completed = runs
    .filter(
      (r) =>
        r &&
        typeof r === "object" &&
        r.status === "completed" &&
        typeof r.week_start === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.week_start),
    )
    .map((r) => /** @type {string} */ (r.week_start))
    .sort();
  return completed.length > 0 ? completed[completed.length - 1] : null;
}

/** @param {"live" | "test"} mode */
function createInitialState(mode) {
  return {
    schemaVersion: "1.0.0",
    mode,
    isFakeData: mode === "test",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    totalRequestsCumulative: 0,
    totalLatencyMs: 0,
    latencySamples: 0,
    statusCounts: /** @type {Record<string, number>} */ ({}),
    limits: {
      rateLimitLimit: null,
      rateLimitRemaining: null,
      rateLimitReset: null,
      quotaLimit: null,
      quotaRemaining: null,
      quotaMonthLimit: null,
      quotaMonthRemaining: null,
      lastRetryAfter: null,
      sawStaleHeader: false,
    },
    methodology: {
      version: null,
      effectiveFrom: null,
    },
    latestCompletedWeeks: {
      regional: /** @type {string | null} */ (null),
      national: /** @type {string | null} */ (null),
    },
    models: /** @type {Array<{ modelId: string, name: string, weight: number | null, collection: string | null }>} */ ([]),
    totalRegionsRaw: 0,
    sigunguList: /** @type {Array<{ id: string, slug: string, nameKo: string, sidoId: string | null, sidoName: string, level: string, aliases: string[], genrankPublished: boolean | null, mentionCount: number, ambiguousCount: number }>} */ ([]),
    adminReorgCheck: {
      jeonnamGwangjuDetected: false,
      incheonJemulpoDetected: false,
      incheonYeongjongDetected: false,
      incheonGeomdanDetected: false,
    },
    questions: {
      discoveredCategories: 0,
      totalDiscovered: 0,
      activeTotal: 0,
      nationalCount: 0,
      regionalCount: 0,
      sampledCount: 0,
    },
    observedWeeks: /** @type {string[]} */ ([]),
    answers: {
      totalResponses: 0,
      validCount: 0,
      emptyCount: 0,
      failedCount: 0,
      otherStatusCount: 0,
    },
    schemaMismatches: /** @type {Array<{ endpoint: string, missingFields: Array<{ field: string, expectedTypes: string[], actualType: string }>, unexpectedFields: Array<{ field: string, actualType: string }> }>} */ ([]),
    checkpoints: {
      t1DoneKeys: /** @type {string[]} */ ([]),
      t2Done: false,
      t3DoneKeywords: /** @type {string[]} */ ([]),
      t3Categories: /** @type {Array<{ key: string, questions: number }>} */ ([]),
      t3CategoryOffsets: /** @type {Record<string, { nextOffset: number, done: boolean }>} */ ({}),
      t3QuestionSlugs: /** @type {Array<{ slug: string, scope: "national" | "regional" }>} */ ([]),
      t3Sorted: false,
      t4DoneBatchIndex: 0,
      t5: {
        firstDone: false,
        etagCheckDone: false,
        slug: /** @type {string | null} */ (null),
        weekStart: /** @type {string | null} */ (null),
        etag: /** @type {string | null} */ (null),
        etagSupported304: /** @type {boolean | null} */ (null),
      },
      t6Done: false,
      t6: {
        unchangedCount: /** @type {number | null} */ (null),
        quotaDeductedOnUnchanged: /** @type {number | null} */ (null),
      },
      t7Done: false,
    },
    stepResults: {
      T1: { status: "pending", requests: 0, notes: "" },
      T2: { status: "pending", requests: 0, notes: "" },
      T3: { status: "pending", requests: 0, notes: "" },
      T4: { status: "pending", requests: 0, notes: "" },
      T5: { status: "pending", requests: 0, notes: "" },
      T6: { status: "pending", requests: 0, notes: "" },
      T7: { status: "pending", requests: 0, decisionStatus: "pending_owner_decision", recommendedStrategy: "확인 안 됨", notes: "" },
    },
  };
}

/** @param {string} filePath @param {unknown} data @param {string} apiKey */
function writeJsonAtomic(filePath, data, apiKey) {
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  assertNoSecretLeak(serialized, apiKey);
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, serialized, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

/** @param {string} filePath */
function readStateIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

/** @param {ReturnType<typeof createInitialState>} state */
function countPendingTasks(state) {
  let pending = 0;
  pending += 4 - state.checkpoints.t1DoneKeys.length;
  if (!state.checkpoints.t2Done) pending += 1;
  pending += CATEGORY_KEYWORDS.length - state.checkpoints.t3DoneKeywords.length;
  for (const cat of state.checkpoints.t3Categories) {
    if (!state.checkpoints.t3CategoryOffsets[cat.key]?.done) pending += 1;
  }
  const totalBatches = Math.ceil(state.checkpoints.t3QuestionSlugs.length / RESULTS_BATCH_SIZE);
  if (state.checkpoints.t3Sorted && state.checkpoints.t4DoneBatchIndex < totalBatches) {
    pending += totalBatches - state.checkpoints.t4DoneBatchIndex;
  }
  if (!state.checkpoints.t5.firstDone) pending += 1;
  else if (!state.checkpoints.t5.etagCheckDone && state.checkpoints.t5.etag) pending += 1;
  if (!state.checkpoints.t6Done) pending += 1;
  if (!state.checkpoints.t7Done) pending += 1;
  return pending;
}

/**
 * 저장할 집계 전용 JSON (원문·별칭·임시 ETag·질문 목록 미포함).
 * @param {ReturnType<typeof createInitialState>} state
 * @param {{ requestsThisRun: number, stoppedEarly: boolean, stopReason: string | null, maxPerMinute: number, maxPerRun: number }} runMeta
 */
export function buildAggregateReport(state, runMeta) {
  const period = computePeriod(state.observedWeeks);
  const totalResponses = state.answers.totalResponses;
  const emptyAnswerRatio =
    totalResponses > 0 ? Number((state.answers.emptyCount / totalResponses).toFixed(4)) : 0;
  const failedAnswerRatio =
    totalResponses > 0 ? Number((state.answers.failedCount / totalResponses).toFixed(4)) : 0;
  const avgLatencyMs =
    state.latencySamples > 0 ? Math.round(state.totalLatencyMs / state.latencySamples) : 0;

  const zeroMentionSigunguCount = state.sigunguList.filter((s) => s.mentionCount === 0).length;
  const zeroWithAmbiguousCount = state.sigunguList.filter(
    (s) => s.mentionCount === 0 && s.ambiguousCount > 0,
  ).length;
  const mentionedSigunguCount = state.sigunguList.length - zeroMentionSigunguCount;
  const totalBatches = Math.ceil(state.checkpoints.t3QuestionSlugs.length / RESULTS_BATCH_SIZE);
  const pendingBatchCount = Math.max(0, totalBatches - state.checkpoints.t4DoneBatchIndex);

  const completedSteps = (/** @type {const} */ (["T1", "T2", "T3", "T4", "T5", "T6", "T7"])).filter(
    (step) => state.stepResults[step].status === "completed" || state.stepResults[step].status === "skipped",
  );

  return {
    schemaVersion: "1.0.0",
    mode: state.mode,
    isFakeData: state.isFakeData,
    generatedAt: new Date().toISOString(),
    source: "https://www.genrank.com/api/v2",
    attribution: REQUIRED_ATTRIBUTION,
    runInfo: {
      requestsThisRun: runMeta.requestsThisRun,
      totalRequestsCumulative: state.totalRequestsCumulative,
      stoppedEarly: runMeta.stoppedEarly,
      stopReason: runMeta.stopReason,
      rateLimitPerMinuteCap: runMeta.maxPerMinute,
      maxRequestsPerRunCap: runMeta.maxPerRun,
      completedSteps,
      pendingTasksCount: countPendingTasks(state),
    },
    limits: { ...state.limits },
    methodology: { ...state.methodology },
    latestCompletedWeeks: { ...state.latestCompletedWeeks },
    models: state.models.map((m) => ({
      modelId: m.modelId,
      name: m.name,
      weight: m.weight,
      collection: m.collection,
    })),
    period,
    questions: {
      discoveredCategories: state.questions.discoveredCategories,
      totalDiscovered: state.questions.totalDiscovered,
      activeTotal: state.questions.activeTotal,
      nationalCount: state.questions.nationalCount,
      regionalCount: state.questions.regionalCount,
      sampledCount: state.questions.sampledCount,
      pendingBatchCount,
    },
    answers: {
      totalResponses,
      validCount: state.answers.validCount,
      emptyCount: state.answers.emptyCount,
      failedCount: state.answers.failedCount,
      otherStatusCount: state.answers.otherStatusCount,
      emptyAnswerRatio,
      failedAnswerRatio,
      avgLatencyMs,
    },
    statusCounts: { ...state.statusCounts },
    sigunguList: state.sigunguList.map((s) => ({
      id: s.id,
      slug: s.slug,
      nameKo: s.nameKo,
      sidoId: s.sidoId,
      sidoName: s.sidoName,
      level: s.level,
      genrankPublished: s.genrankPublished,
      mentionCount: s.mentionCount,
      ambiguousCount: s.ambiguousCount,
    })),
    summary: {
      totalSigungu: state.sigunguList.length,
      zeroMentionSigunguCount,
      zeroWithAmbiguousCount,
      mentionedSigunguCount,
    },
    adminReorgCheck: { ...state.adminReorgCheck },
    stepResults: {
      T1: { ...state.stepResults.T1 },
      T2: { ...state.stepResults.T2 },
      T3: { ...state.stepResults.T3 },
      T4: { ...state.stepResults.T4 },
      T5: { ...state.stepResults.T5 },
      T6: { ...state.stepResults.T6 },
      T7: { ...state.stepResults.T7 },
    },
    schemaMismatches: state.schemaMismatches.map((m) => ({
      endpoint: m.endpoint,
      missingFields: m.missingFields,
      unexpectedFields: m.unexpectedFields,
    })),
  };
}

/**
 * 종료 시 출력할 짧은 한국어 요약.
 * @param {ReturnType<typeof buildAggregateReport>} report
 * @param {string} aggregatePath
 */
export function formatKoreanSummary(report, aggregatePath) {
  const modeLabel = report.isFakeData ? "[시험 모드 · 가짜 응답]" : "[실제 수집 모드]";
  const statusEntries = Object.entries(report.statusCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, count]) => `${code}:${count}`)
    .join(", ");
  const emptyPct = (report.answers.emptyAnswerRatio * 100).toFixed(1);
  const mismatchCount = report.schemaMismatches.length;

  let nextStep = "집계 JSON 파일을 개발 작업에 전달하고 T7(주말 코스 공급원) 결정을 진행하세요.";
  if (report.runInfo.stoppedEarly) {
    if (
      report.runInfo.stopReason === "run_cap" ||
      report.runInfo.stopReason === "rate_limited_429" ||
      report.runInfo.stopReason === "rate_limit_header_exhausted" ||
      report.runInfo.stopReason === "daily_quota_exhausted" ||
      report.runInfo.stopReason === "monthly_quota_exhausted"
    ) {
      nextStep = `한도 조건(${report.runInfo.stopReason})으로 안전 중단했습니다. 한도 초기화 뒤 같은 명령을 다시 실행하면 이어서 받습니다.`;
    } else if (report.runInfo.stopReason === "redirect_blocked") {
      nextStep = "다른 주소로 이동하는 응답을 차단했습니다. GenRank 공식 API 주소 변경 여부를 먼저 확인하세요.";
    } else {
      nextStep = `중단 사유(${report.runInfo.stopReason})를 확인한 뒤 같은 명령을 다시 실행하면 이어서 받습니다.`;
    }
  } else if (report.isFakeData) {
    nextStep = "시험 모드 검증이 끝났습니다. 실제 수집은 대화형 터미널에서 --test 없이 한 줄 명령으로 실행하세요.";
  }

  const ambiguousNote =
    report.summary.zeroWithAmbiguousCount > 0
      ? ` (동명 단서 미확인 보류 ${report.summary.zeroWithAmbiguousCount}곳 포함)`
      : "";
  const lines = [
    `${modeLabel} 수집 요약 (${REQUIRED_ATTRIBUTION})`,
    `- 받은 건수: 이번 실행 ${report.runInfo.requestsThisRun}건 / 누적 ${report.runInfo.totalRequestsCumulative}건${statusEntries ? ` (상태 코드: ${statusEntries})` : ""}`,
    `- 조사 범위: 질문 ${report.questions.sampledCount}/${report.questions.activeTotal}개 · 기간 ${report.period.displayRange} · 빈 답변 비율 ${emptyPct}%`,
    `- 언급 0회 시군구 수: ${report.summary.zeroMentionSigunguCount}곳 / 전체 ${report.summary.totalSigungu}곳${ambiguousNote}`,
    `- 스키마 차이 기록: ${mismatchCount}개 엔드포인트`,
    `- 저장 위치: ${aggregatePath}`,
    `- 다음에 할 일: ${nextStep}`,
  ];
  return lines.join("\n");
}

/**
 * 한도 헤더를 상태 객체에 반영하고, 남은 한도가 0이면 중단 사유를 반환한다.
 * @param {ReturnType<typeof createInitialState>} state
 * @param {ReturnType<typeof import("./genrank-http.mjs").parseLimitHeaders>} h
 */
function applyLimitHeaders(state, h) {
  if (h.rateLimitLimit !== null) state.limits.rateLimitLimit = h.rateLimitLimit;
  if (h.rateLimitRemaining !== null) state.limits.rateLimitRemaining = h.rateLimitRemaining;
  if (h.rateLimitReset !== null) state.limits.rateLimitReset = h.rateLimitReset;
  if (h.quotaLimit !== null) state.limits.quotaLimit = h.quotaLimit;
  if (h.quotaRemaining !== null) state.limits.quotaRemaining = h.quotaRemaining;
  if (h.quotaMonthLimit !== null) state.limits.quotaMonthLimit = h.quotaMonthLimit;
  if (h.quotaMonthRemaining !== null) state.limits.quotaMonthRemaining = h.quotaMonthRemaining;
  if (h.retryAfterSeconds !== null) state.limits.lastRetryAfter = h.retryAfterSeconds;
  if (h.isStale) state.limits.sawStaleHeader = true;

  if (h.quotaRemaining === 0) return "daily_quota_exhausted";
  if (h.quotaMonthRemaining === 0) return "monthly_quota_exhausted";
  if (h.rateLimitRemaining === 0) return "rate_limit_header_exhausted";
  return null;
}

/**
 * T1~T7 수집·집계 실행 메인 함수.
 * @param {{
 *   mode: "live" | "test",
 *   apiKey: string,
 *   outputDir: string,
 *   fresh?: boolean,
 *   maxPerMinute?: number,
 *   maxPerRun?: number,
 *   fetchImpl?: typeof fetch,
 *   nowFn?: () => number,
 *   sleepFn?: (ms: number) => Promise<void>,
 *   onProgress?: (msg: string) => void,
 *   waitOnMinuteLimit?: boolean,
 *   categoryFilter?: RegExp | null,
 *   rawCacheDir?: string | null,
 * }} options
 */
export async function runCollector(options) {
  const {
    mode,
    apiKey,
    outputDir,
    fresh = false,
    maxPerMinute = HARD_MAX_PER_MINUTE,
    maxPerRun = HARD_MAX_PER_RUN,
    fetchImpl = globalThis.fetch,
    nowFn,
    sleepFn,
    onProgress = () => {},
    waitOnMinuteLimit = false,
    categoryFilter = null,
    rawCacheDir = null,
  } = options;
  const pause = sleepFn ?? ((/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let waitUntilMs = 0;

  const statePath = path.join(outputDir, STATE_FILENAME);
  const aggregatePath = path.join(outputDir, AGGREGATE_FILENAME);

  const budget = new RequestBudget({ maxPerMinute, maxPerRun, nowFn, sleepFn });
  const loaded = !fresh ? readStateIfExists(statePath) : null;
  const state =
    loaded && loaded.mode === mode ? loaded : createInitialState(mode);

  let stoppedEarly = false;
  /** @type {string | null} */
  let stopReason = null;

  const saveCheckpoint = () => {
    state.updatedAt = new Date().toISOString();
    writeJsonAtomic(statePath, state, apiKey);
  };

  /**
   * 예산 확인·속도 제한 대기 후 안전 GET 호출을 수행한다.
   * @param {keyof typeof state.stepResults} step
   * @param {string} url
   * @param {string | null} [ifNoneMatch]
   */
  const doRequest = async (step, url, ifNoneMatch = null, attempt = 0) => {
    if (!budget.canRequestMore()) {
      stoppedEarly = true;
      stopReason = "run_cap";
      return null;
    }
    if (waitUntilMs > 0) {
      const waitMs = Math.min(MINUTE_WAIT_MAX_MS, Math.max(0, waitUntilMs - Date.now()));
      waitUntilMs = 0;
      if (waitMs > 0) {
        onProgress(`분당 한도 대기 ${Math.ceil(waitMs / 1000)}초 (창을 닫지 마세요)`);
        await pause(waitMs);
      }
    }
    await budget.waitForSlot();

    const result = await secureGenrankGet({
      url,
      apiKey,
      ifNoneMatch,
      fetchImpl,
    });

    state.totalRequestsCumulative += 1;
    state.stepResults[step].requests += 1;
    state.statusCounts[result.statusKey] = (state.statusCounts[result.statusKey] ?? 0) + 1;
    state.totalLatencyMs += result.latencyMs;
    state.latencySamples += 1;

    const headerStop = applyLimitHeaders(state, result.headers);
    // 분당 한도 429 는 Retry-After 만큼 기다렸다가 같은 요청을 다시 보낸다(최대 3회).
    // 하루·월 한도가 남아 있을 때만이며, 안내된 대기가 2분을 넘으면 멈춘다.
    const retryAfter = result.headers.retryAfterSeconds ?? 60;
    if (
      waitOnMinuteLimit &&
      result.status === 429 &&
      attempt < 3 &&
      retryAfter <= 120 &&
      result.headers.quotaRemaining !== 0 &&
      result.headers.quotaMonthRemaining !== 0
    ) {
      onProgress(`분당 한도 대기 ${retryAfter + 2}초 (창을 닫지 마세요)`);
      await pause((retryAfter + 2) * 1000);
      return doRequest(step, url, ifNoneMatch, attempt + 1);
    }
    if (!result.ok) {
      stoppedEarly = true;
      stopReason = result.stopReason ?? "request_stopped";
      state.stepResults[step].notes = redactSecret(result.errorNote ?? stopReason, apiKey);
      saveCheckpoint();
      return null;
    }

    if (rawCacheDir && result.payload) {
      const u = new URL(url);
      const name = `${step}_${String(state.totalRequestsCumulative).padStart(4, "0")}_${u.pathname.replace(/^\/api\/v2\//, "").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 80)}.json`;
      writeJsonAtomic(
        path.join(rawCacheDir, name),
        { path: u.pathname, query: Object.fromEntries(u.searchParams), receivedAt: new Date().toISOString(), payload: result.payload },
        apiKey,
      );
    }

    if (headerStop === "rate_limit_header_exhausted" && waitOnMinuteLimit) {
      const resetSec = Number(result.headers.rateLimitReset);
      waitUntilMs =
        Number.isFinite(resetSec) && resetSec > 1_000_000_000
          ? resetSec * 1000 + 1500
          : Date.now() + 61_000;
    } else if (headerStop) {
      // 이 호출 자체의 결과는 먼저 반영할 수 있도록 반환하되 중단 표시를 예약한다.
      stoppedEarly = true;
      stopReason = headerStop;
    }
    return result;
  };

  // 이미 이전 실행에서 한도 헤더가 0이면 새 요청 없이 중단 안내
  const shouldStopAfterStep = () => stoppedEarly;

  try {
    // ── T1: 인증·한도·모델·방법론 ────────────────────────────────
    const t1Tasks = [
      {
        key: "runs_regional",
        url: buildGenrankUrl("/runs", { language: "ko", scope: "regional", weeks: 4 }),
        schema: "runs",
      },
      {
        key: "runs_national",
        url: buildGenrankUrl("/runs", { language: "ko", scope: "national", weeks: 4 }),
        schema: "runs",
      },
      {
        key: "models",
        url: buildGenrankUrl("/models", { language: "ko", scope: "national" }),
        schema: "models",
      },
      {
        key: "methodology",
        url: buildGenrankUrl("/methodology", { language: "ko" }),
        schema: "methodology",
      },
    ];

    if (state.stepResults.T1.status !== "completed") {
      state.stepResults.T1.status = "in_progress";
      onProgress("T1 실행: 인증·한도·모델·방법론 확인");
      for (const task of t1Tasks) {
        if (state.checkpoints.t1DoneKeys.includes(task.key)) continue;
        if (shouldStopAfterStep()) break;
        const res = await doRequest("T1", task.url);
        if (!res) break;

        state.schemaMismatches = mergeSchemaMismatch(
          state.schemaMismatches,
          inspectSchemaMismatch(task.schema, res.payload),
        );

        if (task.key === "runs_regional") {
          const w = findLatestCompletedWeek(res.payload);
          if (w) {
            state.latestCompletedWeeks.regional = w;
            if (!state.observedWeeks.includes(w)) state.observedWeeks.push(w);
          }
        } else if (task.key === "runs_national") {
          const w = findLatestCompletedWeek(res.payload);
          if (w) {
            state.latestCompletedWeeks.national = w;
            if (!state.observedWeeks.includes(w)) state.observedWeeks.push(w);
          }
        } else if (task.key === "models") {
          const models =
            res.payload &&
            typeof res.payload === "object" &&
            Array.isArray(/** @type {any} */ (res.payload).models)
              ? /** @type {Array<Record<string, any>>} */ (/** @type {any} */ (res.payload).models)
              : [];
          state.models = models
            .filter((m) => m && typeof m === "object")
            .map((m) => ({
              modelId: typeof m.model_id === "string" ? m.model_id : "unknown",
              name: typeof m.name === "string" ? m.name : "unknown",
              weight: typeof m.weight === "number" ? m.weight : null,
              collection: typeof m.collection === "string" ? m.collection : null,
            }));
        } else if (task.key === "methodology") {
          const current =
            res.payload &&
            typeof res.payload === "object" &&
            /** @type {any} */ (res.payload).current &&
            typeof /** @type {any} */ (res.payload).current === "object"
              ? /** @type {Record<string, any>} */ (/** @type {any} */ (res.payload).current)
              : null;
          if (current) {
            if (typeof current.version === "string" || typeof current.version === "number") {
              state.methodology.version = String(current.version);
            }
            if (typeof current.effective_from === "string") {
              state.methodology.effectiveFrom = current.effective_from;
            }
          }
        }

        state.checkpoints.t1DoneKeys.push(task.key);
        saveCheckpoint();
      }
      if (state.checkpoints.t1DoneKeys.length === t1Tasks.length) {
        state.stepResults.T1.status = "completed";
        state.stepResults.T1.notes = `모델 ${state.models.length}종, 방법론 ${state.methodology.version ?? "확인 안 됨"}`;
        saveCheckpoint();
      }
    }

    // ── T2: 지역 목록 확인 ──────────────────────────────────────
    if (!shouldStopAfterStep() && !state.checkpoints.t2Done) {
      state.stepResults.T2.status = "in_progress";
      onProgress("T2 실행: 지역 목록 확인 (/regions)");
      const res = await doRequest("T2", buildGenrankUrl("/regions", { language: "ko" }));
      if (res) {
        state.schemaMismatches = mergeSchemaMismatch(
          state.schemaMismatches,
          inspectSchemaMismatch("regions", res.payload),
        );
        const extracted = buildSigunguCatalog(res.payload);
        state.totalRegionsRaw = extracted.totalRegionsRaw;
        state.sigunguList = extracted.sigunguList;
        state.adminReorgCheck = extracted.adminReorgCheck;
        state.checkpoints.t2Done = true;
        state.stepResults.T2.status = "completed";
        state.stepResults.T2.notes = `전체 지역 ${extracted.totalRegionsRaw}건 중 시군구 ${extracted.sigunguList.length}곳`;
        saveCheckpoint();
      }
    }

    // ── T3: 여행 카테고리·질문 탐색 ─────────────────────────────
    if (!shouldStopAfterStep() && state.stepResults.T3.status !== "completed") {
      state.stepResults.T3.status = "in_progress";
      onProgress("T3 실행: 여행·나들이 카테고리 및 질문 탐색");

      for (const kw of CATEGORY_KEYWORDS) {
        if (state.checkpoints.t3DoneKeywords.includes(kw)) continue;
        if (shouldStopAfterStep()) break;
        const res = await doRequest(
          "T3",
          buildGenrankUrl("/categories", { language: "ko", q: kw, limit: 50, offset: 0 }),
        );
        if (!res) break;

        state.schemaMismatches = mergeSchemaMismatch(
          state.schemaMismatches,
          inspectSchemaMismatch("categories", res.payload),
        );

        const cats =
          res.payload &&
          typeof res.payload === "object" &&
          Array.isArray(/** @type {any} */ (res.payload).categories)
            ? /** @type {Array<Record<string, any>>} */ (/** @type {any} */ (res.payload).categories)
            : [];
        for (const c of cats) {
          if (!c || typeof c !== "object" || typeof c.key !== "string" || !c.key) continue;
          if (!state.checkpoints.t3Categories.some((item) => item.key === c.key)) {
            state.checkpoints.t3Categories.push({
              key: c.key,
              questions: typeof c.questions === "number" ? c.questions : 0,
            });
            state.checkpoints.t3CategoryOffsets[c.key] = { nextOffset: 0, done: false };
          }
        }
        state.questions.discoveredCategories = state.checkpoints.t3Categories.length;
        state.checkpoints.t3DoneKeywords.push(kw);
        saveCheckpoint();
      }

      if (state.checkpoints.t3DoneKeywords.length === CATEGORY_KEYWORDS.length) {
        const seenSlugs = new Set(state.checkpoints.t3QuestionSlugs.map((q) => q.slug));
        if (categoryFilter) {
          for (const cat of state.checkpoints.t3Categories) {
            if (!categoryFilter.test(cat.key)) {
              state.checkpoints.t3CategoryOffsets[cat.key] = { nextOffset: 0, done: true };
            }
          }
        }
        const sortedCategories = [...state.checkpoints.t3Categories].sort((a, b) =>
          a.key.localeCompare(b.key),
        );

        for (const cat of sortedCategories) {
          const offsetState =
            state.checkpoints.t3CategoryOffsets[cat.key] ?? { nextOffset: 0, done: false };
          while (!offsetState.done && !shouldStopAfterStep()) {
            if (state.checkpoints.t3QuestionSlugs.length >= MAX_DISCOVERED_QUESTIONS) {
              offsetState.done = true;
              state.checkpoints.t3CategoryOffsets[cat.key] = offsetState;
              break;
            }
            const res = await doRequest(
              "T3",
              buildGenrankUrl(`/categories/${encodeURIComponent(cat.key)}/questions`, {
                language: "ko",
                limit: QUESTIONS_PAGE_LIMIT,
                offset: offsetState.nextOffset,
              }),
            );
            if (!res) break;

            state.schemaMismatches = mergeSchemaMismatch(
              state.schemaMismatches,
              inspectSchemaMismatch("category_questions", res.payload),
            );

            const payloadObj =
              res.payload && typeof res.payload === "object"
                ? /** @type {Record<string, any>} */ (res.payload)
                : {};
            const qs = Array.isArray(payloadObj.questions) ? payloadObj.questions : [];
            const total = typeof payloadObj.total === "number" ? payloadObj.total : qs.length;

            for (const q of qs) {
              if (!q || typeof q !== "object") continue;
              state.questions.totalDiscovered += 1;
              const isActive = q.status === undefined || q.status === "active";
              if (!isActive) continue;
              if (typeof q.slug !== "string" || !q.slug || seenSlugs.has(q.slug)) continue;
              if (state.checkpoints.t3QuestionSlugs.length >= MAX_DISCOVERED_QUESTIONS) break;
              seenSlugs.add(q.slug);
              const scope =
                q.region_id === null || q.region_id === undefined ? "national" : "regional";
              state.checkpoints.t3QuestionSlugs.push({ slug: q.slug, scope });
              if (scope === "national") state.questions.nationalCount += 1;
              else state.questions.regionalCount += 1;
            }
            state.questions.activeTotal = state.checkpoints.t3QuestionSlugs.length;

            offsetState.nextOffset += QUESTIONS_PAGE_LIMIT;
            if (qs.length < QUESTIONS_PAGE_LIMIT || offsetState.nextOffset >= total) {
              offsetState.done = true;
            }
            state.checkpoints.t3CategoryOffsets[cat.key] = offsetState;
            saveCheckpoint();
          }
          if (shouldStopAfterStep()) break;
        }

        const allCatsDone = sortedCategories.every(
          (cat) => state.checkpoints.t3CategoryOffsets[cat.key]?.done,
        );
        if (allCatsDone) {
          if (!state.checkpoints.t3Sorted) {
            state.checkpoints.t3QuestionSlugs.sort((a, b) => {
              if (a.scope !== b.scope) return a.scope === "national" ? -1 : 1;
              return a.slug.localeCompare(b.slug);
            });
            state.checkpoints.t3Sorted = true;
          }
          state.stepResults.T3.status = "completed";
          state.stepResults.T3.notes = `카테고리 ${state.questions.discoveredCategories}개, 활성 질문 ${state.questions.activeTotal}개 (전국 ${state.questions.nationalCount}, 지역 ${state.questions.regionalCount})`;
          saveCheckpoint();
        }
      }
    }

    // ── T4: 답변 구조 샘플링 및 시군구 언급 집계(원문 미저장) ─────
    if (
      !shouldStopAfterStep() &&
      state.stepResults.T3.status === "completed" &&
      state.stepResults.T4.status !== "completed"
    ) {
      state.stepResults.T4.status = "in_progress";
      onProgress("T4 실행: 답변 일괄 수집 및 시군구 언급 집계 (원문 폐기)");
      const slugs = state.checkpoints.t3QuestionSlugs.map((q) => q.slug);
      const totalBatches = Math.ceil(slugs.length / RESULTS_BATCH_SIZE);

      if (totalBatches === 0) {
        state.stepResults.T4.status = "skipped";
        state.stepResults.T4.notes = "탐색된 활성 질문이 없어 T4를 건너뛰었습니다.";
        saveCheckpoint();
      } else {
        const index = buildMatcherIndex(state.sigunguList);
        const rowBySlug = new Map(state.sigunguList.map((row) => [row.slug, row]));

        while (state.checkpoints.t4DoneBatchIndex < totalBatches && !shouldStopAfterStep()) {
          const batchIdx = state.checkpoints.t4DoneBatchIndex;
          const batchSlugs = slugs.slice(
            batchIdx * RESULTS_BATCH_SIZE,
            (batchIdx + 1) * RESULTS_BATCH_SIZE,
          );
          // 결과 조회는 질문 수만큼 하루 한도를 쓴다. 모자라면 보내지 않고 다음 날 이어 받는다.
          if (
            state.limits.quotaRemaining !== null &&
            state.limits.quotaRemaining < batchSlugs.length &&
            waitOnMinuteLimit &&
            budget.requestsThisRun > 0 // 이번 실행에서 갱신된 값일 때만 믿는다
          ) {
            stoppedEarly = true;
            stopReason = "daily_quota_exhausted";
            break;
          }
          const res = await doRequest(
            "T4",
            buildGenrankUrl("/questions/results", {
              slugs: batchSlugs.join(","),
              language: "ko",
            }),
          );
          if (!res) break;

          state.schemaMismatches = mergeSchemaMismatch(
            state.schemaMismatches,
            inspectSchemaMismatch("questions_results_bulk", res.payload),
          );

          const results =
            res.payload &&
            typeof res.payload === "object" &&
            Array.isArray(/** @type {any} */ (res.payload).results)
              ? /** @type {Array<Record<string, any>>} */ (/** @type {any} */ (res.payload).results)
              : [];

          for (const item of results) {
            if (!item || typeof item !== "object") continue;
            if (typeof item.week_start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.week_start)) {
              if (!state.observedWeeks.includes(item.week_start)) {
                state.observedWeeks.push(item.week_start);
              }
            }
            const responses = Array.isArray(item.responses) ? item.responses : [];
            for (const resp of responses) {
              if (!resp || typeof resp !== "object") continue;
              state.answers.totalResponses += 1;
              if (resp.status === "ok") {
                state.answers.validCount += 1;
                const { matchedSlugs, ambiguousSlugs } = detectSigunguMentionsInResponse(resp, index);
                for (const mSlug of matchedSlugs) {
                  const row = rowBySlug.get(mSlug);
                  if (row) row.mentionCount += 1;
                }
                for (const aSlug of ambiguousSlugs) {
                  const row = rowBySlug.get(aSlug);
                  if (row) row.ambiguousCount += 1;
                }
              } else if (resp.status === "empty") {
                state.answers.emptyCount += 1;
              } else if (resp.status === "failed") {
                state.answers.failedCount += 1;
              } else {
                state.answers.otherStatusCount += 1;
              }
            }
            state.questions.sampledCount += 1;
          }

          state.checkpoints.t4DoneBatchIndex = batchIdx + 1;
          saveCheckpoint();
        }

        if (state.checkpoints.t4DoneBatchIndex >= totalBatches) {
          state.stepResults.T4.status = "completed";
          state.stepResults.T4.notes = `질문 ${state.questions.sampledCount}개 집계, 응답 ${state.answers.totalResponses}건 (빈 답변 ${state.answers.emptyCount}건)`;
          saveCheckpoint();
        }
      }
    }

    // ── T5: 과거 주 단건 & ETag 304 확인 ─────────────────────────
    if (
      !shouldStopAfterStep() &&
      (state.stepResults.T4.status === "completed" || state.stepResults.T4.status === "skipped") &&
      state.stepResults.T5.status !== "completed" &&
      state.stepResults.T5.status !== "skipped"
    ) {
      const sampleSlug =
        state.checkpoints.t5.slug ?? state.checkpoints.t3QuestionSlugs[0]?.slug ?? null;
      const baseWeek =
        state.latestCompletedWeeks.national ??
        state.latestCompletedWeeks.regional ??
        state.observedWeeks[0] ??
        null;
      const prevWeek =
        state.checkpoints.t5.weekStart ?? (baseWeek ? shiftDateDays(baseWeek, -7) : null);

      if (!sampleSlug || !prevWeek) {
        state.checkpoints.t5.firstDone = true;
        state.checkpoints.t5.etagCheckDone = true;
        state.stepResults.T5.status = "skipped";
        state.stepResults.T5.notes = "과거 주 확인용 질문 슬러그 또는 기준 주차가 없어 건너뛰었습니다.";
        saveCheckpoint();
      } else {
        state.checkpoints.t5.slug = sampleSlug;
        state.checkpoints.t5.weekStart = prevWeek;
        state.stepResults.T5.status = "in_progress";
        onProgress("T5 실행: 과거 주 단건 및 ETag 304 확인");
        const t5Url = buildGenrankUrl(`/questions/${encodeURIComponent(sampleSlug)}/results`, {
          language: "ko",
          week: prevWeek,
        });

        if (!state.checkpoints.t5.firstDone) {
          const res = await doRequest("T5", t5Url);
          if (res) {
            state.schemaMismatches = mergeSchemaMismatch(
              state.schemaMismatches,
              inspectSchemaMismatch("question_results_single", res.payload),
            );
            state.checkpoints.t5.firstDone = true;
            state.checkpoints.t5.etag = res.headers.etag;
            if (!res.headers.etag) {
              state.checkpoints.t5.etagCheckDone = true;
              state.checkpoints.t5.etagSupported304 = false;
            }
            saveCheckpoint();
          }
        }

        if (
          !shouldStopAfterStep() &&
          state.checkpoints.t5.firstDone &&
          !state.checkpoints.t5.etagCheckDone &&
          state.checkpoints.t5.etag
        ) {
          const res2 = await doRequest("T5", t5Url, state.checkpoints.t5.etag);
          if (res2) {
            state.checkpoints.t5.etagSupported304 = res2.status === 304;
            state.checkpoints.t5.etagCheckDone = true;
            state.checkpoints.t5.etag = null;
            saveCheckpoint();
          }
        }

        if (state.checkpoints.t5.firstDone && state.checkpoints.t5.etagCheckDone) {
          state.stepResults.T5.status = "completed";
          state.stepResults.T5.notes = `과거 주(${prevWeek}) 확인 완료, ETag 304=${state.checkpoints.t5.etagSupported304 ? "지원" : "미지원/미확인"}`;
          saveCheckpoint();
        }
      }
    }

    // ── T6: updated_since 쿼터 차감 확인 ─────────────────────────
    if (
      !shouldStopAfterStep() &&
      (state.stepResults.T5.status === "completed" || state.stepResults.T5.status === "skipped") &&
      !state.checkpoints.t6Done
    ) {
      const sampleSlug = state.checkpoints.t3QuestionSlugs[0]?.slug ?? null;
      if (!sampleSlug) {
        state.checkpoints.t6Done = true;
        state.stepResults.T6.status = "skipped";
        state.stepResults.T6.notes = "확인할 질문 슬러그가 없어 건너뛰었습니다.";
        saveCheckpoint();
      } else {
        state.stepResults.T6.status = "in_progress";
        onProgress("T6 실행: updated_since 및 unchanged[] 쿼터 차감 확인");
        const quotaBefore = state.limits.quotaRemaining;
        const res = await doRequest(
          "T6",
          buildGenrankUrl("/questions/results", {
            slugs: sampleSlug,
            language: "ko",
            updated_since: "2099-01-01T00:00:00Z",
          }),
        );
        if (res) {
          state.schemaMismatches = mergeSchemaMismatch(
            state.schemaMismatches,
            inspectSchemaMismatch("questions_results_bulk", res.payload),
          );
          const unchanged =
            res.payload &&
            typeof res.payload === "object" &&
            Array.isArray(/** @type {any} */ (res.payload).unchanged)
              ? /** @type {any} */ (res.payload).unchanged.length
              : null;
          const quotaAfter = res.headers.quotaRemaining;
          const deducted =
            quotaBefore !== null && quotaAfter !== null ? quotaBefore - quotaAfter : null;

          state.checkpoints.t6.unchangedCount = unchanged;
          state.checkpoints.t6.quotaDeductedOnUnchanged = deducted;
          state.checkpoints.t6Done = true;
          state.stepResults.T6.status = "completed";
          state.stepResults.T6.notes = `unchanged=${unchanged ?? "확인 안 됨"}, 쿼터 차감=${deducted ?? "확인 안 됨"}`;
          saveCheckpoint();
        }
      }
    }

    // ── T7: 주말 코스 데이터 결정 기록(외부 API 호출 0건) ─────────
    if (
      (state.stepResults.T6.status === "completed" || state.stepResults.T6.status === "skipped") &&
      !state.checkpoints.t7Done
    ) {
      onProgress("T7 정리: 주말 코스 데이터 결정 상태 기록 (호출 0건)");
      const recommendedStrategy =
        state.questions.nationalCount >= 50
          ? "hybrid_C"
          : state.questions.activeTotal > 0
            ? "expand_or_hybrid_review"
            : "regions_A";
      state.checkpoints.t7Done = true;
      state.stepResults.T7.status = "completed";
      state.stepResults.T7.decisionStatus = "pending_owner_decision";
      state.stepResults.T7.recommendedStrategy = recommendedStrategy;
      state.stepResults.T7.notes =
        "편집 큐레이션 vs KorService2(15101578) 선택 대기 (외부 호출 0건)";
      saveCheckpoint();
    }
  } finally {
    // 남은 작업이 모두 끝났으면 마지막 호출의 잔여 0 헤더 때문에 불필요하게 중단 표기하지 않는다.
    if (stoppedEarly && countPendingTasks(state) === 0) {
      stoppedEarly = false;
      stopReason = null;
    }
    saveCheckpoint();
  }

  const report = buildAggregateReport(state, {
    requestsThisRun: budget.requestsThisRun,
    stoppedEarly,
    stopReason,
    maxPerMinute: budget.maxPerMinute,
    maxPerRun: budget.maxPerRun,
  });
  writeJsonAtomic(aggregatePath, report, apiKey);

  return {
    report,
    statePath,
    aggregatePath,
    summaryText: formatKoreanSummary(report, aggregatePath),
  };
}
