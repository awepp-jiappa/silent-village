"use client";

import { useEffect } from "react";
import Link from "next/link";
import { StatusMark } from "@/components/StatusMark";
import {
  formatAdminRegionTitle,
  formatCompactEvidence,
  formatGenrankPublished,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import type { PeriodInfo, SigunguTile } from "@/types/silent-village";

interface RegionBottomSheetProps {
  tile: SigunguTile | null;
  period: PeriodInfo;
  isSample: boolean;
  onClose: () => void;
}

export function RegionBottomSheet({
  tile,
  period,
  isSample,
  onClose,
}: RegionBottomSheetProps) {
  useEffect(() => {
    if (!tile) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [tile, onClose]);

  if (!tile) return null;

  return (
    <div
      className="bottom-sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bottom-sheet-title"
      >
        <div className="bottom-sheet-header">
          <div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 4 }}>
              <span className={`status-badge status-surface-${tile.status}`}>
                <StatusMark status={tile.status} size={14} />
                <span>
                  {formatStatusLabel(tile.status, tile.mentionCount, tile.landmarkMentionCount)}
                </span>
              </span>
              {isSample && <span className="sample-chip">예시 데이터</span>}
            </div>
            <h3 id="bottom-sheet-title" style={{ margin: 0, fontSize: "1.25rem" }} className="pixel-text">
              {formatAdminRegionTitle(tile)}
            </h3>
            <p style={{ margin: "4px 0 0", fontSize: "0.875rem", fontWeight: 700, color: "#4F5B56" }}>
              언급 {formatMetricMention(tile)} · {formatCompactEvidence(tile, period)}
            </p>
            <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "#5D6863" }}>
              GenRank 지역 페이지: {formatGenrankPublished(tile.genrankPublished)}
            </p>
          </div>
          <button
            type="button"
            className="bottom-sheet-close"
            onClick={onClose}
            aria-label="선택 시트 닫기"
          >
            닫기
          </button>
        </div>

        <div className="preview-actions">
          <Link href={`/region/${tile.slug}`} className="btn btn-primary" style={{ flex: 1 }}>
            {isSample ? "상세 · 주말 코스 보기" : "상세 · 여행 정보 보기"}
          </Link>
          <Link href={`/card/${tile.slug}`} className="btn">
            공유 카드
          </Link>
        </div>
      </div>
    </div>
  );
}
