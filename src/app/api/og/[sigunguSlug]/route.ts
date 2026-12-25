import { NextResponse } from "next/server";
import {
  getDataset,
  getEffectiveGridDimensions,
  getGridMetadata,
  getRegionDetail,
} from "@/lib/dataset-adapter";
import { buildServerCardResponse } from "@/lib/og-renderer";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sigunguSlug: string }> },
) {
  const { sigunguSlug } = await context.params;
  const dataset = getDataset();
  const detail = getRegionDetail(sigunguSlug);
  if (!detail) {
    return NextResponse.json({ error: "등록되지 않은 시군구입니다." }, { status: 404 });
  }
  const grid = getGridMetadata();
  const dimensions = getEffectiveGridDimensions(dataset.tiles, grid);
  return buildServerCardResponse({
    detail,
    allTiles: dataset.tiles,
    dimensions,
    period: dataset.period,
    modelCount: dataset.models.length,
    isSample: dataset.isSample,
    ratio: "landscape",
  });
}
