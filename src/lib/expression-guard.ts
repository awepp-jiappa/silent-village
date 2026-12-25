import type {
  DatasetEnvelope,
  MentionStatus,
  PeriodInfo,
  SigunguDetail,
  SigunguTile,
} from "@/types/silent-village";
import { getSidoShortName } from "@/lib/sido";
import { STATUS_META } from "@/lib/status-meta";

/** 공모전 필수 출처 문자열 */
export const REQUIRED_ATTRIBUTION = "출처: GenRank.com" as const;

/** 순위·언급 횟수 오해 방지 표준 문구 */
export const NON_RANK_DISCLAIMER =
  "AI 언급 횟수와 순위는 여행지의 품질·인기·판매 순위가 아닙니다.";

/** 주말 코스 재확인 안내 문구 */
export const COURSE_RECHECK_NOTICE =
  "제안 코스의 운영시간·휴관일·교통편은 방문 전 공식 누리집이나 지도 앱에서 다시 확인하세요.";

/** 표현 금지어 (과장·비방·품질/판매 순위 오인 유발 표현) */
export const FORBIDDEN_EXPRESSIONS: readonly string[] = [
  "AI가 모르는 도시",
  "영원히 추천 못 받는 마을",
  "전국에서 가장 인기 없는 지역",
  "버려진 동네",
  "AI가 무시한 곳",
  "인기 꼴찌",
  "절대 안 나옴",
  "하위권",
  "별로인 여행지",
  "겨우 언급됨",
  "최고 여행지",
  "1등 도시",
  "검증된 명소",
  "판매 1위",
  "인기순",
  "품질순",
  "추천순",
  "GenRank가 누락",
  "GenRank 데이터 오류",
];

/** 스냅샷·UI에 포함되면 안 되는 비밀값 패턴 */
const SECRET_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: "grk_ prefix", regex: /grk_[A-Za-z0-9_-]*/ },
  { label: "Bearer token", regex: /\bBearer\s+/i },
  { label: "serviceKey", regex: /serviceKey/i },
  { label: "Authorization header", regex: /\bAuthorization\b/i },
  { label: "NEXT_PUBLIC_GENRANK", regex: /NEXT_PUBLIC_GENRANK/i },
];

export function formatAdminRegionTitle(
  tile: Pick<SigunguTile, "nameKo" | "sidoName"> & Partial<Pick<SigunguTile, "sidoCode">>,
): string {
  return `${tile.nameKo} (${getSidoShortName(tile)})`;
}

/** 상태·언급 횟수 라벨 (no_question·insufficient_data에 절대 '0회'를 출력하지 않음) */
export function formatStatusLabel(
  status: MentionStatus,
  mentionCount: number | null,
  landmarkMentionCount?: number | null,
): string {
  if (status === "no_question") {
    return "조사 질문 없음";
  }
  if (status === "insufficient_data") {
    return "판정 보류";
  }
  if (status === "silent") {
    return "조용한 마을 (이름 0회)";
  }
  if (status === "landmark_only") {
    if (typeof landmarkMentionCount === "number" && landmarkMentionCount > 0) {
      return `관광지로만 언급 (${landmarkMentionCount}회)`;
    }
    return "관광지로만 언급";
  }
  const safeCount = mentionCount ?? 0;
  return `${STATUS_META[status].fullLabel} (${safeCount}회)`;
}

/** KPI 카드용 간결 수치 표기 */
export function formatMetricMention(
  tile: Pick<SigunguTile, "status" | "mentionCount"> &
    Partial<Pick<SigunguTile, "landmarkMentionCount">>,
): string {
  if (tile.status === "no_question") return "—";
  if (tile.status === "insufficient_data") return "보류";
  if (tile.status === "landmark_only") {
    return typeof tile.landmarkMentionCount === "number" && tile.landmarkMentionCount > 0
      ? `관광지 ${tile.landmarkMentionCount}회`
      : "관광지";
  }
  if (tile.mentionCount === null) return "보류";
  return `${tile.mentionCount}회`;
}

