import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusMark } from "@/components/StatusMark";
import { WeekendCourseCard } from "@/components/WeekendCourseCard";
import {
  getAllRegionSlugs,
  getDataset,
  getNeighborTiles,
  getRegionDetail,
} from "@/lib/dataset-adapter";
import {
  NON_RANK_DISCLAIMER,
  REQUIRED_ATTRIBUTION,
  formatAdminRegionTitle,
  formatEvidencePhrase,
  formatGenrankPublished,
  formatMetricMention,
  formatStatusLabel,
} from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";
import { ADMIN_TYPE_LABELS, CAVEAT_LABELS } from "@/lib/status-meta";

interface RegionPageProps {
  params: Promise<{ sigunguSlug: string }>;
}

export function generateStaticParams() {
  return getAllRegionSlugs().map((sigunguSlug) => ({ sigunguSlug }));
}

export async function generateMetadata({ params }: RegionPageProps): Promise<Metadata> {
  const { sigunguSlug } = await params;
  const dataset = getDataset();
  const detail = getRegionDetail(sigunguSlug);
  if (!detail) {
    return {
      title: "등록되지 않은 시군구",
      robots: { index: false, follow: false },
    };
  }
  const samplePrefix = dataset.isSample ? "[예시 데이터] " : "";
  const evidence = formatEvidencePhrase(
    detail,
    dataset.period,
    dataset.models.length,
    dataset.isSample,
  );
  return {
    title: `${samplePrefix}${formatAdminRegionTitle(detail)}`,
    description: `${evidence} ${NON_RANK_DISCLAIMER} ${REQUIRED_ATTRIBUTION}`,
    openGraph: {
      title: `${samplePrefix}${detail.nameKo} — 말 없는 마을`,
      description: `${evidence} ${REQUIRED_ATTRIBUTION}`,
      images: [`/api/og/${detail.slug}`],
    },
    robots: dataset.isSample
      ? { index: false, follow: false }
      : { index: true, follow: true },
  };
}

