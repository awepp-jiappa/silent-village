import type { MissingFieldEntry, UnexpectedFieldEntry } from "./genrank-schema.mjs";

export const CATEGORY_KEYWORDS: string[];
export const RESULTS_BATCH_SIZE: number;
export const QUESTIONS_PAGE_LIMIT: number;

export interface AggregateReport {
  schemaVersion: "1.0.0";
  mode: "live" | "test";
  isFakeData: boolean;
  generatedAt: string;
  source: string;
  attribution: string;
  runInfo: {
    requestsThisRun: number;
    totalRequestsCumulative: number;
    stoppedEarly: boolean;
    stopReason: string | null;
    rateLimitPerMinuteCap: number;
    maxRequestsPerRunCap: number;
    completedSteps: string[];
    pendingTasksCount: number;
  };
  limits: {
    rateLimitLimit: number | null;
    rateLimitRemaining: number | null;
    rateLimitReset: string | null;
    quotaLimit: number | null;
    quotaRemaining: number | null;
    quotaMonthLimit: number | null;
    quotaMonthRemaining: number | null;
    lastRetryAfter: number | null;
    sawStaleHeader: boolean;
  };
  methodology: {
    version: string | null;
    effectiveFrom: string | null;
  };
  latestCompletedWeeks: {
    regional: string | null;
    national: string | null;
  };
  models: Array<{
    modelId: string;
    name: string;
    weight: number | null;
    collection: string | null;
  }>;
  period: {
    fromWeekStart: string | null;
    toWeekStart: string | null;
    displayRange: string;
    weeksCount: number;
  };
  questions: {
    discoveredCategories: number;
    totalDiscovered: number;
    activeTotal: number;
    nationalCount: number;
    regionalCount: number;
    sampledCount: number;
    pendingBatchCount: number;
  };
  answers: {
    totalResponses: number;
    validCount: number;
    emptyCount: number;
    failedCount: number;
    otherStatusCount: number;
    emptyAnswerRatio: number;
    failedAnswerRatio: number;
    avgLatencyMs: number;
  };
  statusCounts: Record<string, number>;
  sigunguList: Array<{
    id: string;
    slug: string;
    nameKo: string;
    sidoId: string | null;
    sidoName: string;
    level: string;
    genrankPublished: boolean | null;
    mentionCount: number;
    ambiguousCount: number;
  }>;
  summary: {
    totalSigungu: number;
    zeroMentionSigunguCount: number;
    zeroWithAmbiguousCount: number;
    mentionedSigunguCount: number;
  };
  adminReorgCheck: {
    jeonnamGwangjuDetected: boolean;
    incheonJemulpoDetected: boolean;
    incheonYeongjongDetected: boolean;
    incheonGeomdanDetected: boolean;
  };
  stepResults: Record<
    string,
    {
      status: string;
      requests: number;
      notes: string;
      decisionStatus?: string;
      recommendedStrategy?: string;
    }
  >;
  schemaMismatches: Array<{
    endpoint: string;
    missingFields: MissingFieldEntry[];
    unexpectedFields: UnexpectedFieldEntry[];
  }>;
}

export interface CollectorRunResult {
  report: AggregateReport;
  statePath: string;
  aggregatePath: string;
  summaryText: string;
}

export function runCollector(options: {
  mode: "live" | "test";
  apiKey: string;
  outputDir: string;
  fresh?: boolean;
  maxPerMinute?: number;
  maxPerRun?: number;
  fetchImpl?: typeof fetch;
  nowFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  onProgress?: (msg: string) => void;
}): Promise<CollectorRunResult>;

export function buildAggregateReport(state: unknown, runMeta: unknown): AggregateReport;
export function formatKoreanSummary(report: AggregateReport, aggregatePath: string): string;
