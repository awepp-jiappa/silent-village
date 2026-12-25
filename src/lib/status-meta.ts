import type { AdminType, MentionStatus } from "@/types/silent-village";

export interface StatusMeta {
  key: MentionStatus;
  shortLabel: string;
  chipLabel: string;
  fullLabel: string;
  symbol: string;
  patternLabel: string;
  color: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  borderStyle: "solid" | "dashed" | "double";
  definition: string;
  forbiddenPhrases: string[];
  countedInSilent: boolean;
}

export const ALL_STATUSES: readonly MentionStatus[] = [
  "silent",
  "landmark_only",
  "low",
  "active",
  "no_question",
  "insufficient_data",
] as const;

export const STATUS_META: Record<MentionStatus, StatusMeta> = {
  silent: {
    key: "silent",
    shortLabel: "0회",
    chipLabel: "이름 0회",
    fullLabel: "조용한 마을 (이름 0회)",
    symbol: "○",
    patternLabel: "속 빈 원 · 이중 진한 테두리",
    color: "#2C4A63",
    bgColor: "#2C4A63",
    textColor: "#FFFDF8",
    borderColor: "#142736",
    borderStyle: "double",
    definition:
      "시군구 행정구역 이름과 대표 관광지·겹치는 산·강 모두 답변에 나오지 않은 지역",
    forbiddenPhrases: ["버려진 동네", "AI가 무시한 곳", "인기 꼴찌", "절대 안 나옴"],
    countedInSilent: true,
  },
  landmark_only: {
    key: "landmark_only",
    shortLabel: "관광지",
    chipLabel: "관광지로만 언급",
    fullLabel: "관광지로만 언급",
    symbol: "◇",
    patternLabel: "빈 마름모 · 진보라 테두리",
    color: "#5D4777",
    bgColor: "#5D4777",
    textColor: "#FFFDF8",
    borderColor: "#3A2742",
    borderStyle: "solid",
    definition:
      "시군구 행정구역 이름은 나오지 않았으나, 그 지역에만 속하는 관광지 이름으로만 언급된 지역 (0회 합산 제외)",
    forbiddenPhrases: ["0회 언급", "한 번도 안 나옴"],
    countedInSilent: false,
  },
  low: {
    key: "low",
    shortLabel: "가끔",
    chipLabel: "가끔 언급",
    fullLabel: "가끔 언급",
    symbol: "◐",
    patternLabel: "반 채운 원 · 굵은 하단 띠",
    color: "#C99A3B",
    bgColor: "#E8C77B",
    textColor: "#231B08",
    borderColor: "#8A6216",
    borderStyle: "solid",
    definition:
      "유효 조사 기준을 충족하고 소수 회(실데이터 기준 1~5회) 언급된 지역",
    forbiddenPhrases: ["하위권", "별로인 여행지", "겨우 언급됨"],
    countedInSilent: false,
  },
  active: {
    key: "active",
    shortLabel: "자주",
    chipLabel: "자주 언급",
    fullLabel: "자주 언급",
    symbol: "●",
    patternLabel: "꽉 찬 원 · 내부 실선 프레임",
    color: "#2D6A4F",
    bgColor: "#2D6A4F",
    textColor: "#FFFDF8",
    borderColor: "#183F2E",
    borderStyle: "solid",
    definition:
      "유효 조사 기준을 충족하고 상대적으로 자주 언급된 지역(품질·만족도 1위 의미 아님)",
    forbiddenPhrases: ["최고 여행지", "1등 도시", "검증된 명소", "판매 1위"],
    countedInSilent: false,
  },
  no_question: {
    key: "no_question",
    shortLabel: "없음",
    chipLabel: "조사 질문 없음",
    fullLabel: "조사 질문 없음",
    symbol: "—",
    patternLabel: "가로 대시 · 점선 테두리",
    color: "#7D7466",
    bgColor: "#E5DED0",
    textColor: "#2E2922",
    borderColor: "#7A7061",
    borderStyle: "dashed",
    definition:
      "현재 집계 범위에 해당 지역 대상 질문 자체가 없어 집계하지 않은 지역(0회 언급에 합산 금지)",
    forbiddenPhrases: ["0회 언급", "말 없는 마을"],
    countedInSilent: false,
  },
  insufficient_data: {
    key: "insufficient_data",
    shortLabel: "보류",
    chipLabel: "판정 보류",
    fullLabel: "판정 보류",
    symbol: "?",
    patternLabel: "물음표 · 사선 빗금 패턴",
    color: "#52606B",
    bgColor: "#B7C0C7",
    textColor: "#1B2421",
    borderColor: "#4D5A66",
    borderStyle: "solid",
  definition:
      "이름이 다른 곳이나 일반 낱말·여러 지역 산·강과 겹쳐 판정을 보류한 지역(질문 수 부족·유효 응답 저조 포함)",
    forbiddenPhrases: ["0회 언급", "안 나옴"],
    countedInSilent: false,
  },
};

export const ADMIN_TYPE_LABELS: Record<AdminType, string> = {
  si: "시",
  gun: "군",
  gu: "구",
  admin_city: "행정시",
};

export const CAVEAT_LABELS: Record<string, string> = {
  SAMPLE_DATA: "예시 데이터 (가상 수치)",
  NOT_QUALITY_RANK: "품질·인기·판매 순위 아님",
  NO_QUESTION_SCOPE: "조사 대상 질문 없음 (0회 합산 제외)",
  LOW_VALID_ANSWERS: "판정 보류 (유효 응답 부족)",
  HOMONYM_CHECK_PENDING: "이름이 다른 곳이나 일반 낱말과 겹침",
  LANDMARK_ONLY_MENTION: "시군구 이름 없이 지역 관광지 이름으로만 언급",
  SHARED_GEO_PENDING: "여러 지역에 걸친 산·강 이름이 답변에 포함됨 (판정 보류)",
};