/** 모든 '0회 언급' / 상태 표기에 항상 질문 수·기간·AI 수를 병기하는 문구 생성기 */
export function formatEvidencePhrase(
  tile: Pick<
    SigunguTile,
    | "status"
    | "mentionCount"
    | "askedQuestionsCount"
    | "validAnswersCount"
    | "expectedAnswersCount"
    | "domesticAskedQuestionsCount"
    | "ambiguousCount"
  > &
    Partial<
      Pick<
        SigunguTile,
        "caveatCodes" | "landmarkMentionCount" | "matchedLandmarks" | "sharedGeoNames" | "sharedGeoCount"
      >
    >,
  period: Pick<PeriodInfo, "displayRange">,
  modelCount: number,
  isSample: boolean,
): string {
  const samplePrefix = isSample ? "[예시 데이터] " : "";
  const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;
  const hasDomesticSplit =
    !isSample &&
    typeof tile.domesticAskedQuestionsCount === "number" &&
    tile.domesticAskedQuestionsCount !== tile.askedQuestionsCount;
  const questionLabel = hasDomesticSplit
    ? `국내 질문 ${tile.domesticAskedQuestionsCount}개(전체 ${tile.askedQuestionsCount}개`
    : `조사한 AI 여행 질문 ${tile.askedQuestionsCount}개(`;

  if (tile.status === "no_question") {
    return `${samplePrefix}현재 집계 범위(${period.displayRange})에 해당 지역 대상 질문이 없어 집계하지 않았습니다.`;
  }
  if (tile.status === "insufficient_data") {
    const isSharedGeo =
      tile.caveatCodes?.includes("SHARED_GEO_PENDING") || (tile.sharedGeoCount ?? 0) > 0;
    const isHomonym =
      tile.caveatCodes?.includes("HOMONYM_CHECK_PENDING") || (tile.ambiguousCount ?? 0) > 0;
    const qScope = hasDomesticSplit
      ? `국내 질문 ${tile.domesticAskedQuestionsCount}개(전체 ${tile.askedQuestionsCount}개 · ${period.displayRange})`
      : `조사 질문 ${tile.askedQuestionsCount}개 · ${period.displayRange}`;
    if (isSharedGeo) {
      const sharedNames =
        tile.sharedGeoNames && tile.sharedGeoNames.length > 0
          ? `(${tile.sharedGeoNames.join("·")})`
          : "";
      return `${samplePrefix}이번 조사에서 ${qScope} 기준 지역 이름은 나오지 않았으나, 여러 지역에 걸친 산·강${sharedNames}이 답변에 포함되어 판정 보류했습니다.`;
    }
    if (isHomonym) {
      const ambText =
        typeof tile.ambiguousCount === "number" && tile.ambiguousCount > 0
          ? `후보 ${tile.ambiguousCount}건`
          : "후보";
      return `${samplePrefix}이번 조사에서 ${qScope} 기준 이름이 다른 곳이나 일반 낱말과 겹침(${ambText})으로 확정 0회로 단정하지 않고 판정 보류했습니다.`;
    }
    return `${samplePrefix}조사 질문 ${tile.askedQuestionsCount}개 · ${period.displayRange} · 유효 답변 ${tile.validAnswersCount}/${tile.expectedAnswersCount}건으로 판정 보류했습니다.`;
  }
  if (tile.status === "landmark_only") {
    const lmCount = tile.landmarkMentionCount ?? 0;
    const lmNames =
      tile.matchedLandmarks && tile.matchedLandmarks.length > 0
        ? `(${tile.matchedLandmarks.slice(0, 3).join("·")})`
        : "";
    if (hasDomesticSplit) {
      return `${samplePrefix}이번 조사에서 ${questionLabel} · ${period.displayRange}, ${aiLabel}) 중 지역 이름은 나오지 않았으나, 이 지역 관광지${lmNames} 이름으로만 ${lmCount}회 언급`;
    }
    return `${samplePrefix}${isSample ? "" : "이번 조사에서 "}조사한 AI 여행 질문 ${tile.askedQuestionsCount}개(${period.displayRange}, ${aiLabel}) 중 지역 이름은 나오지 않았으나, 이 지역 관광지${lmNames} 이름으로만 ${lmCount}회 언급`;
  }
  if (tile.status === "silent") {
    if (hasDomesticSplit) {
      return `${samplePrefix}이번 조사에서 ${questionLabel} · ${period.displayRange}, ${aiLabel}) 중 지역 이름·관광지 모두 0회 언급`;
    }
    return `${samplePrefix}${isSample ? "" : "이번 조사에서 "}조사한 AI 여행 질문 ${tile.askedQuestionsCount}개(${period.displayRange}, ${aiLabel}) 중 0회 언급`;
  }
  const safeCount = tile.mentionCount ?? 0;
  if (hasDomesticSplit) {
    return `${samplePrefix}이번 조사에서 ${questionLabel} · ${period.displayRange}, ${aiLabel}) · 유효 답변 ${tile.validAnswersCount}건 중 ${safeCount}회 언급`;
  }
  return `${samplePrefix}${isSample ? "" : "이번 조사에서 "}조사한 AI 여행 질문 ${tile.askedQuestionsCount}개(${period.displayRange}, ${aiLabel}) · 유효 답변 ${tile.validAnswersCount}건 중 ${safeCount}회 언급`;
}