export default async function RegionDetailPage({ params }: RegionPageProps) {
  const { sigunguSlug } = await params;
  const dataset = getDataset();
  const detail = getRegionDetail(sigunguSlug);

  if (!detail) {
    notFound();
  }

  const neighbors = getNeighborTiles(detail);
  const maxModelMentions = Math.max(
    1,
    ...detail.modelBreakdown.map((m) => m.mentionCount ?? 0),
  );

  return (
    <div className="detail-stack">
      <nav className="subpage-nav" aria-label="상세 페이지 이동">
        <Link href="/" className="btn">
          ← 전국 지도
        </Link>
        <Link href={`/card/${detail.slug}`} className="btn btn-primary">
          공유 카드 만들기
        </Link>
      </nav>

      {/* 지역 헤더 & 핵심 수치 카드 (예시 데이터 배지 #2) */}
      <section className="panel panel-strong" aria-labelledby="region-title">
        <div className="detail-hero-top">
          <div>
            <p className="detail-kicker">
              {getSidoShortName(detail)} · {ADMIN_TYPE_LABELS[detail.adminType]}
            </p>
            <h1 id="region-title" className="detail-title">
              {detail.nameKo}
            </h1>
            <div className="detail-badges">
              <span className={`status-badge status-surface-${detail.status}`}>
                <StatusMark status={detail.status} size={15} />
                <span>
                  {formatStatusLabel(detail.status, detail.mentionCount, detail.landmarkMentionCount)}
                </span>
              </span>
            </div>
          </div>

          {dataset.isSample && (
            <span className="sample-chip" role="note">
              {dataset.displayBadge ?? "예시 데이터"}
            </span>
          )}
        </div>

        <p className="detail-headline">
          {detail.headlineSummary}
        </p>

        <div className="kpi-grid">
          <div className="kpi-box">
            <div className="kpi-label">
              {detail.status === "landmark_only" ? "관광지 언급" : "언급 횟수"}
            </div>
            <div className="kpi-value">{formatMetricMention(detail)}</div>
            <div className="kpi-sub">
              {detail.status === "no_question"
                ? "집계 대상 없음"
                : detail.status === "landmark_only"
                  ? `지역명 0회 · ${detail.matchedLandmarks?.slice(0, 2).join("·") ?? "관광지"}만 언급`
                  : detail.status === "insufficient_data"
                    ? detail.caveatCodes.includes("SHARED_GEO_PENDING")
                      ? `겹치는 산·강(${detail.sharedGeoNames?.join("·") ?? ""}) 포함`
                      : detail.caveatCodes.includes("HOMONYM_CHECK_PENDING")
                        ? `이름이 다른 곳이나 일반 낱말과 겹침 (${detail.ambiguousCount ?? ""}건)`
                        : "판정 보류"
                    : `${dataset.period.displayRange}`}
            </div>
          </div>
          <div className="kpi-box">
            <div className="kpi-label">조사 질문 수</div>
            <div className="kpi-value">
              {!dataset.isSample && typeof detail.domesticAskedQuestionsCount === "number"
                ? `국내 ${detail.domesticAskedQuestionsCount} / 전체 ${detail.askedQuestionsCount}`
                : `${detail.askedQuestionsCount}개`}
            </div>
            <div className="kpi-sub">
              {dataset.isSample ? `예시 AI ${dataset.models.length}종` : `AI ${dataset.models.length}종`}
            </div>
          </div>
          <div className="kpi-box">
            <div className="kpi-label">유효 답변</div>
            <div className="kpi-value">
              {detail.validAnswersCount}/{detail.expectedAnswersCount}
            </div>
            <div className="kpi-sub">기대 응답 대비</div>
          </div>
        </div>

        <div className="detail-meta-strip">
          <span>
            GenRank 지역 페이지:{" "}
            <strong>{formatGenrankPublished(detail.genrankPublished)}</strong>
            {detail.genrankRegionSlug ? ` (${detail.genrankRegionSlug})` : ""}
          </span>
          <span className="tabular-nums">{REQUIRED_ATTRIBUTION}</span>
        </div>

        {detail.caveatCodes.length > 0 && (
          <div className="caveat-tags" aria-label="판정 주의 태그">
            {detail.caveatCodes.map((code) => (
              <span key={code} className="caveat-tag">
                {CAVEAT_LABELS[code] ?? code}
              </span>
            ))}
          </div>
        )}
      </section>

      <div className="detail-two-col">
        {/* AI 모델별 언급 현황 */}
        <section className="panel" aria-labelledby="models-heading">
          <h2 id="models-heading" className="section-heading">
            AI 모델별 언급 현황
          </h2>
          {detail.modelBreakdown.length === 0 ? (
            <div className="empty-state">
              <p style={{ marginBottom: 0 }}>
                {detail.status === "no_question"
                  ? "조사 대상 질문이 없어 모델별 집계가 비어 있습니다."
                  : "유효 응답이 부족해 모델별 언급 횟수를 표시하지 않고 보류했습니다."}
              </p>
            </div>
          ) : (
            <ul className="model-list">
              {detail.modelBreakdown.map((row) => {
                const count = row.mentionCount ?? 0;
                const widthPercent = count > 0 ? Math.max(6, Math.round((count / maxModelMentions) * 100)) : 0;
                return (
                  <li key={row.modelId} className="model-row">
                    <div className="model-row-top">
                      <strong>{row.modelName}</strong>
                      <span className="tabular-nums">
                        {row.mentionCount === null ? "보류" : `${row.mentionCount}회`} / 유효{" "}
                        {row.validAnswersCount}/{row.expectedAnswersCount}건
                      </span>
                    </div>
                    <div className="model-bar-track" aria-hidden="true">
                      <div
                        className={count === 0 ? "model-bar-fill model-bar-fill-zero" : "model-bar-fill"}
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {detail.status === "landmark_only" && detail.matchedLandmarks?.length ? (
            <p className="disclaimer-inline" style={{ marginTop: 8 }}>
              ※ 위 수치는 시군구 이름이 아니라 이 지역 관광지({detail.matchedLandmarks.join("·")}) 이름으로만 언급된 횟수입니다.
            </p>
          ) : null}
          <p className="disclaimer-inline">※ {NON_RANK_DISCLAIMER}</p>
        </section>

        {/* 조사한 질문 목록 */}
        <section className="panel" aria-labelledby="questions-heading">
          <h2 id="questions-heading" className="section-heading">
            {detail.status === "low" ||
            detail.status === "active" ||
            detail.status === "landmark_only"
              ? `언급된 질문 목록 (${detail.sampledQuestions.length}건)`
              : detail.sampledQuestions.length === 0 &&
                  detail.caveatCodes.includes("SHARED_GEO_PENDING")
                ? "겹치는 산·강 판정 보류 안내"
                : `조사한 질문 예시 (${detail.sampledQuestions.length}건)`}
          </h2>
          {detail.sampledQuestions.length === 0 ? (
            <div className="empty-state">
              <p style={{ marginBottom: 0 }}>
                {detail.status === "no_question"
                  ? "현재 집계 범위에 이 지역을 대상으로 한 질문이 없습니다."
                  : detail.status === "insufficient_data"
                    ? detail.caveatCodes.includes("SHARED_GEO_PENDING")
                      ? `지역 이름은 나오지 않았으나 여러 지역에 걸친 산·강(${detail.sharedGeoNames?.join("·") ?? ""})이 답변 ${detail.sharedGeoCount ?? ""}건에 포함되어 판정 보류했습니다.`
                      : detail.caveatCodes.includes("HOMONYM_CHECK_PENDING")
                        ? `이름이 다른 곳이나 일반 낱말과 겹쳐(${detail.ambiguousCount ?? ""}건) 확정 0회 판정을 보류했습니다.`
                        : "유효 응답이 부족해 표본 질문을 표시하지 않았습니다."
                    : "표본 질문 목록이 아직 연결되지 않았습니다."}
              </p>
            </div>
          ) : (
            <ul className="question-list">
              {detail.sampledQuestions.map((q) => (
                <li key={q.slug} className="question-item">
                  <p className="question-text">{q.text}</p>
                  <p className="question-meta tabular-nums">
                    {q.scope === "domestic"
                      ? "국내 · "
                      : q.scope === "overseas_world"
                        ? "해외·세계 · "
                        : ""}
                    측정 주 {q.weekStart} · 언급 모델 {q.mentionedModelsCount ?? "보류"}/
                    {q.validModelsCount}종 ·{" "}
                    {q.sourceUrl ? (
                      <a href={q.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
                        원본 질문 열기
                      </a>
                    ) : dataset.isSample ? (
                      "원본 링크 확인 안 됨(예시)"
                    ) : (
                      "공개 질문 링크 확인 안 됨"
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 주말 코스 / 공식 여행 정보 검색 */}
      <WeekendCourseCard
        course={detail.weekendCourse}
        regionName={detail.nameKo}
        externalSearchLinks={detail.externalSearchLinks}
        isSample={dataset.isSample}
      />

      {/* 개별 주의 문구 */}
      {detail.caveats.length > 0 && (
        <section className="panel" aria-labelledby="caveats-heading">
          <h2 id="caveats-heading" className="section-heading">
            이 지역 수치 해석 주의
          </h2>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {detail.caveats.map((caveat, idx) => (
              <li key={idx} style={{ fontSize: "0.875rem", marginBottom: 4 }}>
                {caveat}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 이웃 비교 */}
      {neighbors.length > 0 && (
        <section className="panel" aria-labelledby="neighbors-heading">
          <h2 id="neighbors-heading" className="section-heading">
            다른 지역과 비교해 보기
          </h2>
          <div className="neighbor-grid">
            {neighbors.map((n) => (
              <Link key={n.slug} href={`/region/${n.slug}`} className="neighbor-chip">
                <StatusMark status={n.status} size={14} />
                <span>
                  {formatAdminRegionTitle(n)}
                </span>
                <span className="tabular-nums" style={{ color: "#4F5B56" }}>
                  {formatMetricMention(n)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 하단 공유 CTA */}
      <section className="panel panel-strong" aria-label="공유 카드 이동">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Link href={`/card/${detail.slug}`} className="btn btn-primary btn-full">
            공유 카드 만들기 (PNG 저장 · 링크 복사)
          </Link>
          <p className="disclaimer-inline" style={{ margin: 0, textAlign: "center" }}>
            <Link href="/data" style={{ textDecoration: "underline", fontWeight: 700 }}>
              데이터 설명·판정 기준 보기
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
