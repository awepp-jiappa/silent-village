import { StatusMark } from "@/components/StatusMark";
import { STATUS_META } from "@/lib/status-meta";
import type { CoverageSummary, PeriodInfo } from "@/types/silent-village";

interface SummaryBarProps {
  coverage: CoverageSummary;
  period: PeriodInfo;
  modelCount: number;
  attribution: string;
  isSample: boolean;
}

export function SummaryBar({
  coverage,
  period,
  modelCount,
  attribution,
  isSample,
}: SummaryBarProps) {
  const aiLabel = isSample ? `예시 AI ${modelCount}종` : `AI ${modelCount}종`;
  const hasLiveSplit =
    !isSample &&
    typeof coverage.domesticQuestionsTotal === "number" &&
    coverage.sigunSummary &&
    coverage.guSummary;

  return (
    <section className="summary-bar" aria-label="조사 기준 요약">
      <div className="summary-top">
        <div className="summary-basis">
          {hasLiveSplit ? (
            <>
              <span className="summary-pill summary-pill-accent">이번 조사 기준</span>
              <span className="summary-pill tabular-nums">
                국내 질문 {coverage.domesticQuestionsTotal}개 / 전체 {coverage.askedQuestionsTotal}개
              </span>
              <span className="summary-pill tabular-nums">{period.displayRange}</span>
              <span className="summary-pill">{aiLabel}</span>
              <span className="summary-pill tabular-nums">
                답변 {coverage.validAnswersTotal}/{coverage.totalExpectedAnswers}건
                {typeof coverage.domesticValidAnswersTotal === "number"
                  ? ` (국내 ${coverage.domesticValidAnswersTotal}건)`
                  : ""}
              </span>
            </>
          ) : (
            <>
              <span className="summary-pill tabular-nums">질문 {coverage.askedQuestionsTotal}개</span>
              <span className="summary-pill tabular-nums">{period.displayRange}</span>
              <span className="summary-pill">{aiLabel}</span>
              <span className="summary-pill tabular-nums">
                유효 답변 {coverage.validAnswersTotal}/{coverage.totalExpectedAnswers}건
              </span>
            </>
          )}
        </div>
        <span className="summary-attribution">{attribution}</span>
      </div>

      {hasLiveSplit && coverage.sigunSummary && coverage.guSummary ? (
        <>
          <div className="summary-counts summary-counts-7">
            <div className="summary-stat summary-stat-silent">
              <span className="summary-stat-label" style={{ color: STATUS_META.silent.color }}>
                <StatusMark status="silent" size={14} />
                시·군 0회 (대표)
              </span>
              <span className="summary-stat-value">{coverage.sigunSummary.silent}곳</span>
              <span className="summary-stat-sub tabular-nums">
                시·군 {coverage.sigunSummary.total}곳 중
              </span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.silent.color }}>
                <StatusMark status="silent" size={14} />
                전체 확정 0회
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.silent}곳</span>
              <span className="summary-stat-sub tabular-nums">
                자치구 {coverage.guSummary.silent}곳 포함
              </span>
            </div>
            <div className="summary-stat">
              <span
                className="summary-stat-label"
                style={{ color: STATUS_META.landmark_only.color }}
              >
                <StatusMark status="landmark_only" size={14} />
                관광지로만 언급
              </span>
              <span className="summary-stat-value">
                {coverage.countsByStatus.landmark_only ?? 0}곳
              </span>
              <span className="summary-stat-sub tabular-nums">
                시·군 {coverage.sigunSummary.landmarkOnly ?? 0} · 구{" "}
                {coverage.guSummary.landmarkOnly ?? 0}
              </span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.low.borderColor }}>
                <StatusMark status="low" size={14} />
                가끔 (1~{coverage.lowMaxMentions ?? 5}회)
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.low}곳</span>
              <span className="summary-stat-sub tabular-nums">
                시·군 {coverage.sigunSummary.low} · 구 {coverage.guSummary.low}
              </span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.active.color }}>
                <StatusMark status="active" size={14} />
                자주 ({(coverage.lowMaxMentions ?? 5) + 1}회+)
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.active}곳</span>
              <span className="summary-stat-sub tabular-nums">
                시·군 {coverage.sigunSummary.active} · 구 {coverage.guSummary.active}
              </span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.insufficient_data.color }}>
                <StatusMark status="insufficient_data" size={14} />
                판정 보류
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.insufficient_data}곳</span>
              <span className="summary-stat-sub tabular-nums">
                시·군 {coverage.sigunSummary.insufficientData} · 구 {coverage.guSummary.insufficientData}
              </span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label">전체 시군구</span>
              <span className="summary-stat-value">{coverage.totalSigungu}곳</span>
              <span className="summary-stat-sub tabular-nums">
                시·군 {coverage.sigunSummary.total} · 구 {coverage.guSummary.total}
              </span>
            </div>
          </div>

          <p className="summary-note">
            시군구 이름 없이 관광지 이름만 나온 지역(
            {coverage.countsByStatus.landmark_only ?? 0}곳)과 겹치는 이름·산·강 등으로 판정 보류한 지역(
            {coverage.countsByStatus.insufficient_data}곳)은 확정 0회 언급(
            {coverage.countsByStatus.silent}곳) 합계에 포함하지 않습니다. 대표 숫자는 시·군을
            우선합니다(자치구는 상위 시 이름으로 묶이는 경우가 많음).
          </p>
        </>
      ) : (
        <>
          <div className="summary-counts">
            <div className="summary-stat">
              <span className="summary-stat-label">전체 시군구</span>
              <span className="summary-stat-value">{coverage.totalSigungu}곳</span>
            </div>
            <div className="summary-stat summary-stat-silent">
              <span className="summary-stat-label" style={{ color: STATUS_META.silent.color }}>
                <StatusMark status="silent" size={14} />
                0회 언급
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.silent}곳</span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.low.borderColor }}>
                <StatusMark status="low" size={14} />
                가끔 언급
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.low}곳</span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.active.color }}>
                <StatusMark status="active" size={14} />
                자주 언급
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.active}곳</span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.no_question.color }}>
                <StatusMark status="no_question" size={14} />
                조사 없음
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.no_question}곳</span>
            </div>
            <div className="summary-stat">
              <span className="summary-stat-label" style={{ color: STATUS_META.insufficient_data.color }}>
                <StatusMark status="insufficient_data" size={14} />
                판정 보류
              </span>
              <span className="summary-stat-value">{coverage.countsByStatus.insufficient_data}곳</span>
            </div>
          </div>

          <p className="summary-note">
            조사 질문 없음({coverage.countsByStatus.no_question}곳)과 판정 보류(
            {coverage.countsByStatus.insufficient_data}곳)는 0회 언급({coverage.countsByStatus.silent}
            곳) 합계에 포함하지 않습니다.
          </p>
        </>
      )}
    </section>
  );
}
