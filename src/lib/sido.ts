/**
 * 대한민국 17개 광역자치단체(시·도) 표준 줄임말 단일 대응표.
 * 필터 버튼·목록·지역 상세·공유 카드·OG 이미지가 모두 이 모듈을 참조한다.
 */

export interface StandardSidoEntry {
  code: string;
  fullName: string;
  shortName: string;
}

export const STANDARD_SIDO_ENTRIES: readonly StandardSidoEntry[] = [
  { code: "SEOUL", fullName: "서울특별시", shortName: "서울" },
  { code: "BUSAN", fullName: "부산광역시", shortName: "부산" },
  { code: "DAEGU", fullName: "대구광역시", shortName: "대구" },
  { code: "INCHEON", fullName: "인천광역시", shortName: "인천" },
  { code: "GWANGJU", fullName: "광주광역시", shortName: "광주" },
  { code: "DAEJEON", fullName: "대전광역시", shortName: "대전" },
  { code: "ULSAN", fullName: "울산광역시", shortName: "울산" },
  { code: "SEJONG", fullName: "세종특별자치시", shortName: "세종" },
  { code: "GG", fullName: "경기도", shortName: "경기" },
  { code: "GW", fullName: "강원특별자치도", shortName: "강원" },
  { code: "CB", fullName: "충청북도", shortName: "충북" },
  { code: "CN", fullName: "충청남도", shortName: "충남" },
  { code: "JB", fullName: "전북특별자치도", shortName: "전북" },
  { code: "JN", fullName: "전라남도", shortName: "전남" },
  { code: "GB", fullName: "경상북도", shortName: "경북" },
  { code: "GN", fullName: "경상남도", shortName: "경남" },
  { code: "JEJU", fullName: "제주특별자치도", shortName: "제주" },
] as const;

export const STANDARD_SIDO_SHORT_NAMES: readonly string[] = STANDARD_SIDO_ENTRIES.map(
  (entry) => entry.shortName,
);

export const SIDO_SHORT_NAME_BY_CODE: Readonly<Record<string, string>> = Object.fromEntries(
  STANDARD_SIDO_ENTRIES.map((entry) => [entry.code, entry.shortName]),
);

const SIDO_FULL_NAME_ALIASES: Readonly<Record<string, string>> = {
  강원도: "강원",
  전라북도: "전북",
  제주도: "제주",
  세종시: "세종",
};

export const SIDO_SHORT_NAME_BY_FULL_NAME: Readonly<Record<string, string>> = {
  ...Object.fromEntries(STANDARD_SIDO_ENTRIES.map((entry) => [entry.fullName, entry.shortName])),
  ...Object.fromEntries(STANDARD_SIDO_ENTRIES.map((entry) => [entry.shortName, entry.shortName])),
  ...SIDO_FULL_NAME_ALIASES,
};

const SIDO_ORDER_BY_CODE: Readonly<Record<string, number>> = Object.fromEntries(
  STANDARD_SIDO_ENTRIES.map((entry, index) => [entry.code, index]),
);

export interface SidoLookupInput {
  sidoCode?: string;
  sidoName: string;
}

/**
 * 시·도 코드 또는 정식 명칭을 표준 17개 줄임말로 변환한다.
 * 예시 데이터(SAMPLE-*)처럼 실제 지역과 구분해야 하는 표기는 기본 유지한다.
 */
export function getSidoShortName(
  input: SidoLookupInput | string,
  options?: { stripSamplePrefix?: boolean },
): string {
  const sidoCode = typeof input === "string" ? undefined : input.sidoCode;
  const sidoName = typeof input === "string" ? input : input.sidoName;

  if (sidoCode && sidoCode in SIDO_SHORT_NAME_BY_CODE) {
    return SIDO_SHORT_NAME_BY_CODE[sidoCode];
  }
  if (sidoName in SIDO_SHORT_NAME_BY_FULL_NAME) {
    return SIDO_SHORT_NAME_BY_FULL_NAME[sidoName];
  }
  if (options?.stripSamplePrefix && sidoName.startsWith("예시")) {
    const stripped = sidoName.slice(2);
    return SIDO_SHORT_NAME_BY_FULL_NAME[stripped] ?? stripped;
  }
  return sidoName;
}

/** 시·도 필터 목록 정렬 순서 (서울 → 부산 → … → 제주, 미등록/예시는 가나다순 뒤) */
export function compareSidoOrder(
  a: { code: string; name: string },
  b: { code: string; name: string },
): number {
  const aOrder = SIDO_ORDER_BY_CODE[a.code];
  const bOrder = SIDO_ORDER_BY_CODE[b.code];
  if (aOrder !== undefined && bOrder !== undefined) {
    return aOrder - bOrder;
  }
  if (aOrder !== undefined) return -1;
  if (bOrder !== undefined) return 1;
  return a.name.localeCompare(b.name, "ko");
}