/** 짧은 카드·바텀시트용 근거 문구 (최소 형식: 질문 N개 · 기간 기준 상태) */
export function formatCompactEvidence(
  tile: Pick<
    SigunguTile,
    | "status"
    | "mentionCount"
    | "askedQuestionsCount"
    | "validAnswersCount"
    | "expectedAnswersCount"
    | "domesticAskedQuestionsCount"
    | "ambiguousCount"
  > &
    Partial<
      Pick<
        SigunguTile,
        "caveatCodes" | "landmarkMentionCount" | "matchedLandmarks" | "sharedGeoNames" | "sharedGeoCount"
      >
    >,
  period: Pick<PeriodInfo, "displayRange">,
): string {
  const hasDomesticSplit =
    typeof tile.domesticAskedQuestionsCount === "number" &&
    tile.domesticAskedQuestionsCount !== tile.askedQuestionsCount;
  const qPart = hasDomesticSplit
    ? `국내 질문 ${tile.domesticAskedQuestionsCount}개(전체 ${tile.askedQuestionsCount}개)`
    : `질문 ${tile.askedQuestionsCount}개`;

  if (tile.status === "no_question") {
    return `집계 기간 ${period.displayRange} · 대상 질문 없음`;
  }
  if (tile.status === "insufficient_data") {
    const isSharedGeo =
      tile.caveatCodes?.includes("SHARED_GEO_PENDING") || (tile.sharedGeoCount ?? 0) > 0;
    const isHomonym =
      tile.caveatCodes?.includes("HOMONYM_CHECK_PENDING") || (tile.ambiguousCount ?? 0) > 0;
    if (isSharedGeo) {
      const sharedText =
        tile.sharedGeoNames && tile.sharedGeoNames.length > 0
          ? tile.sharedGeoNames.slice(0, 3).join("·")
          : "산·강";
      return `이번 조사 · ${qPart} · ${period.displayRange} · 겹치는 산·강(${sharedText}) 포함 보류`;
    }
    if (isHomonym) {
      return `이번 조사 · ${qPart} · ${period.displayRange} · 이름이 다른 곳이나 일반 낱말과 겹침 (${tile.ambiguousCount ?? ""}건)`;
    }
    return `${qPart} · ${period.displayRange} · 유효 ${tile.validAnswersCount}/${tile.expectedAnswersCount}건 보류`;
  }
  if (tile.status === "landmark_only") {
    const lmCount = tile.landmarkMentionCount ?? 0;
    const lmText =
      tile.matchedLandmarks && tile.matchedLandmarks.length > 0
        ? `(${tile.matchedLandmarks.slice(0, 2).join("·")})`
        : "";
    return `${hasDomesticSplit ? "이번 조사 · " : ""}${qPart} · ${period.displayRange} 기준 관광지${lmText}만 ${lmCount}회`;
  }
  const safeCount = tile.mentionCount ?? 0;
  return `${hasDomesticSplit ? "이번 조사 · " : ""}${qPart} · ${period.displayRange} 기준 ${safeCount}회 언급`;
}

/** GenRank 공개 여부 표기 (미확인은 null → '확인 안 됨') */
export function formatGenrankPublished(published: boolean | null): string {
  if (published === true) return "게시됨";
  if (published === false) return "미게시";
  return "확인 안 됨";
}

/** 타일 스크린리더용 완전한 접근성 이름 */
export function buildTileAriaLabel(
  tile: SigunguTile,
  period: Pick<PeriodInfo, "displayRange">,
  isSample: boolean,
): string {
  const parts = [
    formatAdminRegionTitle(tile),
    formatStatusLabel(tile.status, tile.mentionCount, tile.landmarkMentionCount),
    formatCompactEvidence(tile, period),
  ];
  if (isSample) {
    parts.push("예시 데이터");
  }
  return parts.join(", ");
}

