import { StatusMark } from "@/components/StatusMark";
import {
  NON_RANK_DISCLAIMER,
  REQUIRED_ATTRIBUTION,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";
import type {
  PeriodInfo,
  SigunguDetail,
  SigunguTile,
} from "@/types/silent-village";

interface ShareCardPreviewProps {
  detail: SigunguDetail;
  allTiles: readonly SigunguTile[];
  dimensions: { cols: number; rows: number };
  period: PeriodInfo;
  modelCount: number;
  isSample: boolean;
  ratio: "portrait" | "landscape";
}

/**
 * 예시 데이터 배지 #3: 공유 카드 미리보기 워터마크.
 * 모든 카드에 지역명·상태(언급 수 또는 —/보류)·질문 수·기간·출처·순위 오해 방지 문구를 포함한다.
 */
export function ShareCardPreview({
  detail,
  allTiles,
  dimensions,
  period,
  modelCount,
  isSample,
  ratio,
}: ShareCardPreviewProps) {
  const byCoord = new Map(allTiles.map((t) => [`${t.grid.col}:${t.grid.row}`, t]));
  const miniCells: Array<{ key: string; tile: SigunguTile | null }> = [];
  for (let row = 0; row < dimensions.rows; row += 1) {
    for (let col = 0; col < dimensions.cols; col += 1) {
      miniCells.push({
        key: `${col}:${row}`,
        tile: byCoord.get(`${col}:${row}`) ?? null,
      });
    }
  }

  const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;
  const isCompactMiniMap = dimensions.cols > 6;
  const hasDomesticSplit =
    !isSample &&
    typeof detail.domesticAskedQuestionsCount === "number" &&
    detail.domesticAskedQuestionsCount !== detail.askedQuestionsCount;
  const qPart = hasDomesticSplit
    ? `국내 질문 ${detail.domesticAskedQuestionsCount}개(전체 ${detail.askedQuestionsCount}개)`
    : `질문 ${detail.askedQuestionsCount}개`;

  return (
    <article
      className={`postcard ${ratio === "portrait" ? "postcard-portrait" : "postcard-landscape"}`}
      aria-label={`${detail.nameKo} 공유 카드 ${ratio === "portrait" ? "세로 1080×1350" : "가로 OG 1200×630"} 미리보기`}
    >
      <div>
        <div className="postcard-brand-row">
          <span>말 없는 마을</span>
          <span>{ratio === "portrait" ? "1080 × 1350" : "1200 × 630 OG"}</span>
        </div>
        {isSample && (
          <div style={{ marginTop: 6 }}>
            <span className="postcard-watermark">예시 데이터 · 화면 미리보기</span>
          </div>
        )}
      </div>

      <div className={ratio === "portrait" ? "postcard-body-portrait" : "postcard-body-landscape"}>
        <div
          className={isCompactMiniMap ? "mini-map mini-map-compact" : "mini-map"}
          style={{ gridTemplateColumns: `repeat(${dimensions.cols}, 1fr)` }}
          aria-hidden="true"
        >
          {miniCells.map(({ key, tile }) => {
            if (!tile) {
              return (
                <span
                  key={key}
                  className={isCompactMiniMap ? "mini-map-cell-compact mini-map-cell-empty" : "mini-map-cell"}
                />
              );
            }
            const isTarget = tile.slug === detail.slug;
            return (
              <span
                key={key}
                className={[
                  isCompactMiniMap ? "mini-map-cell-compact" : "mini-map-cell",
                  `status-surface-${tile.status}`,
                  isTarget ? "mini-map-cell-active" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ opacity: isTarget ? 1 : 0.6 }}
              >
                {!isCompactMiniMap && <StatusMark status={tile.status} size={11} />}
              </span>
            );
          })}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
          <div>
            <p className="postcard-region-sido">{getSidoShortName(detail)}</p>
            <h3 className="postcard-region-title">{detail.nameKo}</h3>
          </div>

          <div className="postcard-divider" aria-hidden="true" />

          <div className="postcard-mention-row">
            <span className={`status-badge status-surface-${detail.status}`}>
              <StatusMark status={detail.status} size={13} />
              <span>
                {formatStatusLabel(detail.status, detail.mentionCount, detail.landmarkMentionCount)}
              </span>
            </span>
            <span className="postcard-mention-val tabular-nums">
              {formatMetricMention(detail)}
            </span>
          </div>

          <p className="postcard-evidence tabular-nums">
            {detail.status === "no_question" ? (
              <>
                <span className="keep-chunk">집계 기간 {period.displayRange}</span>
                {" · "}
                <span className="keep-chunk">대상 질문 없음</span>
              </>
            ) : detail.status === "landmark_only" ? (
              <>
                <span className="keep-chunk">이번 조사</span>
                {" · "}
                <span className="keep-chunk">{qPart}</span>
                {" · "}
                <span className="keep-chunk">{period.displayRange}</span>
                {" · "}
                <span className="keep-chunk">
                  지역명 0회 · 관광지({detail.matchedLandmarks?.slice(0, 2).join("·") ?? "명소"})만{" "}
                  {detail.landmarkMentionCount ?? 0}회
                </span>
              </>
            ) : detail.status === "insufficient_data" ? (
              detail.caveatCodes.includes("SHARED_GEO_PENDING") ? (
                <>
                  <span className="keep-chunk">이번 조사</span>
                  {" · "}
                  <span className="keep-chunk">{qPart}</span>
                  {" · "}
                  <span className="keep-chunk">{period.displayRange}</span>
                  {" · "}
                  <span className="keep-chunk">
                    겹치는 산·강({detail.sharedGeoNames?.slice(0, 3).join("·") ?? ""}) 포함 보류
                  </span>
                </>
              ) : detail.caveatCodes.includes("HOMONYM_CHECK_PENDING") ? (
                <>
                  <span className="keep-chunk">이번 조사</span>
                  {" · "}
                  <span className="keep-chunk">{qPart}</span>
                  {" · "}
                  <span className="keep-chunk">{period.displayRange}</span>
                  {" · "}
                  <span className="keep-chunk">이름이 다른 곳이나 일반 낱말과 겹침</span>
                  {typeof detail.ambiguousCount === "number" && detail.ambiguousCount > 0 ? (
                    <>
                      {" "}
                      <span className="keep-chunk">({detail.ambiguousCount}건)</span>
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  <span className="keep-chunk">{qPart}</span>
                  {" · "}
                  <span className="keep-chunk">{period.displayRange}</span>
                  {" · "}
                  <span className="keep-chunk">
                    유효 {detail.validAnswersCount}/{detail.expectedAnswersCount}건
                  </span>
                  {" · "}
                  <span className="keep-chunk">판정 보류</span>
                </>
              )
            ) : (
              <>
                {hasDomesticSplit ? (
                  <>
                    <span className="keep-chunk">이번 조사</span>
                    {" · "}
                  </>
                ) : null}
                <span className="keep-chunk">{qPart}</span>
                {" · "}
                <span className="keep-chunk">{period.displayRange}</span>
                {" · "}
                <span className="keep-chunk">{aiLabel}</span>
                {" · "}
                <span className="keep-chunk">유효 답변 {detail.validAnswersCount}건</span>
              </>
            )}
          </p>

          {detail.weekendCourse && ratio === "portrait" && (
            <div className="postcard-course-box">
              <strong>
                {detail.weekendCourse.sourceLabel} · {detail.weekendCourse.durationLabel}
              </strong>
              <div>{detail.weekendCourse.title}</div>
            </div>
          )}
        </div>
      </div>

      <div className="postcard-footer">
        <span>※ {NON_RANK_DISCLAIMER.replace("AI 언급 횟수와 순위는 ", "언급 횟수·순위는 ")}</span>
        <strong>{REQUIRED_ATTRIBUTION}</strong>
      </div>
    </article>
  );
}
