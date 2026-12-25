"use client";

import { useCallback, useRef } from "react";
import { StatusMark } from "@/components/StatusMark";
import {
  buildTileAriaLabel,
  formatAdminRegionTitle,
  formatMetricMention,
} from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";
import { ALL_STATUSES, STATUS_META } from "@/lib/status-meta";
import type { GridMetadata, PeriodInfo, SigunguTile } from "@/types/silent-village";

interface PixelKoreaMapProps {
  tiles: readonly SigunguTile[];
  matchedSlugSet: ReadonlySet<string>;
  selectedSlug: string | null;
  activeSidoCode: string | "all";
  grid: GridMetadata;
  dimensions: { cols: number; rows: number };
  period: PeriodInfo;
  isSample: boolean;
  onSelectTile: (tile: SigunguTile) => void;
}

export function PixelKoreaMap({
  tiles,
  matchedSlugSet,
  selectedSlug,
  activeSidoCode,
  grid,
  dimensions,
  period,
  isSample,
  onSelectTile,
}: PixelKoreaMapProps) {
  const tileButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const isZoomedToSido = activeSidoCode !== "all";
  const isCompactNational = dimensions.cols > 6;

  const cellMap = new Map<string, SigunguTile>();
  for (const tile of tiles) {
    cellMap.set(`${tile.grid.col}:${tile.grid.row}`, tile);
  }

  const slotHintMap = new Map<string, string>();
  for (const slot of grid.slotLabels) {
    slotHintMap.set(`${slot.col}:${slot.row}`, slot.hint);
  }

  const focusTileBySlug = useCallback((slug: string) => {
    const el = tileButtonRefs.current.get(slug);
    if (el) {
      el.focus();
    }
  }, []);

  // 방향키 기반 격자 탐색 (키보드 사용자 접근성)
  const handleGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentTile: SigunguTile) => {
      const ordered = [...tiles].sort((a, b) =>
        a.grid.row === b.grid.row ? a.grid.col - b.grid.col : a.grid.row - b.grid.row,
      );
      const currentIdx = ordered.findIndex((t) => t.slug === currentTile.slug);
      if (currentIdx === -1) return;

      let target: SigunguTile | undefined;
      if (e.key === "ArrowRight") {
        target = ordered[(currentIdx + 1) % ordered.length];
      } else if (e.key === "ArrowLeft") {
        target = ordered[(currentIdx - 1 + ordered.length) % ordered.length];
      } else if (e.key === "ArrowDown") {
        const below = ordered
          .filter((t) => t.grid.row > currentTile.grid.row)
          .sort(
            (a, b) =>
              a.grid.row - b.grid.row ||
              Math.abs(a.grid.col - currentTile.grid.col) -
                Math.abs(b.grid.col - currentTile.grid.col),
          );
        target = below[0] ?? ordered[0];
      } else if (e.key === "ArrowUp") {
        const above = ordered
          .filter((t) => t.grid.row < currentTile.grid.row)
          .sort(
            (a, b) =>
              b.grid.row - a.grid.row ||
              Math.abs(a.grid.col - currentTile.grid.col) -
                Math.abs(b.grid.col - currentTile.grid.col),
          );
        target = above[0] ?? ordered[ordered.length - 1];
      } else if (e.key === "Home") {
        target = ordered[0];
      } else if (e.key === "End") {
        target = ordered[ordered.length - 1];
      } else {
        return;
      }

      if (target) {
        e.preventDefault();
        focusTileBySlug(target.slug);
        onSelectTile(target);
      }
    },
    [tiles, focusTileBySlug, onSelectTile],
  );

  const visibleZoomTiles = tiles.filter((t) => t.sidoCode === activeSidoCode);
  const firstFocusableSlug =
    (selectedSlug && tiles.some((t) => t.slug === selectedSlug) ? selectedSlug : null) ??
    tiles[0]?.slug ??
    null;

  const gridCells: Array<{ col: number; row: number; tile: SigunguTile | null; hint: string }> = [];
  for (let row = 0; row < dimensions.rows; row += 1) {
    for (let col = 0; col < dimensions.cols; col += 1) {
      const key = `${col}:${row}`;
      gridCells.push({
        col,
        row,
        tile: cellMap.get(key) ?? null,
        hint: slotHintMap.get(key) ?? "",
      });
    }
  }

  return (
    <section className="panel panel-strong" aria-labelledby="pixel-map-heading">
      <div className="map-card-header">
        <div>
          <h2 id="pixel-map-heading" className="map-card-title">
            {isZoomedToSido
              ? `시·도 확대 보기 (${visibleZoomTiles[0] ? getSidoShortName(visibleZoomTiles[0]) : activeSidoCode})`
              : isSample
                ? "픽셀 전국 지도 (예시 가상 격자)"
                : `픽셀 전국 지도 (전국 ${tiles.length}개 시군구)`}
          </h2>
          <p className="map-card-subtitle">
            {isZoomedToSido
              ? "타일을 눌러 조사 근거와 여행 정보 링크를 확인하세요."
              : isCompactNational
                ? "타일을 탭·클릭하면 근거 요약이 열리며, 시·도 칩을 누르면 큰 타일로 확대됩니다."
                : "방향키·Tab으로 타일을 이동하고 Enter 또는 클릭으로 상세 요약을 엽니다."}
          </p>
        </div>
        <span className="caveat-tag tabular-nums">
          {dimensions.cols}×{dimensions.rows} 격자 · {tiles.length}곳
        </span>
      </div>

      <div className="map-stage">
        <div className="map-compass-bar" aria-hidden="true">
          <span>{isSample ? "↑ 북쪽 (가상 배치)" : "↑ 북쪽 (권역 배치)"}</span>
          <span>
            {grid.isRealCoordinate
              ? "실좌표 격자"
              : isSample
                ? "예시 격자 · 실좌표 아님"
                : "타일 카토그램 · 실좌표 아님"}
          </span>
        </div>

        {isZoomedToSido ? (
          <div className="zoom-grid" role="group" aria-label="선택된 시·도 시군구 확대 타일">
            {visibleZoomTiles.map((tile) => {
              const isMatched = matchedSlugSet.has(tile.slug);
              const isSelected = selectedSlug === tile.slug;
              const statusMeta = STATUS_META[tile.status];
              return (
                <button
                  key={tile.slug}
                  type="button"
                  onClick={() => onSelectTile(tile)}
                  aria-pressed={isSelected}
                  aria-label={buildTileAriaLabel(tile, period, isSample)}
                  className={[
                    "zoom-tile",
                    `status-surface-${tile.status}`,
                    isSelected ? "map-tile-selected" : "",
                    !isMatched ? "map-tile-dimmed" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className="zoom-tile-top">
                    <StatusMark status={tile.status} size={18} />
                    <span className="map-tile-metric">{formatMetricMention(tile)}</span>
                  </span>
                  <span>
                    <span className="map-tile-name" style={{ display: "block" }}>
                      {tile.nameKo}
                    </span>
                    <span className="map-tile-sido" style={{ display: "block" }}>
                      {statusMeta.shortLabel} · {getSidoShortName(tile)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className={isCompactNational ? "pixel-grid pixel-grid-compact" : "pixel-grid"}
            style={{
              gridTemplateColumns: `repeat(${dimensions.cols}, minmax(0, 1fr))`,
            }}
            role="application"
            aria-roledescription="픽셀 지도 격자"
            aria-label="시군구 픽셀 지도. 방향키로 지역 타일을 이동하고 Enter 키로 선택할 수 있습니다."
          >
            {gridCells.map(({ col, row, tile, hint }) => {
              if (!tile) {
                return (
                  <div
                    key={`empty-${col}-${row}`}
                    className={isCompactNational ? "map-empty-slot map-empty-slot-compact" : "map-empty-slot"}
                    aria-hidden="true"
                    title={hint || undefined}
                  >
                    {isCompactNational ? "" : "·"}
                  </div>
                );
              }

              const isMatched = matchedSlugSet.has(tile.slug);
              const isSelected = selectedSlug === tile.slug;
              const isTabStop = tile.slug === firstFocusableSlug;

              return (
                <button
                  key={tile.slug}
                  ref={(el) => {
                    if (el) {
                      tileButtonRefs.current.set(tile.slug, el);
                    } else {
                      tileButtonRefs.current.delete(tile.slug);
                    }
                  }}
                  type="button"
                  tabIndex={isTabStop ? 0 : -1}
                  onClick={() => onSelectTile(tile)}
                  onKeyDown={(e) => handleGridKeyDown(e, tile)}
                  aria-pressed={isSelected}
                  aria-label={buildTileAriaLabel(tile, period, isSample)}
                  title={`${formatAdminRegionTitle(tile)} · ${formatMetricMention(tile)}`}
                  className={[
                    "map-tile",
                    isCompactNational ? "map-tile-compact" : "",
                    `status-surface-${tile.status}`,
                    isSelected ? "map-tile-selected" : "",
                    !isMatched ? "map-tile-dimmed" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {isCompactNational ? (
                    <span className="map-tile-compact-mark" aria-hidden="true">
                      {STATUS_META[tile.status].symbol}
                    </span>
                  ) : (
                    <>
                      <StatusMark status={tile.status} size={18} />
                      <span className="map-tile-name">{tile.shortLabel}</span>
                      <span className="map-tile-metric">{formatMetricMention(tile)}</span>
                      <span className="map-tile-sido">
                        {getSidoShortName(tile, { stripSamplePrefix: true })}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 상태 색 + 도형 + 패턴 범례 */}
      <ul className="legend-list" aria-label="지도 상태 범례">
        {ALL_STATUSES.filter((status) => {
          if (isSample && status === "landmark_only") {
            return tiles.some((t) => t.status === "landmark_only");
          }
          if (!isSample && status === "no_question") {
            return tiles.some((t) => t.status === "no_question");
          }
          return true;
        }).map((status) => {
          const meta = STATUS_META[status];
          return (
            <li key={status} className="legend-item">
              <span
                className={`legend-swatch status-surface-${status}`}
                aria-hidden="true"
              >
                <StatusMark status={status} size={13} />
              </span>
              <span>
                {meta.chipLabel}
                <span className="sr-only"> ({meta.patternLabel})</span>
              </span>
            </li>
          );
        })}
      </ul>

      {/* 좌표 자료 출처·기준일 & 미확정 행정구역 '확인 안 됨' 고지 */}
      <div className="grid-meta-note" role="note" aria-label="지도 좌표 출처 및 행정구역 기준">
        <p>
          <strong>좌표 출처:</strong> {grid.source} ({grid.title}) ·{" "}
          <span style={{ whiteSpace: "nowrap" }}>
            <strong>기준일:</strong> <span className="tabular-nums">{grid.asOf}</span>
          </span>
        </p>
        <p>{grid.coordinateNote}</p>
        <p>
          <strong>확정되지 않은 행정구역:</strong>{" "}
          <span className="unconfirmed-badge">확인 안 됨</span>{" "}
          {grid.unconfirmedAdminRegions.map((item) => item.name).join(" · ")}
        </p>
      </div>
    </section>
  );
}
