"use client";

import { useState } from "react";
import { ShareCardPreview } from "@/components/ShareCardPreview";
import { renderShareCardPngBlob } from "@/lib/card-canvas";
import { buildShareCopy } from "@/lib/expression-guard";
import type {
  PeriodInfo,
  SigunguDetail,
  SigunguTile,
} from "@/types/silent-village";

interface ShareCardClientProps {
  detail: SigunguDetail;
  allTiles: readonly SigunguTile[];
  dimensions: { cols: number; rows: number };
  period: PeriodInfo;
  modelCount: number;
  isSample: boolean;
}

export function ShareCardClient({
  detail,
  allTiles,
  dimensions,
  period,
  modelCount,
  isSample,
}: ShareCardClientProps) {
  const [ratio, setRatio] = useState<"portrait" | "landscape">("portrait");
  const [feedback, setFeedback] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const shareText = buildShareCopy(detail, period, modelCount, isSample);

  const getRegionUrl = () => {
    if (typeof window === "undefined") return `/region/${detail.slug}`;
    return `${window.location.origin}/region/${detail.slug}`;
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setRatio((prev) => (prev === "portrait" ? "landscape" : "portrait"));
    }
  };

  const handleDownloadPng = async () => {
    setSaving(true);
    setFeedback("");
    try {
      const blob = await renderShareCardPngBlob({
        detail,
        allTiles,
        dimensions,
        period,
        modelCount,
        isSample,
        ratio,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `silent-village-${detail.slug}-${ratio === "portrait" ? "1080x1350" : "1200x630"}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setFeedback(
        `${ratio === "portrait" ? "1080×1350" : "1200×630"} PNG 카드를 저장했습니다.`,
      );
    } catch {
      setFeedback("브라우저에서 PNG 이미지를 만들지 못했습니다. 아래 서버 이미지 링크를 이용해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(`${label}를 클립보드에 복사했습니다.`);
    } catch {
      setFeedback("클립보드 권한이 없어 자동 복사하지 못했습니다. 문구를 직접 선택해 복사해 주세요.");
    }
  };

  const handleShare = async () => {
    const url = getRegionUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `말 없는 마을 — ${detail.nameKo}`,
          text: shareText,
          url,
        });
        setFeedback("공유 창을 열었습니다.");
        return;
      } catch {
        // 취소 또는 미지원 시 복사로 안내
      }
    }
    await handleCopyText(`${shareText}\n${url}`, "공유 문구와 링크");
  };

  const serverImgHref =
    ratio === "portrait"
      ? `/api/card/${detail.slug}`
      : `/api/og/${detail.slug}`;

  return (
    <div className="card-layout">
      <div>
        <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div className="segmented" role="tablist" aria-label="공유 카드 비율 선택">
            <button
              type="button"
              role="tab"
              aria-selected={ratio === "portrait"}
              className="segmented-btn"
              onClick={() => setRatio("portrait")}
              onKeyDown={handleTabKeyDown}
            >
              세로 1080×1350
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ratio === "landscape"}
              className="segmented-btn"
              onClick={() => setRatio("landscape")}
              onKeyDown={handleTabKeyDown}
            >
              가로 OG 1200×630
            </button>
          </div>
        </div>

        <div className="card-preview-frame">
          <ShareCardPreview
            detail={detail}
            allTiles={allTiles}
            dimensions={dimensions}
            period={period}
            modelCount={modelCount}
            isSample={isSample}
            ratio={ratio}
          />
        </div>
      </div>

      <section className="panel panel-strong share-actions" aria-label="공유 카드 저장 및 공유">
        <h2 className="section-heading" style={{ margin: 0 }}>
          저장 · 공유하기
        </h2>
        <p style={{ margin: 0, fontSize: "0.875rem", color: "#4F5B56" }}>
          카드에는 지역명, 상태, <strong>질문 수·기간</strong>,{" "}
          <strong>출처: GenRank.com</strong>, 순위 오해 방지 문구
          {isSample ? "와 예시 데이터 워터마크" : ""}가 자동으로 들어갑니다.
        </p>

        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={handleDownloadPng}
          disabled={saving}
        >
          {saving ? "이미지 만드는 중..." : `이미지 저장 (${ratio === "portrait" ? "1080×1350" : "1200×630"} PNG)`}
        </button>

        <div className="share-actions-row">
          <button
            type="button"
            className="btn"
            onClick={() => handleCopyText(getRegionUrl(), "상세 페이지 링크")}
          >
            링크 복사
          </button>
          <button type="button" className="btn btn-dark" onClick={handleShare}>
            공유하기
          </button>
        </div>

        <a
          href={serverImgHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn"
        >
          서버 렌더링 이미지 열기 ({ratio === "portrait" ? "PNG 카드" : "OG"})
        </a>

        {feedback && (
          <p className="action-feedback" role="status" aria-live="polite">
            {feedback}
          </p>
        )}

        <div style={{ marginTop: 4 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
            <h3 style={{ margin: 0, fontSize: "0.875rem" }}>복사 문구 미리보기</h3>
            <button
              type="button"
              className="btn"
              style={{ minHeight: 40, padding: "0 10px", fontSize: "0.75rem" }}
              onClick={() => handleCopyText(shareText, "복사 문구")}
            >
              문구 복사
            </button>
          </div>
          <div className="copy-preview-box">{shareText}</div>
        </div>
      </section>
    </div>
  );
}