/** 공유 카드 복사 문구 (항상 질문 수·기간·출처·순위 오해 방지·예시 표시 포함) */
export function buildShareCopy(
  detail: Pick<
    SigunguDetail,
    | "nameKo"
    | "sidoName"
    | "status"
    | "mentionCount"
    | "askedQuestionsCount"
    | "validAnswersCount"
    | "expectedAnswersCount"
    | "domesticAskedQuestionsCount"
    | "ambiguousCount"
  > &
    Partial<
      Pick<
        SigunguDetail,
        "caveatCodes" | "sidoCode" | "landmarkMentionCount" | "matchedLandmarks" | "sharedGeoNames" | "sharedGeoCount"
      >
    >,
  period: Pick<PeriodInfo, "displayRange">,
  modelCount: number,
  isSample: boolean,
): string {
  const prefix = isSample ? "[예시 데이터] " : "";
  const title = `${detail.nameKo}(${getSidoShortName(detail)})`;
  const hasDomesticSplit =
    !isSample &&
    typeof detail.domesticAskedQuestionsCount === "number" &&
    detail.domesticAskedQuestionsCount !== detail.askedQuestionsCount;
  const qScope = hasDomesticSplit
    ? `국내 질문 ${detail.domesticAskedQuestionsCount}개(전체 ${detail.askedQuestionsCount}개 · ${period.displayRange}`
    : `AI 여행 질문 ${detail.askedQuestionsCount}개(${period.displayRange}`;

  let body: string;
  if (detail.status === "no_question") {
    body = `현재 집계 범위(${period.displayRange})에 대상 질문이 없어 집계하지 않았습니다.`;
  } else if (detail.status === "insufficient_data") {
    const isSharedGeo =
      detail.caveatCodes?.includes("SHARED_GEO_PENDING") || (detail.sharedGeoCount ?? 0) > 0;
    const isHomonym =
      detail.caveatCodes?.includes("HOMONYM_CHECK_PENDING") || (detail.ambiguousCount ?? 0) > 0;
    if (isSharedGeo) {
      const sharedText =
        detail.sharedGeoNames && detail.sharedGeoNames.length > 0
          ? `(${detail.sharedGeoNames.join("·")})`
          : "";
      body = `이번 조사에서 ${qScope}) 지역 이름은 나오지 않았으나, 여러 지역에 걸친 산·강${sharedText}이 답변에 포함되어 판정 보류했습니다.`;
    } else if (isHomonym) {
      body = `이번 조사에서 ${qScope}) 이름이 다른 곳이나 일반 낱말과 겹침(후보 ${detail.ambiguousCount ?? ""}건)으로 확정 0회 판정을 보류했습니다.`;
    } else {
      body = `질문 ${detail.askedQuestionsCount}개(${period.displayRange}) 유효 응답 ${detail.validAnswersCount}/${detail.expectedAnswersCount}건으로 판정 보류.`;
    }
  } else if (detail.status === "landmark_only") {
    const lmCount = detail.landmarkMentionCount ?? 0;
    const lmText =
      detail.matchedLandmarks && detail.matchedLandmarks.length > 0
        ? `(${detail.matchedLandmarks.slice(0, 3).join("·")})`
        : "";
    const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;
    body = `${isSample ? "" : "이번 조사에서 "}${qScope}, ${aiLabel}) 중 지역 이름은 나오지 않았으나, 이 지역 관광지${lmText} 이름으로만 ${lmCount}회 언급.`;
  } else {
    const safeCount = detail.mentionCount ?? 0;
    const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;
    body = `${isSample ? "" : "이번 조사에서 "}${qScope}, ${aiLabel}) 중 ${safeCount}회 언급.`;
  }

  return `${prefix}${title} — ${body} ※ 품질·판매 순위가 아닙니다. ${REQUIRED_ATTRIBUTION}`;
}

/** 텍스트 내 금지어 탐지 */
export function findForbiddenExpressions(text: string): string[] {
  return FORBIDDEN_EXPRESSIONS.filter((phrase) => text.includes(phrase));
}

/** '0회 언급' / '한 번도 안 나옴' 표현에 질문 수·기간이 함께 있는지 검사 */
export function hasRequiredEvidence(text: string): boolean {
  const triggersZeroClaim =
    /0회\s*언급|한\s*번도\s*안\s*나옴|한\s*번도\s*언급되지/.test(text);
  if (!triggersZeroClaim) return true;
  const hasQuestionCount = /질문\s*\d+\s*개/.test(text);
  const hasPeriod = /\d{4}\.\d{2}\.\d{2}~\d{4}\.\d{2}\.\d{2}|\d{2}\.\d{2}~\d{2}\.\d{2}/.test(
    text,
  );
  return hasQuestionCount && hasPeriod;
}

/** 비밀값 패턴 탐지 (JSON 직렬화 문자열 등) */
export function findSecretLeaks(serialized: string): string[] {
  return SECRET_PATTERNS.filter((p) => p.regex.test(serialized)).map((p) => p.label);
}

