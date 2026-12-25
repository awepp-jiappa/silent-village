/**
 * 시군구 카탈로그 추출 및 메모리 내 언급 수 집계기.
 * - 응답 원문(response_text)은 메모리에서만 검사한 뒤 즉시 폐기한다.
 * - 동명이지역(고성군, 광역시 중구·동구·서구·남구·북구 등)은 상위 시·도 단서 없이 자동 합산하지 않는다.
 */

const SUFFIX_RE = /(특별자치시|특별자치도|광역시|특별시|통합특별시|시|군|구)$/;

const SIDO_SHORT_MAP = [
  ["서울특별시", ["서울"]],
  ["부산광역시", ["부산"]],
  ["대구광역시", ["대구"]],
  ["인천광역시", ["인천"]],
  ["광주광역시", ["광주"]],
  ["대전광역시", ["대전"]],
  ["울산광역시", ["울산"]],
  ["세종특별자치시", ["세종"]],
  ["경기도", ["경기"]],
  ["강원특별자치도", ["강원"]],
  ["강원도", ["강원"]],
  ["충청북도", ["충북", "충청북"]],
  ["충청남도", ["충남", "충청남"]],
  ["전북특별자치도", ["전북", "전라북"]],
  ["전라북도", ["전북", "전라북"]],
  ["전라남도", ["전남", "전라남"]],
  ["전남광주통합특별시", ["전남광주", "전남", "광주"]],
  ["경상북도", ["경북", "경상북"]],
  ["경상남도", ["경남", "경상남"]],
  ["제주특별자치도", ["제주"]],
];

/** @param {string} name */
function getSidoCues(name) {
  if (!name) return [];
  const cues = new Set([name]);
  for (const [full, shorts] of SIDO_SHORT_MAP) {
    if (name === full || name.includes(shorts[0])) {
      cues.add(full);
      for (const s of shorts) cues.add(s);
    }
  }
  const stripped = name.replace(SUFFIX_RE, "");
  if (stripped.length >= 2) cues.add(stripped);
  return Array.from(cues);
}

/** @param {unknown} raw */
function extractPublishedStatus(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  let sawBoolean = false;
  for (const leaf of raw) {
    if (leaf && typeof leaf === "object" && "published" in leaf) {
      const val = /** @type {{ published?: unknown }} */ (leaf).published;
      if (typeof val === "boolean") {
        sawBoolean = true;
        if (val) return true;
      }
    }
  }
  return sawBoolean ? false : null;
}

/**
 * `/regions` 응답에서 시군구 목록(식별자·이름·시도·게시 여부)과 2026 행정구역 개편 신호를 추출한다.
 * @param {unknown} payload
 */
export function buildSigunguCatalog(payload) {
  const regions =
    payload && typeof payload === "object" && Array.isArray(/** @type {any} */ (payload).regions)
      ? /** @type {Array<Record<string, any>>} */ (/** @type {any} */ (payload).regions)
      : [];

  /** @type {Map<string, string>} */
  const sidoNameById = new Map();
  let jeonnamGwangjuDetected = false;
  let incheonJemulpoDetected = false;
  let incheonYeongjongDetected = false;
  let incheonGeomdanDetected = false;

  for (const r of regions) {
    if (!r || typeof r !== "object") continue;
    const nameKo = typeof r.name_ko === "string" ? r.name_ko : "";
    const level = typeof r.level === "string" ? r.level : "";
    if (nameKo.includes("전남광주통합특별시")) jeonnamGwangjuDetected = true;
    if (nameKo.includes("제물포구")) incheonJemulpoDetected = true;
    if (nameKo.includes("영종구")) incheonYeongjongDetected = true;
    if (nameKo.includes("검단구")) incheonGeomdanDetected = true;
    if (level === "sido" && r.id !== undefined && r.id !== null) {
      sidoNameById.set(String(r.id), nameKo);
    }
  }

  /** @type {Array<{
   *   id: string,
   *   slug: string,
   *   nameKo: string,
   *   sidoId: string | null,
   *   sidoName: string,
   *   level: string,
   *   aliases: string[],
   *   genrankPublished: boolean | null,
   *   mentionCount: number,
   *   ambiguousCount: number,
   * }>} */
  const sigunguList = [];

  for (const r of regions) {
    if (!r || typeof r !== "object") continue;
    const level = typeof r.level === "string" ? r.level : "";
    if (level !== "sigungu" && level !== "district") continue;
    const slug = typeof r.slug === "string" ? r.slug : "";
    const nameKo = typeof r.name_ko === "string" ? r.name_ko : "";
    if (!slug || !nameKo) continue;
    const id = r.id !== undefined && r.id !== null ? String(r.id) : slug;
    const sidoId =
      r.parent_id !== undefined && r.parent_id !== null ? String(r.parent_id) : null;
    const sidoName = sidoId ? (sidoNameById.get(sidoId) ?? "") : "";
    const aliases = Array.isArray(r.aliases)
      ? r.aliases.filter((a) => typeof a === "string" && a.trim() !== "")
      : [];

    sigunguList.push({
      id,
      slug,
      nameKo,
      sidoId,
      sidoName,
      level,
      aliases,
      genrankPublished: extractPublishedStatus(r.leaves),
      mentionCount: 0,
      ambiguousCount: 0,
    });
  }

  sigunguList.sort((a, b) => a.slug.localeCompare(b.slug));

  return {
    totalRegionsRaw: regions.length,
    sigunguList,
    adminReorgCheck: {
      jeonnamGwangjuDetected,
      incheonJemulpoDetected,
      incheonYeongjongDetected,
      incheonGeomdanDetected,
    },
  };
}

