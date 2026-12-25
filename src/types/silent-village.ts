/**
 * 「말 없는 마을」 화면 JSON 계약
 * 프론트엔드는 GenRank 원본 응답에 직접 의존하지 않고 아래 정규화 타입만 소비한다.
 */

/** 데이터 공급 모드 — sample이면 UI·카드·OG에서 '예시 데이터' 배지를 강제 노출 */
export type DataMode = "sample" | "live";

/** 시군구 언급 상태 5종 (no_question·insufficient_data는 silent 합산 금지) */
export type MentionStatus =
  | "silent"
  | "landmark_only"
  | "low"
  | "active"
  | "no_question"
  | "insufficient_data";

export type AdminType = "si" | "gun" | "gu" | "admin_city";

export type CourseSource = "sample" | "editorial" | "tourapi";

export interface PeriodInfo {
  fromWeekStart: string;
  toWeekStart: string;
  displayRange: string;
  weeksCount: number;
}

export interface ModelSummary {
  modelId: string;
  name: string;
  weight: number | null;
  collection: "api" | "serp" | "sample" | null;
}

export interface AdminKindSummary {
  total: number;
  silent: number;
  landmarkOnly?: number;
  low: number;
  active: number;
  insufficientData: number;
}

export interface CoverageSummary {
  totalSigungu: number;
  askedQuestionsTotal: number;
  validAnswersTotal: number;
  totalExpectedAnswers: number;
  countsByStatus: Record<MentionStatus, number>;
  minValidQuestions: number;
  lowMaxMentions: number | null;
  domesticQuestionsTotal?: number;
  overseasQuestionsTotal?: number;
  domesticValidAnswersTotal?: number;
  sigunSummary?: AdminKindSummary;
  guSummary?: AdminKindSummary;
}

export interface SigunguTile {
  slug: string;
  nameKo: string;
  shortLabel: string;
  sidoCode: string;
  sidoName: string;
  adminType: AdminType;
  grid: { col: number; row: number };
  status: MentionStatus;
  /** no_question·insufficient_data일 때는 반드시 null (0으로 표시 금지) */
  mentionCount: number | null;
  askedQuestionsCount: number;
  validAnswersCount: number;
  expectedAnswersCount: number;
  genrankRegionSlug: string | null;
  genrankPublished: boolean | null;
  caveatCodes: string[];
  ambiguousCount?: number;
  mentionedQuestionsCount?: number;
  domesticMentionCount?: number;
  domesticAskedQuestionsCount?: number;
  landmarkMentionCount?: number;
  matchedLandmarks?: string[];
  sharedGeoNames?: string[];
  sharedGeoCount?: number;
}

export interface ModelMentionRow {
  modelId: string;
  modelName: string;
  mentionCount: number | null;
  validAnswersCount: number;
  expectedAnswersCount: number;
}

export interface SampledQuestionRow {
  slug: string;
  text: string;
  scope: "national" | "regional" | "sample" | "domestic" | "overseas_world";
  weekStart: string;
  mentionedModelsCount: number | null;
  validModelsCount: number;
  sourceUrl: string | null;
}

export interface ExternalSearchLink {
  label: string;
  provider: "visitkorea" | "kakaomap" | "naver";
  url: string;
  note?: string;
}

export interface QuestionListItem {
  slug: string;
  text: string;
  classification: "domestic" | "overseas_world";
  explicitScope: "domestic" | "unspecified" | "overseas_world";
  categoryKeys: string[];
}

export interface WeekendCourseStop {
  order: number;
  dayLabel: string;
  timeHint: string;
  title: string;
  stayMinutes: number | null;
  note: string;
  externalMapQuery: string | null;
}

export interface WeekendCourse {
  courseId: string;
  title: string;
  durationLabel: string;
  source: CourseSource;
  sourceLabel: string;
  summary: string;
  stops: WeekendCourseStop[];
  verificationNotice: string;
}

export interface SigunguDetail extends SigunguTile {
  headlineSummary: string;
  modelBreakdown: ModelMentionRow[];
  sampledQuestions: SampledQuestionRow[];
  weekendCourse: WeekendCourse | null;
  externalSearchLinks?: ExternalSearchLink[];
  neighborSlugs: string[];
  citedDomainsTop?: Array<{
    domain: string;
    type: string | null;
    answersCount: number;
  }>;
  caveats: string[];
}

export interface DataExplanationPayload {
  sources: Array<{
    name: string;
    url: string;
    licenseNote: string;
    updatedCycle: string;
  }>;
  adminReorgNotice: string;
  limitations: string[];
  aiUsageDisclosure: Array<{
    tool: string;
    scope: string;
    humanReview: string;
  }>;
  correctionContact: string;
}

export interface DatasetEnvelope {
  schemaVersion: "1.0.0";
  dataMode: DataMode;
  isSample: boolean;
  displayBadge: "예시 데이터" | null;
  isStale: boolean;
  attribution: "출처: GenRank.com";
  disclaimer: string;
  generatedAt: string;
  methodologyVersion: string | null;
  collectionStrategy:
    | "sample"
    | "regional_regions"
    | "national_travel_questions"
    | "hybrid";
  period: PeriodInfo;
  models: ModelSummary[];
  coverage: CoverageSummary;
  tiles: SigunguTile[];
  detailsBySlug: Record<string, SigunguDetail>;
  questionList?: QuestionListItem[];
  explanation: DataExplanationPayload;
}

export interface UnconfirmedAdminRegion {
  name: string;
  status: "확인 안 됨";
  reason: string;
}

export interface GridMetadata {
  schemaVersion: "1.0.0";
  kind: "sample_virtual_grid" | "national_sigungu_grid";
  title: string;
  source: string;
  asOf: string;
  isRealCoordinate: boolean;
  dimensions: {
    cols: number;
    rows: number;
  };
  coordinateNote: string;
  unconfirmedAdminRegions: UnconfirmedAdminRegion[];
  slotLabels: Array<{
    col: number;
    row: number;
    hint: string;
  }>;
}

/** 허용 정렬 키 — 인기순·품질순·추천순 금지 */
export type AllowedSortKey = "name_asc" | "mentions_asc" | "mentions_desc";

/** 데이터 공급 어댑터 인터페이스 */
export interface DatasetSourceAdapter {
  readonly mode: DataMode;
  loadDataset(): DatasetEnvelope;
  loadGridMetadata(): GridMetadata;
}