/** 03_데이터계약.md 2.1절 불변식 6종 검사 */
export function validateDatasetInvariants(dataset: DatasetEnvelope): string[] {
  const errors: string[] = [];

  // 1. sample 배지 강제 일치
  if (dataset.dataMode === "sample") {
    if (!dataset.isSample) {
      errors.push("dataMode === 'sample'이면 isSample은 true여야 합니다.");
    }
    if (dataset.displayBadge !== "예시 데이터") {
      errors.push("dataMode === 'sample'이면 displayBadge는 '예시 데이터'여야 합니다.");
    }
  } else if (dataset.isSample) {
    errors.push("dataMode === 'live'이면 isSample은 false여야 합니다.");
  }

  // 2. 출처 고정 문자열
  if (dataset.attribution !== REQUIRED_ATTRIBUTION) {
    errors.push(`attribution은 '${REQUIRED_ATTRIBUTION}'이어야 합니다.`);
  }

  // 3. 상태별 합계와 전체 시군구 수 일치
  const statusSum = Object.values(dataset.coverage.countsByStatus).reduce(
    (sum, n) => sum + n,
    0,
  );
  if (statusSum !== dataset.coverage.totalSigungu) {
    errors.push(
      `countsByStatus 합계(${statusSum})가 totalSigungu(${dataset.coverage.totalSigungu})와 다릅니다.`,
    );
  }
  if (dataset.tiles.length !== dataset.coverage.totalSigungu) {
    errors.push(
      `tiles.length(${dataset.tiles.length})가 totalSigungu(${dataset.coverage.totalSigungu})와 다릅니다.`,
    );
  }

  // 4. 실제 타일 상태 분포와 countsByStatus 일치 확인
  const actualCounts: Record<MentionStatus, number> = {
    silent: 0,
    landmark_only: 0,
    low: 0,
    active: 0,
    no_question: 0,
    insufficient_data: 0,
  };

  for (const tile of dataset.tiles) {
    actualCounts[tile.status] += 1;

    // 5. no_question / insufficient_data 는 mentionCount === null 강제
    if (
      (tile.status === "no_question" || tile.status === "insufficient_data") &&
      tile.mentionCount !== null
    ) {
      errors.push(
        `${tile.slug}: 상태 '${tile.status}'의 mentionCount는 반드시 null이어야 합니다.`,
      );
    }

    // 6. silent / landmark_only 조건 강제
    if (tile.status === "silent") {
      if (tile.mentionCount !== 0) {
        errors.push(`${tile.slug}: silent 상태의 mentionCount는 0이어야 합니다.`);
      }
      if (tile.askedQuestionsCount < dataset.coverage.minValidQuestions) {
        errors.push(
          `${tile.slug}: silent 상태 질문 수(${tile.askedQuestionsCount})가 최소 기준(${dataset.coverage.minValidQuestions}) 미만입니다.`,
        );
      }
    }
    if (tile.status === "landmark_only") {
      if (tile.mentionCount !== 0) {
        errors.push(`${tile.slug}: landmark_only 상태의 지역명 mentionCount는 0이어야 합니다.`);
      }
      if ((tile.landmarkMentionCount ?? 0) <= 0) {
        errors.push(
          `${tile.slug}: landmark_only 상태의 landmarkMentionCount는 1 이상이어야 합니다.`,
        );
      }
    }

    // 7. 상세 존재 여부
    const detail = dataset.detailsBySlug[tile.slug];
    if (!detail) {
      errors.push(`${tile.slug}: detailsBySlug 항목이 없습니다.`);
    } else {
      const forbidden = findForbiddenExpressions(detail.headlineSummary);
      if (forbidden.length > 0) {
        errors.push(`${tile.slug}: headlineSummary 금지 표현 포함(${forbidden.join(", ")})`);
      }
      if (!hasRequiredEvidence(detail.headlineSummary)) {
        errors.push(`${tile.slug}: headlineSummary에 질문 수·기간 근거가 누락되었습니다.`);
      }
    }
  }

  for (const key of Object.keys(actualCounts) as MentionStatus[]) {
    if (actualCounts[key] !== dataset.coverage.countsByStatus[key]) {
      errors.push(
        `countsByStatus.${key}(${dataset.coverage.countsByStatus[key]})가 실제 타일 수(${actualCounts[key]})와 다릅니다.`,
      );
    }
  }

  // 8. 시크릿 누출 검사
  const secretHits = findSecretLeaks(JSON.stringify(dataset));
  if (secretHits.length > 0) {
    errors.push(`데이터셋 내 금지된 비밀값 패턴 발견: ${secretHits.join(", ")}`);
  }

  return errors;
}
