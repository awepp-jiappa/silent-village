import { describe, expect, it } from "vitest";
import {
  getAllRegionSlugs,
  getAllTiles,
  getDataset,
  getDatasetAdapter,
  getEffectiveGridDimensions,
  getGridMetadata,
  getNeighborTiles,
  getRegionDetail,
  getSidoOptions,
  resolveDataMode,
} from "@/lib/dataset-adapter";

describe("dataset-adapter", () => {
  it("기본 모드는 live 이고 sample 문자열일 때만 sample 로 분기한다", () => {
    expect(resolveDataMode(undefined)).toBe("live");
    expect(resolveDataMode("live")).toBe("live");
    expect(resolveDataMode("sample")).toBe("sample");
  });

  it("live 데이터셋이 전국 229개 시군구와 국내 46 / 전체 60 질문 집계를 정확히 로드한다", () => {
    const live = getDataset("live");
    expect(live.dataMode).toBe("live");
    expect(live.isSample).toBe(false);
    expect(live.displayBadge).toBeNull();
    expect(live.coverage.totalSigungu).toBe(229);
    expect(live.coverage.askedQuestionsTotal).toBe(60);
    expect(live.coverage.domesticQuestionsTotal).toBe(46);
    expect(live.coverage.overseasQuestionsTotal).toBe(14);
    expect(live.coverage.validAnswersTotal).toBe(360);
    expect(live.coverage.countsByStatus).toEqual({
      silent: 13,
      landmark_only: 11,
      low: 93,
      active: 44,
      no_question: 0,
      insufficient_data: 68,
    });
    expect(live.coverage.sigunSummary).toEqual({
      total: 160,
      silent: 9,
      landmarkOnly: 4,
      low: 67,
      active: 39,
      insufficientData: 41,
    });
    expect(live.coverage.guSummary).toEqual({
      total: 69,
      silent: 4,
      landmarkOnly: 7,
      low: 26,
      active: 5,
      insufficientData: 27,
    });

    const liveGrid = getGridMetadata("live");
    expect(liveGrid.kind).toBe("national_sigungu_grid");
    expect(liveGrid.dimensions).toEqual({ cols: 16, rows: 23 });
    expect(liveGrid.source).toBe("자체 제작 타일 지도(실제 경계 아님)");
  });

  it("live 상세는 근거 없는 코스 대신 지도 검색 링크 2개를 제공하고 답변 원문 키를 포함하지 않는다", () => {
    const live = getDataset("live");
    const serialized = JSON.stringify(live);
    expect(serialized).not.toContain("response_text");
    const pyeongtaek = getRegionDetail("gyeonggi-pyeongtaek-si", "live");
    expect(pyeongtaek).not.toBeNull();
    expect(pyeongtaek!.status).toBe("silent");
    expect(pyeongtaek!.mentionCount).toBe(0);
    expect(pyeongtaek!.weekendCourse).toBeNull();
    expect(pyeongtaek!.externalSearchLinks?.map((l) => l.provider)).toEqual([
      "kakaomap",
      "naver",
    ]);

    const yanggu = getRegionDetail("gangwon-yanggu-gun", "live");
    expect(yanggu).not.toBeNull();
    expect(yanggu!.status).toBe("insufficient_data");
    expect(yanggu!.mentionCount).toBeNull();
    expect(yanggu!.caveatCodes).toContain("SHARED_GEO_PENDING");
    expect(yanggu!.sharedGeoNames).toContain("소양강");

    const goseongGn = getRegionDetail("gyeongnam-goseong-gun", "live");
    expect(goseongGn?.status).toBe("insufficient_data");
    expect(goseongGn?.mentionCount).toBeNull();

    const anyang = getRegionDetail("gyeonggi-anyang-si", "live");
    expect(anyang?.status).toBe("insufficient_data");
    expect(anyang?.mentionCount).toBeNull();
    expect(anyang?.caveatCodes).toContain("SHARED_GEO_PENDING");

    const ongjin = getRegionDetail("incheon-ongjin-gun", "live");
    expect(ongjin?.status).toBe("landmark_only");
    expect(ongjin?.mentionCount).toBe(0);
    expect(ongjin?.landmarkMentionCount).toBe(2);
    expect(ongjin?.matchedLandmarks).toContain("영흥도");

    const okcheon = getRegionDetail("chungbuk-okcheon-gun", "live");
    expect(okcheon?.status).toBe("landmark_only");
    expect(okcheon?.landmarkMentionCount).toBe(1);

    const gyeryong = getRegionDetail("chungnam-gyeryong-si", "live");
    expect(gyeryong?.status).toBe("insufficient_data");
    expect(gyeryong?.caveatCodes).toContain("SHARED_GEO_PENDING");

    const ansan = getRegionDetail("gyeonggi-ansan-si", "live");
    expect(ansan?.status).toBe("insufficient_data");
    expect(ansan?.mentionCount).toBeNull();

    const taebaek = getRegionDetail("gangwon-taebaek-si", "live");
    expect(taebaek?.status).toBe("low");
    expect(taebaek?.mentionCount).toBe(3);

    const gwanak = getRegionDetail("seoul-gwanak-gu", "live");
    expect(gwanak?.status).toBe("landmark_only");
    expect(gwanak?.mentionCount).toBe(0);
    expect(gwanak?.landmarkMentionCount).toBe(1);

    const dobong = getRegionDetail("seoul-dobong-gu", "live");
    expect(dobong?.status).toBe("low");
    expect(dobong?.mentionCount).toBe(1);
  });

  it("sample 모드는 6개의 가상 시군구와 5개 상태 전부를 로드한다", () => {
    const tiles = getAllTiles("sample");
    expect(tiles).toHaveLength(6);
    const statuses = new Set(tiles.map((t) => t.status));
    expect(statuses.has("silent")).toBe(true);
    expect(statuses.has("low")).toBe(true);
    expect(statuses.has("active")).toBe(true);
    expect(statuses.has("no_question")).toBe(true);
    expect(statuses.has("insufficient_data")).toBe(true);
  });

  it("published: false, true, null 상태를 모두 포함한다", () => {
    const values = new Set(getAllTiles("sample").map((t) => t.genrankPublished));
    expect(values.has(false)).toBe(true);
    expect(values.has(true)).toBe(true);
    expect(values.has(null)).toBe(true);
  });

  it("live 어댑터가 정상 동작하며 격자 차원을 반환한다", () => {
    const liveAdapter = getDatasetAdapter("live");
    expect(liveAdapter.mode).toBe("live");
    expect(liveAdapter.loadDataset().tiles).toHaveLength(229);
    expect(liveAdapter.loadGridMetadata().dimensions).toEqual({ cols: 16, rows: 23 });
  });

  it("격자 메타데이터에 출처·기준일·미확정 행정구역('확인 안 됨')이 포함된다", () => {
    const grid = getGridMetadata("sample");
    expect(grid.source).toContain("sample-dataset.example.json");
    expect(grid.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(grid.isRealCoordinate).toBe(false);
    expect(grid.unconfirmedAdminRegions.length).toBeGreaterThan(0);
    expect(grid.unconfirmedAdminRegions.every((r) => r.status === "확인 안 됨")).toBe(true);

    const dims = getEffectiveGridDimensions(getAllTiles("sample"), grid);
    expect(dims).toEqual({ cols: 4, rows: 4 });
  });

  it("없는 slug 는 null 을 반환하고 있는 slug 의 상세·이웃을 반환한다", () => {
    expect(getRegionDetail("does-not-exist", "sample")).toBeNull();
    const sangol = getRegionDetail("sample-sangol", "sample");
    expect(sangol).not.toBeNull();
    expect(getNeighborTiles(sangol!, "sample").length).toBe(2);
    expect(getAllRegionSlugs("sample")).toContain("sample-sangol");
    expect(getSidoOptions("sample").length).toBe(5);
    expect(getDataset("sample").displayBadge).toBe("예시 데이터");
  });
});
