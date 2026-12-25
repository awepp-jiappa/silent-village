"use client";

import { useState } from "react";
import Link from "next/link";
import { StatusMark } from "@/components/StatusMark";
import {
  formatAdminRegionTitle,
  formatCompactEvidence,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import { SORT_OPTION_LABELS } from "@/lib/region-filter";
import { ADMIN_TYPE_LABELS } from "@/lib/status-meta";
import type { AllowedSortKey, PeriodInfo, SigunguTile } from "@/types/silent-village";

interface RegionListViewProps {
  tiles: readonly SigunguTile[];
  sortKey: AllowedSortKey;
  period: PeriodInfo;
  onChangeSort: (next: AllowedSortKey) => void;
  onResetFilters: () => void;
}

export function RegionListView({
  tiles,
  sortKey,
  period,
  onChangeSort,
  onResetFilters,
}: RegionListViewProps) {
  const [visibleCount, setVisibleCount] = useState(60);
  const visibleTiles = tiles.slice(0, visibleCount);
  const remaining = Math.max(0, tiles.length - visibleTiles.length);

  return (
    <section className="panel panel-strong" aria-labelledby="region-list-heading">
      <div className="list-toolbar">
        <div>
          <h2 id="region-list-heading" className="map-card-title">
            시군구 목록 보기 ({tiles.length}곳)
          </h2>
          <p className="map-card-subtitle">
            인기순·품질순·추천순 정렬은 제공하지 않습니다. 조사 없음·판정 보류는 항상 맨 아래에 놓입니다.
          </p>
        </div>

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.8125rem", fontWeight: 700 }}>
          <span>정렬</span>
          <select
            className="sort-select"
            value={sortKey}
            onChange={(e) => onChangeSort(e.target.value as AllowedSortKey)}
            aria-label="시군구 목록 정렬 기준"
          >
            {(Object.keys(SORT_OPTION_LABELS) as AllowedSortKey[]).map((key) => (
              <option key={key} value={key}>
                {SORT_OPTION_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {tiles.length === 0 ? (
        <div className="empty-state">
          <p>조건에 맞는 시군구가 없습니다. 검색어나 필터를 조정해 보세요.</p>
          <button type="button" className="btn" onClick={onResetFilters}>
            필터 초기화
          </button>
        </div>
      ) : (
        <>
          <ul className="region-list">
            {visibleTiles.map((tile) => (
              <li key={tile.slug} className="region-list-item">
                <div className="region-list-head">
                  <div>
                    <h3 className="region-list-title">
                      {formatAdminRegionTitle(tile)}
                    </h3>
                    <p className="region-list-meta">
                      {ADMIN_TYPE_LABELS[tile.adminType]} · 언급 {formatMetricMention(tile)}
                    </p>
                  </div>
                  <span className={`status-badge status-surface-${tile.status}`}>
                    <StatusMark status={tile.status} size={14} />
                    <span>
                      {formatStatusLabel(tile.status, tile.mentionCount, tile.landmarkMentionCount)}
                    </span>
                  </span>
                </div>
                <p className="region-list-evidence">{formatCompactEvidence(tile, period)}</p>
                <div className="preview-actions">
                  <Link href={`/region/${tile.slug}`} className="btn btn-dark">
                    상세 · 정보 보기
                  </Link>
                  <Link href={`/card/${tile.slug}`} className="btn">
                    공유 카드
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          {remaining > 0 && (
            <div style={{ marginTop: 14, textAlign: "center" }}>
              <button
                type="button"
                className="btn"
                onClick={() => setVisibleCount((prev) => prev + 60)}
              >
                목록 더 보기 ({remaining}곳 남음)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
