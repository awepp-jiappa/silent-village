import {
  NON_RANK_DISCLAIMER,
  REQUIRED_ATTRIBUTION,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";
import { STATUS_META } from "@/lib/status-meta";
import type { PeriodInfo, SigunguDetail, SigunguTile } from "@/types/silent-village";

interface DrawCardOptions {
  detail: SigunguDetail;
  allTiles: readonly SigunguTile[];
  dimensions: { cols: number; rows: number };
  period: PeriodInfo;
  modelCount: number;
  isSample: boolean;
  ratio: "portrait" | "landscape";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStatusGlyph(
  ctx: CanvasRenderingContext2D,
  status: SigunguTile["status"],
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.28);

  if (status === "silent") {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  } else if (status === "landmark_only") {
    const d = r * 0.78;
    ctx.beginPath();
    ctx.moveTo(cx, cy - d);
    ctx.lineTo(cx + d, cy);
    ctx.lineTo(cx, cy + d);
    ctx.lineTo(cx - d, cy);
    ctx.closePath();
    ctx.stroke();
  } else if (status === "low") {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();
  } else if (status === "active") {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.76, 0, Math.PI * 2);
    ctx.fill();
  } else if (status === "no_question") {
    ctx.fillRect(cx - r * 0.75, cy - r * 0.16, r * 1.5, r * 0.32);
  } else {
    ctx.font = `800 ${Math.round(r * 1.55)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", cx, cy + 1);
  }
  ctx.restore();
}

function drawMiniMap(
  ctx: CanvasRenderingContext2D,
  options: {
    x: number;
    y: number;
    size: number;
    allTiles: readonly SigunguTile[];
    targetSlug: string;
    dimensions: { cols: number; rows: number };
  },
) {
  const { x, y, size, allTiles, targetSlug, dimensions } = options;
  const cols = dimensions.cols;
  const rows = dimensions.rows;
  const isCompact = cols > 6;
  const pad = isCompact ? 14 : 16;
  const gap = isCompact ? 2 : 8;
  const avail = size - pad * 2;
  const cellSize = Math.min(
    (avail - gap * (cols - 1)) / cols,
    (avail - gap * (rows - 1)) / rows,
  );
  const gridW = cellSize * cols + gap * (cols - 1);
  const gridH = cellSize * rows + gap * (rows - 1);
  const startX = x + (size - gridW) / 2;
  const startY = y + (size - gridH) / 2;

  ctx.save();
  ctx.fillStyle = "#F6F2E8";
  ctx.strokeStyle = "#9E937F";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, x, y, size, size, 4);
  ctx.fill();
  ctx.stroke();

  const byCoord = new Map(allTiles.map((t) => [`${t.grid.col}:${t.grid.row}`, t]));

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cx = startX + col * (cellSize + gap);
      const cy = startY + row * (cellSize + gap);
      const tile = byCoord.get(`${col}:${row}`);

      if (!tile) {
        if (!isCompact) {
          ctx.fillStyle = "rgba(255, 253, 248, 0.55)";
          ctx.strokeStyle = "rgba(125, 116, 102, 0.3)";
          ctx.lineWidth = 1.5;
          ctx.fillRect(cx, cy, cellSize, cellSize);
          ctx.strokeRect(cx, cy, cellSize, cellSize);
        }
        continue;
      }

      const meta = STATUS_META[tile.status];
      const isTarget = tile.slug === targetSlug;
      ctx.save();
      ctx.globalAlpha = isTarget ? 1 : isCompact ? 0.72 : 0.48;
      ctx.fillStyle = meta.bgColor;
      ctx.fillRect(cx, cy, cellSize, cellSize);
      ctx.strokeStyle = isTarget ? "#B84A32" : meta.borderColor;
      ctx.lineWidth = isTarget ? (isCompact ? 4 : 6) : isCompact ? 1 : 2.5;
      if (meta.borderStyle === "dashed" && !isTarget) {
        ctx.setLineDash([4, 3]);
      }
      ctx.strokeRect(cx, cy, cellSize, cellSize);
      ctx.setLineDash([]);
      if (!isCompact) {
        drawStatusGlyph(ctx, tile.status, cx + cellSize / 2, cy + cellSize / 2, cellSize * 0.3, meta.textColor);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * 클라이언트 HTML5 Canvas로 공유 카드 PNG(1080×1350 또는 1200×630)를 생성한다.
 * 브라우저에 로드된 한글 폰트를 직접 쓰므로 한글 깨짐(네모)이 없다.
 */
export async function renderShareCardPngBlob(options: DrawCardOptions): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = options.ratio === "portrait" ? 1080 : 1200;
  const height = options.ratio === "portrait" ? 1350 : 630;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D 컨텍스트를 생성하지 못했습니다.");
  }

  const fontStack = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
  const { detail, period, modelCount, isSample, ratio } = options;
  const sidoShortName = getSidoShortName(detail);
  const meta = STATUS_META[detail.status];
  const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;

  // 한지 배경 + 도트 그리드
  ctx.fillStyle = "#F6F2E8";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(79, 91, 86, 0.09)";
  for (let gx = 20; gx < width; gx += 32) {
    for (let gy = 20; gy < height; gy += 32) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // 내부 엽서 카드
  const margin = ratio === "portrait" ? 56 : 40;
  const cardX = margin;
  const cardY = margin;
  const cardW = width - margin * 2;
  const cardH = height - margin * 2;

  ctx.fillStyle = "rgba(27, 36, 33, 0.14)";
  ctx.fillRect(cardX + 12, cardY + 12, cardW, cardH);

  ctx.fillStyle = "#FFFDF8";
  ctx.strokeStyle = "#1B2421";
  ctx.lineWidth = 6;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  // 상단 브랜드 & 워터마크
  const innerX = cardX + 54;
  ctx.fillStyle = "#4F5B56";
  ctx.font = `700 28px ${fontStack}`;
  ctx.fillText("말 없는 마을", innerX, cardY + 62);

  if (isSample) {
    const badgeText = "예시 데이터 · 화면 미리보기";
    ctx.font = `700 24px ${fontStack}`;
    const bw = ctx.measureText(badgeText).width + 36;
    const bx = cardX + cardW - 54 - bw;
    ctx.fillStyle = "#FDECC8";
    ctx.strokeStyle = "#A85E0A";
    ctx.lineWidth = 3;
    ctx.fillRect(bx, cardY + 34, bw, 46);
    ctx.strokeRect(bx, cardY + 34, bw, 46);
    ctx.fillStyle = "#6E3700";
    ctx.fillText(badgeText, bx + 18, cardY + 65);
  }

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
        ? `지역명 0회 · 관광지(${detail.matchedLandmarks?.slice(0, 2).join("·") ?? "명소"})만 ${detail.landmarkMentionCount ?? 0}회 · ${period.displayRange}`
        : detail.status === "insufficient_data"
          ? isSharedGeo
            ? `이번 조사 · ${qPart} · 겹치는 산·강(${detail.sharedGeoNames?.slice(0, 3).join("·") ?? ""}) 포함 보류`
            : isHomonym
              ? `이번 조사 · ${qPart} · 이름이 다른 곳이나 일반 낱말과 겹침`
              : `${qPart} · ${period.displayRange} · 유효 ${detail.validAnswersCount}/${detail.expectedAnswersCount}건`
          : `${hasDomesticSplit ? "이번 조사 · " : ""}${qPart} · ${period.displayRange} · ${aiLabel} · 답변 ${detail.validAnswersCount}건`;

  if (ratio === "portrait") {
    drawMiniMap(ctx, {
      x: (width - 330) / 2,
      y: cardY + 130,
      size: 330,
      allTiles: options.allTiles,
      targetSlug: detail.slug,
      dimensions: options.dimensions,
    });

    ctx.fillStyle = "#4F5B56";
    ctx.font = `700 30px ${fontStack}`;
    ctx.fillText(sidoShortName, innerX, cardY + 540);

    ctx.fillStyle = "#1B2421";
    ctx.font = `800 68px ${fontStack}`;
    ctx.fillText(detail.nameKo, innerX, cardY + 622);

    ctx.fillStyle = "#1B2421";
    ctx.fillRect(innerX, cardY + 662, cardW - 108, 4);

    // 상태 배지
    const statusLabel = formatStatusLabel(detail.status, detail.mentionCount, detail.landmarkMentionCount);
    ctx.font = `700 30px ${fontStack}`;
    const sw = ctx.measureText(statusLabel).width + 82;
    ctx.fillStyle = meta.bgColor;
    ctx.strokeStyle = meta.borderColor;
    ctx.lineWidth = 4;
    ctx.fillRect(innerX, cardY + 698, sw, 64);
    ctx.strokeRect(innerX, cardY + 698, sw, 64);
    drawStatusGlyph(ctx, detail.status, innerX + 34, cardY + 730, 18, meta.textColor);
    ctx.fillStyle = meta.textColor;
    ctx.fillText(statusLabel, innerX + 62, cardY + 741);

    // 큰 수치
    ctx.fillStyle = "#1B2421";
    const metricText = formatMetricMention(detail);
    ctx.font = `800 ${metricText.length >= 5 ? 56 : 72}px ${fontStack}`;
    const mw = ctx.measureText(metricText).width;
    ctx.fillText(metricText, cardX + cardW - 54 - mw, cardY + 754);

    ctx.fillStyle = "#3E4A45";
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText(evidenceLine, innerX, cardY + 836);

    if (detail.weekendCourse) {
      const boxY = cardY + 888;
      ctx.fillStyle = "#F6F2E8";
      ctx.fillRect(innerX, boxY, cardW - 108, 152);
      ctx.fillStyle = "#B84A32";
      ctx.fillRect(innerX, boxY, 10, 152);
      ctx.fillStyle = "#8E3623";
      ctx.font = `700 25px ${fontStack}`;
      ctx.fillText(
        `${detail.weekendCourse.sourceLabel} · ${detail.weekendCourse.durationLabel}`,
        innerX + 28,
        boxY + 46,
      );
      ctx.fillStyle = "#1B2421";
      ctx.font = `800 32px ${fontStack}`;
      ctx.fillText(detail.weekendCourse.title, innerX + 28, boxY + 94);
      const stopsPreview = detail.weekendCourse.stops
        .slice(0, 3)
        .map((s) => `${s.order}. ${s.title}`)
        .join("  →  ");
      ctx.fillStyle = "#4F5B56";
      ctx.font = `600 22px ${fontStack}`;
      ctx.fillText(stopsPreview, innerX + 28, boxY + 132);
    }
  } else {
    drawMiniMap(ctx, {
      x: innerX,
      y: cardY + 122,
      size: 270,
      allTiles: options.allTiles,
      targetSlug: detail.slug,
      dimensions: options.dimensions,
    });

    const textX = innerX + 318;
    ctx.fillStyle = "#4F5B56";
    ctx.font = `700 26px ${fontStack}`;
    ctx.fillText(sidoShortName, textX, cardY + 162);

    ctx.fillStyle = "#1B2421";
    ctx.font = `800 58px ${fontStack}`;
    ctx.fillText(detail.nameKo, textX, cardY + 230);

    ctx.fillStyle = "#1B2421";
    ctx.fillRect(textX, cardY + 258, cardW - 426, 4);

    const statusLabel = formatStatusLabel(detail.status, detail.mentionCount, detail.landmarkMentionCount);
    ctx.font = `700 24px ${fontStack}`;
    const sw = ctx.measureText(statusLabel).width + 68;
    ctx.fillStyle = meta.bgColor;
    ctx.strokeStyle = meta.borderColor;
    ctx.lineWidth = 3;
    ctx.fillRect(textX, cardY + 286, sw, 52);
    ctx.strokeRect(textX, cardY + 286, sw, 52);
    drawStatusGlyph(ctx, detail.status, textX + 28, cardY + 312, 14, meta.textColor);
    ctx.fillStyle = meta.textColor;
    ctx.fillText(statusLabel, textX + 52, cardY + 321);

    ctx.fillStyle = "#1B2421";
    const metricText = formatMetricMention(detail);
    ctx.font = `800 ${metricText.length >= 5 ? 44 : 58}px ${fontStack}`;
    const mw = ctx.measureText(metricText).width;
    ctx.fillText(metricText, cardX + cardW - 54 - mw, cardY + 332);

    ctx.fillStyle = "#3E4A45";
    ctx.font = `700 21px ${fontStack}`;
    ctx.fillText(evidenceLine, textX, cardY + 392);
  }

  // 하단 필수 출처 & 면책
  const footerY = cardY + cardH - 52;
  ctx.strokeStyle = "#9E937F";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 36);
  ctx.lineTo(cardX + cardW - 54, footerY - 36);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#4F5B56";
  ctx.font = `700 18px ${fontStack}`;
  ctx.fillText(`※ ${NON_RANK_DISCLAIMER}`, innerX, footerY);

  ctx.fillStyle = "#1B2421";
  ctx.font = `800 22px ${fontStack}`;
  const attrW = ctx.measureText(REQUIRED_ATTRIBUTION).width;
  ctx.fillText(REQUIRED_ATTRIBUTION, cardX + cardW - 54 - attrW, footerY);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("PNG 이미지 변환에 실패했습니다."));
      }
    }, "image/png");
  });
}
