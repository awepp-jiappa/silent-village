"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PixelKoreaMap } from "@/components/PixelKoreaMap";
import { RegionBottomSheet } from "@/components/RegionBottomSheet";
import { RegionListView } from "@/components/RegionListView";
import { StatusMark } from "@/components/StatusMark";
import { SummaryBar } from "@/components/SummaryBar";
import type { SidoOption } from "@/lib/dataset-adapter";
import {
  formatAdminRegionTitle,
  formatCompactEvidence,
  formatEvidencePhrase,
  formatGenrankPublished,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";
import {
  filterRegions,
  pickRandomSilentTile,
  sortRegions,
} from "@/lib/region-filter";
import { ADMIN_TYPE_LABELS, ALL_STATUSES, STATUS_META } from "@/lib/status-meta";
import type {
  AllowedSortKey,
  CoverageSummary,
  GridMetadata,
  MentionStatus,
  PeriodInfo,
  SigunguTile,
} from "@/types/silent-village";

const METRO_SIDO_CODES = new Set([
  "SEOUL",
  "BUSAN",
  "DAEGU",
  "INCHEON",
  "GWANGJU",
  "DAEJEON",
  "ULSAN",
  "SEJONG",
]);

interface ExplorerClientProps {
  tiles: readonly SigunguTile[];
  sidoOptions: readonly SidoOption[];
  grid: GridMetadata;
  dimensions: { cols: number; rows: number };
  coverage: CoverageSummary;
  period: PeriodInfo;
  modelCount: number;
  attribution: string;
  isSample: boolean;
}

export function ExplorerClient({
  tiles,
  sidoOptions,
  grid,
  dimensions,
  coverage,
  period,
  modelCount,
  attribution,
  isSample,
}: ExplorerClientProps) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [statusFilter, setStatusFilter] = useState<MentionStatus | "all">("all");
  const [sidoFilter, setSidoFilter] = useState<string | "all">("all");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<AllowedSortKey>("name_asc");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(
    tiles.find(
      (t) =>
        t.status === "silent" &&
        t.adminType !== "gu" &&
        !METRO_SIDO_CODES.has(t.sidoCode),
    )?.slug ??
      tiles.find((t) => t.status === "silent" && t.adminType !== "gu")?.slug ??
      tiles.find((t) => t.status === "silent")?.slug ??
      tiles[0]?.slug ??
      null,
  );
  const [mobileSheetSlug, setMobileSheetSlug] = useState<string | null>(null);

  const filteredTiles = useMemo(
    () =>
      filterRegions(tiles, {
        status: statusFilter,
        sidoCode: sidoFilter,
        query,
      }),
    [tiles, statusFilter, sidoFilter, query],
  );

  const sortedFilteredTiles = useMemo(
    () => sortRegions(filteredTiles, sortKey),
    [filteredTiles, sortKey],
  );

  const matchedSlugSet = useMemo(
    () => new Set(filteredTiles.map((t) => t.slug)),
    [filteredTiles],
  );

  const silentCount = useMemo(
    () => tiles.filter((t) => t.status === "silent").length,
    [tiles],
  );

  const silentSiGunCount = useMemo(
    () => tiles.filter((t) => t.status === "silent" && t.adminType !== "gu").length,
    [tiles],
  );

  const hasSiGunPriority = !isSample && silentSiGunCount > 0;
  const heroSilentCount = hasSiGunPriority
    ? (coverage.sigunSummary?.silent ?? silentSiGunCount)
    : silentCount;

  const selectedTile = useMemo(
    () => tiles.find((t) => t.slug === selectedSlug) ?? null,
    [tiles, selectedSlug],
  );

  const mobileSheetTile = useMemo(
    () => tiles.find((t) => t.slug === mobileSheetSlug) ?? null,
    [tiles, mobileSheetSlug],
  );

  const hasActiveFilter = statusFilter !== "all" || sidoFilter !== "all" || query.trim().length > 0;

  const handleResetFilters = () => {
    setStatusFilter("all");
    setSidoFilter("all");
    setQuery("");
  };

  const handleRandomSilent = () => {
    const picked = pickRandomSilentTile(tiles);
    if (!picked) return;
    router.push(`/region/${picked.slug}`);
  };

  const handleSelectTile = (tile: SigunguTile) => {
    setSelectedSlug(tile.slug);
    setMobileSheetSlug(tile.slug);
  };

  const questionBasisText =
    !isSample &&
    typeof coverage.domesticQuestionsTotal === "number" &&
    coverage.domesticQuestionsTotal !== coverage.askedQuestionsTotal
      ? `국내 질문 ${coverage.domesticQuestionsTotal}개(전체 ${coverage.askedQuestionsTotal}개)`
      : `질문 ${coverage.askedQuestionsTotal}개`;

  return (
    <div>
      {/* 첫 화면 한 문장 히어로 + 무엇을 셌는지 한 줄 설명 + 대표 버튼 */}
      <section className="hero-band" aria-label="핵심 요약">
        <h1 className="hero-headline">
          AI에게 여행지를 물었더니, 지역 이름이 나오지 않은{" "}
          <span className="keep-chunk">
            시·군이 <span className="hero-count tabular-nums">{heroSilentCount}곳</span>
          </span>
        </h1>
        <p className="hero-explain tabular-nums">
          {!isSample && coverage.sigunSummary
            ? `${coverage.validAnswersTotal}개 답변에서 시군구 이름과 대표 관광지·산·강까지 다시 세어, 모두 나오지 않은 시·군 ${heroSilentCount}곳만 0회로 남겼습니다 (전체 ${coverage.totalSigungu}곳 중 확정 0회 ${coverage.countsByStatus.silent}곳 · 관광지만 ${coverage.countsByStatus.landmark_only ?? 0}곳 제외 · 보류 ${coverage.countsByStatus.insufficient_data}곳 제외).`
            : "답변에서 시군구 행정구역 이름이 직접 나온 횟수를 세고, 관광지만 언급되거나 판정이 갈리는 곳은 0회에서 제외했습니다."}
        </p>
        <div className="hero-actions">
          <button
            type="button"
            className="btn btn-primary hero-cta"
            onClick={handleRandomSilent}
            disabled={silentCount === 0}
            title={
              silentCount === 0
                ? "현재 0회 언급 지역이 없습니다."
                : hasSiGunPriority
                  ? "자치구보다 시·군을 우선해 확정 0회 지역 중 한 곳으로 이동합니다."
                  : "현재 0회 언급 지역 중 한 곳으로 이동합니다."
            }
          >
            조용한 마을 만나기
          </button>
          <p className="hero-basis tabular-nums">
            <span className="keep-chunk">{questionBasisText}</span>
            {" · "}
            <span className="keep-chunk">{period.displayRange}</span>
            {" · "}
            <span className="keep-chunk">{isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`}</span>
            {" · "}
            <span className="keep-chunk">{attribution}</span>
          </p>
        </div>
      </section>

      {/* 슬림 필터 · 검색 · 보기 전환 컨트롤 */}
      <section className="panel controls-panel controls-compact" aria-label="지도 탐색 도구">
        <div className="controls-row-top">
          <div className="segmented" role="group" aria-label="보기 방식 선택">
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={viewMode === "map"}
              onClick={() => setViewMode("map")}
            >
              지도 보기
            </button>
            <button
              type="button"
              className="segmented-btn"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
            >
              목록 보기
            </button>
          </div>

          <div className="search-input-wrap">
            <label htmlFor="sigungu-search" className="sr-only">
              시군구 또는 시·도 이름 검색
            </label>
            <input
              id="sigungu-search"
              type="search"
              className="search-input"
              placeholder="시군구·시·도 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query.length > 0 && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery("")}
                aria-label="검색어 지우기"
              >
                ×
              </button>
            )}
          </div>

          {hasActiveFilter && (
            <button type="button" className="btn filter-reset-btn" onClick={handleResetFilters}>
              초기화
            </button>
          )}
        </div>

        <div className="chip-scroll-row" role="group" aria-label="언급 상태 필터">
          <span className="chip-group-label">상태</span>
          <button
            type="button"
            className="filter-chip filter-chip-compact"
            aria-pressed={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
          >
            전체 ({tiles.length})
          </button>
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
            const count = tiles.filter((t) => t.status === status).length;
            return (
              <button
                key={status}
                type="button"
                className="filter-chip filter-chip-compact"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
              >
                <StatusMark status={status} size={13} />
                <span>
                  {meta.shortLabel} ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="chip-scroll-row" role="group" aria-label="시·도 바로가기 및 확대 필터">
          <span className="chip-group-label">시·도</span>
          <button
            type="button"
            className="filter-chip filter-chip-compact"
            aria-pressed={sidoFilter === "all"}
            onClick={() => setSidoFilter("all")}
          >
            전국
          </button>
          {sidoOptions.map((sido) => (
            <button
              key={sido.code}
              type="button"
              className="filter-chip filter-chip-compact"
              aria-pressed={sidoFilter === sido.code}
              onClick={() => setSidoFilter(sido.code)}
            >
              {sido.shortName} ({sido.count})
            </button>
          ))}
        </div>

        <p className="sr-only" aria-live="polite">
          현재 조건에 맞는 시군구 {filteredTiles.length}곳이 표시됩니다.
        </p>
      </section>

      {hasActiveFilter && filteredTiles.length === 0 && (
        <div className="empty-state" style={{ marginBottom: 16 }}>
          <p>
            {query.trim().length > 0
              ? `"${query.trim()}"에 맞는 시군구가 없습니다. 시·도 이름으로 다시 찾아보세요.`
              : "선택한 조건에 맞는 시군구가 없습니다."}
          </p>
          <button type="button" className="btn" onClick={handleResetFilters}>
            필터 초기화
          </button>
        </div>
      )}

      {viewMode === "list" ? (
        <RegionListView
          tiles={sortedFilteredTiles}
          sortKey={sortKey}
          period={period}
          onChangeSort={setSortKey}
          onResetFilters={handleResetFilters}
        />
      ) : (
        <div className="explorer-grid">
          <PixelKoreaMap
            tiles={tiles}
            matchedSlugSet={matchedSlugSet}
            selectedSlug={selectedSlug}
            activeSidoCode={sidoFilter}
            grid={grid}
            dimensions={dimensions}
            period={period}
            isSample={isSample}
            onSelectTile={handleSelectTile}
          />

          {/* 데스크톱 우측 선택 요약 패널 */}
          <aside className="panel panel-strong desktop-preview-panel" aria-label="선택된 시군구 미리보기">
            <h2 className="section-heading" style={{ margin: 0 }}>
              <span>선택한 시군구</span>
              {isSample && <span className="sample-chip">예시 데이터</span>}
            </h2>

            {selectedTile ? (
              <>
                <div>
                  <p className="detail-kicker">
                    {getSidoShortName(selectedTile)} · {ADMIN_TYPE_LABELS[selectedTile.adminType]}
                  </p>
                  <h3 className="pixel-text" style={{ margin: "2px 0 8px", fontSize: "1.5rem" }}>
                    {selectedTile.nameKo}
                  </h3>
                  <span className={`status-badge status-surface-${selectedTile.status}`}>
                    <StatusMark status={selectedTile.status} size={14} />
                    <span>
                      {formatStatusLabel(
                        selectedTile.status,
                        selectedTile.mentionCount,
                        selectedTile.landmarkMentionCount,
                      )}
                    </span>
                  </span>
                </div>

                <p className="detail-headline" style={{ margin: 0 }}>
                  {formatEvidencePhrase(selectedTile, period, modelCount, isSample)}
                </p>

                <div className="kpi-grid" style={{ marginTop: 0 }}>
                  <div className="kpi-box">
                    <div className="kpi-label">언급 횟수</div>
                    <div className="kpi-value">{formatMetricMention(selectedTile)}</div>
                  </div>
                  <div className="kpi-box">
                    <div className="kpi-label">조사 질문</div>
                    <div className="kpi-value">{selectedTile.askedQuestionsCount}개</div>
                  </div>
                  <div className="kpi-box">
                    <div className="kpi-label">유효 답변</div>
                    <div className="kpi-value" style={{ fontSize: "1rem" }}>
                      {selectedTile.validAnswersCount}/{selectedTile.expectedAnswersCount}
                    </div>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: "0.8125rem", color: "#4F5B56" }}>
                  GenRank 지역 페이지: <strong>{formatGenrankPublished(selectedTile.genrankPublished)}</strong>
                </p>

                <div className="preview-actions">
                  <Link href={`/region/${selectedTile.slug}`} className="btn btn-primary btn-full">
                    {isSample ? "상세 · 주말 코스 보기" : "상세 · 여행 정보 보기"}
                  </Link>
                  <Link href={`/card/${selectedTile.slug}`} className="btn btn-full">
                    공유 카드 만들기 (PNG·링크)
                  </Link>
                </div>
              </>
            ) : (
              <p className="preview-empty">지도에서 시군구 타일을 선택하면 근거 요약이 표시됩니다.</p>
            )}

            <div style={{ borderTop: "1px dashed #9E937F", paddingTop: 12 }}>
              <h3 style={{ margin: "0 0 8px", fontSize: "0.875rem" }}>
                현재 표시 목록 ({sortedFilteredTiles.length}곳)
              </h3>
              <ul className="desktop-preview-list">
                {sortedFilteredTiles.map((tile) => (
                  <li key={tile.slug}>
                    <button
                      type="button"
                      onClick={() => setSelectedSlug(tile.slug)}
                      className="btn"
                      aria-pressed={selectedSlug === tile.slug}
                      style={{
                        width: "100%",
                        justifyContent: "space-between",
                        padding: "6px 10px",
                        borderColor: selectedSlug === tile.slug ? "#B84A32" : "#D9D0BE",
                        background: selectedSlug === tile.slug ? "#FAEAE5" : "#FAF6ED",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <StatusMark status={tile.status} size={13} />
                        <span>
                          {formatAdminRegionTitle(tile)}
                        </span>
                      </span>
                      <span className="tabular-nums" style={{ fontSize: "0.8125rem" }}>
                        {formatMetricMention(tile)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="disclaimer-inline">
                {selectedTile ? formatCompactEvidence(selectedTile, period) : ""}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* 모바일 타일 탭 하단 시트 */}
      <RegionBottomSheet
        tile={mobileSheetTile}
        period={period}
        isSample={isSample}
        onClose={() => setMobileSheetSlug(null)}
      />

      {/* 요약 숫자 7칸은 지도 아래로 이동 */}
      <div style={{ marginTop: 18 }}>
        <SummaryBar
          coverage={coverage}
          period={period}
          modelCount={modelCount}
          attribution={attribution}
          isSample={isSample}
        />
      </div>
    </div>
  );
}