/**
 * 시군구명 중복 여부를 미리 계산해 동명이지역 오매칭을 막는다.
 * @param {Array<{ slug: string, nameKo: string, sidoName: string, aliases?: string[] }>} catalog
 */
export function buildMatcherIndex(catalog) {
  /** @type {Map<string, number>} */
  const shortNameCounts = new Map();
  /** @type {Map<string, string>} */
  const slugToSlug = new Map();

  for (const item of catalog) {
    slugToSlug.set(item.slug, item.slug);
    const shortName = item.nameKo.replace(SUFFIX_RE, "");
    shortNameCounts.set(shortName, (shortNameCounts.get(shortName) ?? 0) + 1);
  }

  const entries = catalog.map((item) => {
    const shortName = item.nameKo.replace(SUFFIX_RE, "");
    const isDuplicate = (shortNameCounts.get(shortName) ?? 0) > 1;
    const isGenericDistrict = /^(중|동|서|남|북)구$/.test(item.nameKo);
    const terms = new Set([item.nameKo]);
    // 중복명·광역시 자치구는 약칭 단독 매칭 금지
    if (!isDuplicate && !isGenericDistrict && shortName.length >= 2) {
      terms.add(shortName);
    }
    if (Array.isArray(item.aliases)) {
      for (const alias of item.aliases) {
        const trimmed = alias.trim();
        if (trimmed.length >= 2 && !isDuplicate && !isGenericDistrict) {
          terms.add(trimmed);
        }
      }
    }
    return {
      slug: item.slug,
      nameKo: item.nameKo,
      shortName,
      sidoCues: getSidoCues(item.sidoName),
      requiresSidoCue: isDuplicate || isGenericDistrict,
      terms: Array.from(terms),
    };
  });

  /** @type {Map<string, string[]>} */
  const siblingCuesByShortName = new Map();
  for (const entry of entries) {
    if (!entry.requiresSidoCue) continue;
    const list = siblingCuesByShortName.get(entry.shortName) ?? [];
    for (const cue of entry.sidoCues) {
      if (!list.includes(cue)) list.push(cue);
    }
    siblingCuesByShortName.set(entry.shortName, list);
  }

  return { entries, slugToSlug, siblingCuesByShortName };
}

/**
 * 단일 AI 응답(메모리 내)에서 시군구 언급 슬러그 집합과 동명이지역 보류 슬러그 집합을 계산한다.
 * 원문 텍스트는 반환하거나 저장하지 않는다.
 * @param {Record<string, any>} responseObj
 * @param {ReturnType<typeof buildMatcherIndex>} index
 */
export function detectSigunguMentionsInResponse(responseObj, index) {
  /** @type {Set<string>} */
  const matchedSlugs = new Set();
  /** @type {Set<string>} */
  const ambiguousSlugs = new Set();

  if (!responseObj || typeof responseObj !== "object") {
    return { matchedSlugs, ambiguousSlugs };
  }

  // 1) entities[] 의 slug 직접 일치 (가장 정확)
  if (Array.isArray(responseObj.entities)) {
    for (const ent of responseObj.entities) {
      if (!ent || typeof ent !== "object") continue;
      if (typeof ent.slug === "string" && index.slugToSlug.has(ent.slug)) {
        matchedSlugs.add(ent.slug);
      }
    }
  }

  // 2) response_text 메모리 내 스캔 (스캔 종료 후 문자열 참조 미보관)
  const text = typeof responseObj.response_text === "string" ? responseObj.response_text : "";
  if (text.length > 0) {
    for (const entry of index.entries) {
      if (matchedSlugs.has(entry.slug)) continue;

      let matchedHere = false;
      let ambiguousHere = false;

      for (const term of entry.terms) {
        let searchFrom = 0;
        while (searchFrom < text.length) {
          const pos = text.indexOf(term, searchFrom);
          if (pos === -1) break;
          searchFrom = pos + term.length;

          if (!entry.requiresSidoCue) {
            matchedHere = true;
            break;
          }

          // 동명이지역·자치구는 ±30자 창 안에 상위 시·도 단서가 있어야 인정
          const windowStart = Math.max(0, pos - 30);
          const windowEnd = Math.min(text.length, pos + term.length + 30);
          const context = text.slice(windowStart, windowEnd);
          const hasSidoCue = entry.sidoCues.some((cue) => cue && context.includes(cue));
          if (hasSidoCue) {
            matchedHere = true;
            break;
          }
          // 같은 이름의 다른 시·도 단서가 명확히 붙어 있으면 이 지역의 모호 언급으로 세지 않는다.
          const allSiblingCues = index.siblingCuesByShortName.get(entry.shortName) ?? [];
          const hasOtherSidoCue = allSiblingCues.some(
            (cue) => !entry.sidoCues.includes(cue) && context.includes(cue),
          );
          if (!hasOtherSidoCue) {
            ambiguousHere = true;
          }
        }
        if (matchedHere) break;
      }

      if (matchedHere) {
        matchedSlugs.add(entry.slug);
      } else if (ambiguousHere) {
        ambiguousSlugs.add(entry.slug);
      }
    }
  }

  return { matchedSlugs, ambiguousSlugs };
}
