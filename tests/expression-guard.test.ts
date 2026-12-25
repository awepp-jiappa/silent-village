import { describe, expect, it } from "vitest";
import { getDataset } from "@/lib/dataset-adapter";
import {
  NON_RANK_DISCLAIMER,
  REQUIRED_ATTRIBUTION,
  buildShareCopy,
  buildTileAriaLabel,
  findForbiddenExpressions,
  findSecretLeaks,
  formatAdminRegionTitle,
  formatEvidencePhrase,
  formatGenrankPublished,
  formatMetricMention,
  formatStatusLabel,
  hasRequiredEvidence,
  validateDatasetInvariants,
} from "@/lib/expression-guard";

describe("expression-guard & contract invariants", () => {
  it("예시·실데이터셋이 모두 계약 불변식을 통과한다", () => {
    const sample = getDataset("sample");
    expect(validateDatasetInvariants(sample)).toEqual([]);
    const live = getDataset("live");
    expect(validateDatasetInvariants(live)).toEqual([]);
  });

  it("실데이터 silent·관광지·보류 문구에 '이번 조사에서', 국내/전체 질문 수, 기간이 모두 들어간다", () => {
    const live = getDataset("live");
    const pyeongtaek = live.detailsBySlug["gyeonggi-pyeongtaek-si"];
    const phrase = formatEvidencePhrase(pyeongtaek, live.period, live.models.length, false);
    expect(phrase).toContain("이번 조사에서");
    expect(phrase).toContain("국내 질문 46개");
    expect(phrase).toContain("전체 60개");
    expect(phrase).toContain("2026.12.20~2026.12.26");
    expect(hasRequiredEvidence(phrase)).toBe(true);
    expect(findForbiddenExpressions(phrase)).toEqual([]);

    const copy = buildShareCopy(pyeongtaek, live.period, live.models.length, false);
    expect(copy).toContain("이번 조사에서");
    expect(copy).not.toContain("[예시 데이터]");
    expect(copy).toContain("평택시(경기)");
    expect(copy).toContain("국내 질문 46개");
    expect(copy).toContain("전체 60개");
    expect(copy).toContain(REQUIRED_ATTRIBUTION);

    const ongjin = live.detailsBySlug["incheon-ongjin-gun"];
    expect(formatStatusLabel(ongjin.status, ongjin.mentionCount, ongjin.landmarkMentionCount)).toBe(
      "관광지로만 언급 (2회)",
    );
    expect(formatMetricMention(ongjin)).toBe("관광지 2회");
    const ongjinPhrase = formatEvidencePhrase(ongjin, live.period, live.models.length, false);
    expect(ongjinPhrase).toContain("지역 이름은 나오지 않았으나");
    expect(ongjinPhrase).toContain("선재도·영흥도·노가리해변");
    expect(ongjinPhrase).toContain("2회 언급");
    expect(buildShareCopy(ongjin, live.period, live.models.length, false)).toContain("옹진군(인천)");

    const yanggu = live.detailsBySlug["gangwon-yanggu-gun"];
    const sharedPhrase = formatEvidencePhrase(yanggu, live.period, live.models.length, false);
    expect(sharedPhrase).toContain("판정 보류");
    expect(sharedPhrase).toContain("여러 지역에 걸친 산·강(소양강)");
    expect(sharedPhrase).not.toContain("0회 언급");

    const goseongGn = live.detailsBySlug["gyeongnam-goseong-gun"];
    expect(formatAdminRegionTitle(goseongGn)).toBe("고성군 (경남)");
    expect(buildShareCopy(goseongGn, live.period, live.models.length, false)).toContain("고성군(경남)");
    expect(buildTileAriaLabel(goseongGn, live.period, false)).toContain("고성군 (경남)");
    const ambPhrase = formatEvidencePhrase(goseongGn, live.period, live.models.length, false);
    expect(ambPhrase).toContain("판정 보류");
    expect(ambPhrase).toContain("이름이 다른 곳이나 일반 낱말과 겹침");
    expect(ambPhrase).not.toContain("0회 언급");
  });

  it("no_question·insufficient_data 상태에는 절대 0회를 표시하지 않는다", () => {
    expect(formatStatusLabel("no_question", null)).toBe("조사 질문 없음");
    expect(formatStatusLabel("no_question", 0)).toBe("조사 질문 없음");
    expect(formatStatusLabel("insufficient_data", null)).toBe("판정 보류");
    expect(formatStatusLabel("insufficient_data", 0)).toBe("판정 보류");
    expect(formatMetricMention({ status: "no_question", mentionCount: null })).toBe("—");
    expect(formatMetricMention({ status: "insufficient_data", mentionCount: null })).toBe("보류");
  });

  it("silent 상태 근거 문구는 항상 질문 수·기간·AI 수를 병기한다", () => {
    const phrase = formatEvidencePhrase(
      {
        status: "silent",
        mentionCount: 0,
        askedQuestionsCount: 120,
        validAnswersCount: 702,
        expectedAnswersCount: 720,
      },
      { displayRange: "2026.12.13~2026.12.19" },
      6,
      true,
    );
    expect(phrase).toContain("[예시 데이터]");
    expect(phrase).toContain("질문 120개");
    expect(phrase).toContain("2026.12.13~2026.12.19");
    expect(hasRequiredEvidence(phrase)).toBe(true);
    expect(findForbiddenExpressions(phrase)).toEqual([]);
  });

  it("근거 없는 0회 언급 표현을 탐지한다", () => {
    expect(hasRequiredEvidence("이 지역은 AI에서 한 번도 안 나옴")).toBe(false);
    expect(hasRequiredEvidence("0회 언급 지역")).toBe(false);
    expect(hasRequiredEvidence("질문 120개 · 2026.12.13~2026.12.19 기준 0회 언급")).toBe(true);
    expect(hasRequiredEvidence("질문 80개 · 12.13~12.19 기준 0회 언급")).toBe(true);
  });

  it("금지 표현을 정확히 탐지한다", () => {
    expect(findForbiddenExpressions("AI가 모르는 도시 인기순 정렬")).toEqual([
      "AI가 모르는 도시",
      "인기순",
    ]);
    expect(findForbiddenExpressions("GenRank가 누락한 버려진 동네")).toEqual([
      "버려진 동네",
      "GenRank가 누락",
    ]);
    expect(findForbiddenExpressions(NON_RANK_DISCLAIMER)).toEqual([]);
  });

  it("공유 복사 문구에 예시 표시·질문 수·기간·출처·순위 오해 방지가 모두 포함된다", () => {
    const dataset = getDataset("sample");
    const sangol = dataset.detailsBySlug["sample-sangol"];
    const copy = buildShareCopy(sangol, dataset.period, dataset.models.length, true);
    expect(copy).toContain("[예시 데이터]");
    expect(copy).toContain("120개");
    expect(copy).toContain(dataset.period.displayRange);
    expect(copy).toContain(REQUIRED_ATTRIBUTION);
    expect(copy).toContain("품질·판매 순위가 아닙니다");
    expect(findForbiddenExpressions(copy)).toEqual([]);
  });

  it("no_question 타일 공유 문구에도 0회 언급이 들어가지 않는다", () => {
    const dataset = getDataset("sample");
    const pureun = dataset.detailsBySlug["sample-pureunseom"];
    const copy = buildShareCopy(pureun, dataset.period, dataset.models.length, true);
    expect(copy).not.toContain("0회 언급");
    expect(copy).toContain("대상 질문이 없어");
    expect(copy).toContain(REQUIRED_ATTRIBUTION);
  });

  it("비밀값 패턴을 탐지하고 예시 데이터셋에는 시크릿이 0건이다", () => {
    const dataset = getDataset("sample");
    expect(findSecretLeaks(JSON.stringify(dataset))).toEqual([]);
    expect(findSecretLeaks('{"token":"grk_dummy123"}')).toContain("grk_ prefix");
    expect(findSecretLeaks('{"h":"Bearer abc"}')).toContain("Bearer token");
  });

  it("타일 스크린리더 이름과 GenRank 공개 여부를 정확히 생성한다", () => {
    const dataset = getDataset("sample");
    const tile = dataset.tiles[0];
    const aria = buildTileAriaLabel(tile, dataset.period, true);
    expect(aria).toContain(tile.nameKo);
    expect(aria).toContain(tile.sidoName);
    expect(aria).toContain("조용한 마을 (이름 0회)");
    expect(aria).toContain("예시 데이터");
    expect(formatGenrankPublished(true)).toBe("게시됨");
    expect(formatGenrankPublished(false)).toBe("미게시");
    expect(formatGenrankPublished(null)).toBe("확인 안 됨");
  });

  it("no_question의 mentionCount가 0으로 오염되면 불변식 검사가 실패한다", () => {
    const dataset = structuredClone(getDataset("sample"));
    const target = dataset.tiles.find((t) => t.status === "no_question");
    if (!target) throw new Error("테스트 데이터에 no_question 타일이 없습니다.");
    target.mentionCount = 0;
    const errors = validateDatasetInvariants(dataset);
    expect(errors.some((e) => e.includes("mentionCount는 반드시 null"))).toBe(true);
  });
});
