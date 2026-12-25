import { describe, expect, it } from "vitest";
import { getDataset, getEffectiveGridDimensions, getGridMetadata, getSidoOptions } from "@/lib/dataset-adapter";
import { buildServerCardElement, buildServerCardResponse } from "@/lib/og-renderer";
import {
  SIDO_SHORT_NAME_BY_CODE,
  SIDO_SHORT_NAME_BY_FULL_NAME,
  STANDARD_SIDO_ENTRIES,
  STANDARD_SIDO_SHORT_NAMES,
  getSidoShortName,
} from "@/lib/sido";

const EXPECTED_SHORT_NAMES = [
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "전남",
  "경북",
  "경남",
  "제주",
] as const;

describe("시·도 줄임말 단일 대응표", () => {
  it("표준 17개 시·도 목록과 대응표를 정확히 정의한다", () => {
    expect(STANDARD_SIDO_ENTRIES).toHaveLength(17);
    expect(STANDARD_SIDO_SHORT_NAMES).toEqual(EXPECTED_SHORT_NAMES);
    expect(Object.keys(SIDO_SHORT_NAME_BY_CODE)).toHaveLength(17);
  });

  it("실데이터의 시·도 개수가 17개이고 대응표에서 빠진 시·도가 없다", () => {
    const live = getDataset("live");
    const uniqueCodes = new Set(live.tiles.map((t) => t.sidoCode));
    const uniqueNames = new Set(live.tiles.map((t) => t.sidoName));

    expect(uniqueCodes.size).toBe(17);
    expect(uniqueNames.size).toBe(17);

    for (const tile of live.tiles) {
      expect(SIDO_SHORT_NAME_BY_CODE).toHaveProperty(tile.sidoCode);
      expect(SIDO_SHORT_NAME_BY_FULL_NAME).toHaveProperty(tile.sidoName);

      const byCode = getSidoShortName({ sidoCode: tile.sidoCode, sidoName: tile.sidoName });
      const byFullName = getSidoShortName(tile.sidoName);
      expect(byCode).toBe(byFullName);
      expect(EXPECTED_SHORT_NAMES).toContain(byCode);
      expect(["경상남", "경상북", "전라남", "전라북", "충청남", "충청북"]).not.toContain(byCode);
    }
  });

  it("getSidoOptions('live')가 17개 표준 줄임말을 빠짐없이 반환한다", () => {
    const options = getSidoOptions("live");
    expect(options).toHaveLength(17);
    expect(options.map((o) => o.shortName)).toEqual(EXPECTED_SHORT_NAMES);
    expect(options.reduce((sum, o) => sum + o.count, 0)).toBe(229);
  });

  it("개편 전후 정식 명칭과 예시 데이터 표기를 일관되게 처리한다", () => {
    expect(getSidoShortName("경상남도")).toBe("경남");
    expect(getSidoShortName("경상북도")).toBe("경북");
    expect(getSidoShortName("전라남도")).toBe("전남");
    expect(getSidoShortName("전북특별자치도")).toBe("전북");
    expect(getSidoShortName("전라북도")).toBe("전북");
    expect(getSidoShortName("충청북도")).toBe("충북");
    expect(getSidoShortName("충청남도")).toBe("충남");
    expect(getSidoShortName("강원도")).toBe("강원");
    expect(getSidoShortName({ sidoCode: "SAMPLE-GW", sidoName: "예시강원" })).toBe("예시강원");
    expect(
      getSidoShortName({ sidoCode: "SAMPLE-GW", sidoName: "예시강원" }, { stripSamplePrefix: true }),
    ).toBe("강원");
  });

  it("OG 이미지 및 서버 카드 PNG 응답이 정상 생성된다", async () => {
    const live = getDataset("live");
    const grid = getGridMetadata("live");
    const dimensions = getEffectiveGridDimensions(live.tiles, grid);
    const detail = live.detailsBySlug["gyeongnam-goseong-gun"];

    const ogTreeText = JSON.stringify(
      buildServerCardElement({
        detail,
        allTiles: live.tiles,
        dimensions,
        period: live.period,
        modelCount: live.models.length,
        isSample: false,
        ratio: "landscape",
      }),
    );
    expect(ogTreeText).toContain("경남");
    expect(ogTreeText).not.toContain("경상남도");
    expect(ogTreeText).not.toContain("경상남");

    const ogRes = await buildServerCardResponse({
      detail,
      allTiles: live.tiles,
      dimensions,
      period: live.period,
      modelCount: live.models.length,
      isSample: false,
      ratio: "landscape",
    });
    expect(ogRes.status).toBe(200);
    expect(ogRes.headers.get("content-type")).toContain("image/png");

    const cardRes = await buildServerCardResponse({
      detail,
      allTiles: live.tiles,
      dimensions,
      period: live.period,
      modelCount: live.models.length,
      isSample: false,
      ratio: "portrait",
    });
    expect(cardRes.status).toBe(200);
    expect(cardRes.headers.get("content-type")).toContain("image/png");
  });
});
