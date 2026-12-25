import { describe, expect, it } from "vitest";
import { getAllTiles } from "@/lib/dataset-adapter";
import {
  SORT_OPTION_LABELS,
  filterRegions,
  hasDuplicateName,
  pickRandomSilentTile,
  sortRegions,
} from "@/lib/region-filter";

describe("region-filter", () => {
  const tiles = getAllTiles("sample");

  it("상태 필터로 silent·landmark_only 지역을 정확히 분리하며 다른 상태를 섞지 않는다", () => {
    const result = filterRegions(tiles, {
      status: "silent",
      sidoCode: "all",
      query: "",
    });
    expect(result).toHaveLength(2);
    expect(result.every((t) => t.status === "silent")).toBe(true);

    const liveTiles = getAllTiles("live");
    const liveLandmark = filterRegions(liveTiles, {
      status: "landmark_only",
      sidoCode: "all",
      query: "",
    });
    expect(liveLandmark).toHaveLength(11);
    expect(liveLandmark.every((t) => t.status === "landmark_only")).toBe(true);

    const sortedLandmark = sortRegions(liveLandmark, "mentions_desc");
    expect(sortedLandmark[0].slug).toBe("busan-saha-gu");
    expect(sortedLandmark[0].landmarkMentionCount).toBe(9);
  });

  it("검색어는 시군구명·시도명 부분 일치를 지원한다", () => {
    const byName = filterRegions(tiles, { status: "all", sidoCode: "all", query: "산골" });
    expect(byName.map((t) => t.slug)).toEqual(["sample-sangol"]);

    const bySido = filterRegions(tiles, { status: "all", sidoCode: "all", query: "예시강원" });
    expect(bySido).toHaveLength(2);

    const empty = filterRegions(tiles, { status: "all", sidoCode: "all", query: "없는마을" });
    expect(empty).toHaveLength(0);

    const liveTiles = getAllTiles("live");
    const byShortGyeongnam = filterRegions(liveTiles, { status: "all", sidoCode: "all", query: "경남" });
    expect(byShortGyeongnam).toHaveLength(18);
    expect(byShortGyeongnam.every((t) => t.sidoCode === "GN")).toBe(true);

    const byShortChungbuk = filterRegions(liveTiles, { status: "all", sidoCode: "all", query: "충북 단양" });
    expect(byShortChungbuk.map((t) => t.slug)).toEqual(["chungbuk-danyang-gun"]);
  });

  it("언급 횟수 정렬 시 null 지역은 항상 맨 뒤로 보낸다", () => {
    const asc = sortRegions(tiles, "mentions_asc");
    expect(asc[0].mentionCount).toBe(0);
    expect(asc.slice(-2).every((t) => t.mentionCount === null)).toBe(true);

    const desc = sortRegions(tiles, "mentions_desc");
    expect(desc[0].mentionCount).toBe(18);
    expect(desc.slice(-2).every((t) => t.mentionCount === null)).toBe(true);
  });

  it("금지된 정렬 옵션(인기순·품질순·추천순)이 없다", () => {
    const labels = Object.values(SORT_OPTION_LABELS).join(" ");
    expect(labels).not.toContain("인기순");
    expect(labels).not.toContain("품질순");
    expect(labels).not.toContain("추천순");
  });

  it("랜덤 조용한 마을 선택은 silent 대상 중 시·군을 우선하고 대상이 없으면 null 을 반환한다", () => {
    const picked = pickRandomSilentTile(tiles, 0.9);
    expect(picked?.status).toBe("silent");

    const liveTiles = getAllTiles("live");
    for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
      const livePicked = pickRandomSilentTile(liveTiles, r);
      expect(livePicked?.status).toBe("silent");
      expect(livePicked?.adminType).not.toBe("gu");
    }

    const nonSilent = tiles.filter((t) => t.status !== "silent");
    expect(pickRandomSilentTile(nonSilent, 0.2)).toBeNull();
  });

  it("동명이지역 판별 헬퍼가 동작한다", () => {
    expect(hasDuplicateName(tiles, "예시산골군")).toBe(false);
    const dupTiles = [
      ...tiles,
      { ...tiles[0], slug: "dup-sangol", sidoCode: "SAMPLE-GN", sidoName: "예시경남" },
    ];
    expect(hasDuplicateName(dupTiles, "예시산골군")).toBe(true);
  });
});
