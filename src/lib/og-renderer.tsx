import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import {
  NON_RANK_DISCLAIMER,
  REQUIRED_ATTRIBUTION,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";
import { STATUS_META } from "@/lib/status-meta";
import type {
  PeriodInfo,
  SigunguDetail,
  SigunguTile,
} from "@/types/silent-village";

let cachedBoldFont: ArrayBuffer | null = null;
let cachedRegularFont: ArrayBuffer | null = null;

async function loadGalmuriFonts(): Promise<
  Array<{ name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }>
> {
  const fonts: Array<{
    name: string;
    data: ArrayBuffer;
    weight: 400 | 700;
    style: "normal";
  }> = [];

  try {
    if (!cachedBoldFont) {
      const buf = await readFile(
        path.join(process.cwd(), "node_modules/galmuri/dist/Galmuri11-Bold.ttf"),
      );
      cachedBoldFont = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
    fonts.push({
      name: "Galmuri11",
      data: cachedBoldFont,
      weight: 700,
      style: "normal",
    });

    if (!cachedRegularFont) {
      const buf = await readFile(
        path.join(process.cwd(), "node_modules/galmuri/dist/Galmuri11.ttf"),
      );
      cachedRegularFont = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
    fonts.push({
      name: "Galmuri11",
      data: cachedRegularFont,
      weight: 400,
      style: "normal",
    });
  } catch {
    // 폰트 파일을 읽지 못해도 응답 자체는 중단하지 않고 기본 폰트로 폴백
  }

  return fonts;
}

export interface ServerCardOptions {
  detail: SigunguDetail;
  allTiles: readonly SigunguTile[];
  dimensions: { cols: number; rows: number };
  period: PeriodInfo;
  modelCount: number;
  isSample: boolean;
  ratio: "portrait" | "landscape";
}

export function buildServerCardElement(options: ServerCardOptions) {
  const { detail, allTiles, dimensions, period, modelCount, isSample, ratio } = options;
  const sidoShortName = getSidoShortName(detail);
  const statusMeta = STATUS_META[detail.status];
  const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;

  const byCoord = new Map(allTiles.map((t) => [`${t.grid.col}:${t.grid.row}`, t]));
  const rows: Array<Array<SigunguTile | null>> = [];
  for (let r = 0; r < dimensions.rows; r += 1) {
    const rowItems: Array<SigunguTile | null> = [];
    for (let c = 0; c < dimensions.cols; c += 1) {
      rowItems.push(byCoord.get(`${c}:${r}`) ?? null);
    }
    rows.push(rowItems);
  }

  const isCompact = dimensions.cols > 6;
  const hasDomesticSplit =
    !isSample &&
    typeof detail.domesticAskedQuestionsCount === "number" &&
    detail.domesticAskedQuestionsCount !== detail.askedQuestionsCount;
  const qPart = hasDomesticSplit
    ? `국내 질문 ${detail.domesticAskedQuestionsCount}개(전체 ${detail.askedQuestionsCount}개)`
    : `질문 ${detail.askedQuestionsCount}개`;

  const isSharedGeo =
    detail.caveatCodes.includes("SHARED_GEO_PENDING") || (detail.sharedGeoCount ?? 0) > 0;
  const isHomonym =
    detail.caveatCodes.includes("HOMONYM_CHECK_PENDING") || (detail.ambiguousCount ?? 0) > 0;
  const evidenceLine =
    detail.status === "no_question"
      ? `집계 기간 ${period.displayRange} · 대상 질문 없음`
      : detail.status === "landmark_only"
        ? `이번 조사 · 지역명 0회 · 관광지(${detail.matchedLandmarks?.slice(0, 2).join("·") ?? "명소"})만 ${detail.landmarkMentionCount ?? 0}회\n${qPart} · ${period.displayRange} · ${aiLabel}`
        : detail.status === "insufficient_data"
          ? isSharedGeo
            ? `이번 조사 · ${qPart}\n${period.displayRange} · 겹치는 산·강(${detail.sharedGeoNames?.slice(0, 3).join("·") ?? ""}) 포함 보류`
            : isHomonym
              ? `이번 조사 · ${qPart}\n${period.displayRange} · 이름이 다른 곳이나 일반 낱말과 겹침`
              : `${qPart} · ${period.displayRange}\n유효 ${detail.validAnswersCount}/${detail.expectedAnswersCount}건 · 판정 보류`
          : hasDomesticSplit
            ? `이번 조사 · ${qPart}\n${period.displayRange} · ${aiLabel} · 답변 ${detail.validAnswersCount}건`
            : `${qPart} · ${period.displayRange} · ${aiLabel} · 유효 답변 ${detail.validAnswersCount}건`;
  const evidenceLines = evidenceLine.split("\n");

  const miniCellSize = isCompact
    ? ratio === "portrait"
      ? 14
      : 11
    : ratio === "portrait"
      ? 62
      : 48;
  const miniGap = isCompact ? 2 : ratio === "portrait" ? 8 : 6;

  const miniMapNode = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: `${miniGap}px`,
        padding: isCompact ? "12px" : "16px",
        backgroundColor: "#F6F2E8",
        border: "3px solid #9E937F",
      }}
    >
      {rows.map((rowItems, rIdx) => (
        <div key={`r-${rIdx}`} style={{ display: "flex", gap: `${miniGap}px` }}>
          {rowItems.map((tile, cIdx) => {
            if (!tile) {
              return (
                <div
                  key={`c-${rIdx}-${cIdx}`}
                  style={{
                    width: `${miniCellSize}px`,
                    height: `${miniCellSize}px`,
                    backgroundColor: isCompact ? "transparent" : "rgba(255,253,248,0.65)",
                    border: isCompact ? "none" : "1px solid #C8BFA8",
                  }}
                />
              );
            }
            const tMeta = STATUS_META[tile.status];
            const isTarget = tile.slug === detail.slug;
            return (
              <div
                key={tile.slug}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: `${miniCellSize}px`,
                  height: `${miniCellSize}px`,
                  backgroundColor: tMeta.bgColor,
                  color: tMeta.textColor,
                  border: isTarget
                    ? `${isCompact ? 3 : 5}px solid #B84A32`
                    : `${isCompact ? 1 : 2}px solid ${tMeta.borderColor}`,
                  opacity: isTarget ? 1 : isCompact ? 0.65 : 0.5,
                  fontSize: ratio === "portrait" ? "24px" : "20px",
                  fontWeight: 700,
                }}
              >
                {isCompact ? "" : tMeta.symbol}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  const width = ratio === "portrait" ? 1080 : 1200;
  const height = ratio === "portrait" ? 1350 : 630;

  return (
    <div
      style={{
        display: "flex",
        width: `${width}px`,
        height: `${height}px`,
        backgroundColor: "#F6F2E8",
        padding: ratio === "portrait" ? "48px" : "36px",
        fontFamily: "Galmuri11, sans-serif",
        color: "#1B2421",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          backgroundColor: "#FFFDF8",
          border: "6px solid #1B2421",
          padding: ratio === "portrait" ? "44px" : "38px",
        }}
      >
        {/* 상단 브랜드 + 예시 워터마크 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", fontSize: "26px", fontWeight: 700, color: "#4F5B56" }}>
            말 없는 마을
          </div>
          {isSample && (
            <div
              style={{
                display: "flex",
                padding: "8px 18px",
                backgroundColor: "#FDECC8",
                border: "3px solid #A85E0A",
                color: "#6E3700",
                fontSize: "22px",
                fontWeight: 700,
              }}
            >
              예시 데이터 · 화면 미리보기
            </div>
          )}
        </div>

        {/* 본문 */}
        {ratio === "portrait" ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: "24px",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                width: "100%",
                justifyContent: "center",
                paddingBottom: "8px",
              }}
            >
              {miniMapNode}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
              <div style={{ display: "flex", fontSize: "28px", color: "#4F5B56", fontWeight: 700 }}>
                {sidoShortName}
              </div>
              <div style={{ display: "flex", fontSize: "62px", fontWeight: 700 }}>
                {detail.nameKo}
              </div>
            </div>
            <div style={{ display: "flex", width: "100%", height: "4px", backgroundColor: "#1B2421" }} />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                width: "100%",
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: "14px 24px",
                  backgroundColor: statusMeta.bgColor,
                  border: `3px solid ${statusMeta.borderColor}`,
                  color: statusMeta.textColor,
                  fontSize: "26px",
                  fontWeight: 700,
                }}
              >
                {`${statusMeta.symbol} ${formatStatusLabel(detail.status, detail.mentionCount, detail.landmarkMentionCount)}`}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: formatMetricMention(detail).length >= 5 ? "46px" : "60px",
                  fontWeight: 700,
                }}
              >
                {formatMetricMention(detail)}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                fontSize: "24px",
                fontWeight: 700,
                color: "#3E4A45",
              }}
            >
              {evidenceLines.map((line, i) => (
                <div key={i} style={{ display: "flex" }}>
                  {line}
                </div>
              ))}
            </div>
            {detail.weekendCourse && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  width: "100%",
                  backgroundColor: "#F6F2E8",
                  borderLeft: "10px solid #B84A32",
                  padding: "20px 24px",
                }}
              >
                <div style={{ display: "flex", fontSize: "22px", color: "#8E3623", fontWeight: 700 }}>
                  {`${detail.weekendCourse.sourceLabel} · ${detail.weekendCourse.durationLabel}`}
                </div>
                <div style={{ display: "flex", fontSize: "28px", fontWeight: 700 }}>
                  {detail.weekendCourse.title}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "42px",
              width: "100%",
            }}
          >
            {miniMapNode}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px", flex: 1 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "24px", color: "#4F5B56", fontWeight: 700 }}>
                  {sidoShortName}
                </div>
                <div style={{ display: "flex", fontSize: "52px", fontWeight: 700 }}>
                  {detail.nameKo}
                </div>
              </div>
              <div style={{ display: "flex", width: "100%", height: "4px", backgroundColor: "#1B2421" }} />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    padding: "10px 18px",
                    backgroundColor: statusMeta.bgColor,
                    border: `3px solid ${statusMeta.borderColor}`,
                    color: statusMeta.textColor,
                    fontSize: "22px",
                    fontWeight: 700,
                  }}
                >
                  {`${statusMeta.symbol} ${formatStatusLabel(detail.status, detail.mentionCount, detail.landmarkMentionCount)}`}
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: formatMetricMention(detail).length >= 5 ? "38px" : "48px",
                    fontWeight: 700,
                  }}
                >
                  {formatMetricMention(detail)}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  fontSize: "21px",
                  fontWeight: 700,
                  color: "#3E4A45",
                }}
              >
                {evidenceLines.map((line, i) => (
                  <div key={i} style={{ display: "flex" }}>
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 하단 출처 & 면책 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            gap: "16px",
            paddingTop: "18px",
            borderTop: "2px dashed #9E937F",
            fontSize: ratio === "portrait" ? "17px" : "16px",
            color: "#4F5B56",
            fontWeight: 700,
          }}
        >
          <div style={{ display: "flex", flexShrink: 1 }}>{`※ ${NON_RANK_DISCLAIMER}`}</div>
          <div style={{ display: "flex", color: "#1B2421", flexShrink: 0 }}>{REQUIRED_ATTRIBUTION}</div>
        </div>
      </div>
    </div>
  );
}

export async function buildServerCardResponse(
  options: ServerCardOptions,
): Promise<ImageResponse> {
  const width = options.ratio === "portrait" ? 1080 : 1200;
  const height = options.ratio === "portrait" ? 1350 : 630;
  const fonts = await loadGalmuriFonts();
  const element = buildServerCardElement(options);

  return new ImageResponse(element, {
    width,
    height,
    fonts,
  });
}
