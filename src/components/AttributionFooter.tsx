import Link from "next/link";
import { NON_RANK_DISCLAIMER, REQUIRED_ATTRIBUTION } from "@/lib/expression-guard";

interface AttributionFooterProps {
  attribution?: string;
  periodRange: string;
  askedQuestionsTotal: number;
  domesticQuestionsTotal?: number;
  isSample: boolean;
}

export function AttributionFooter({
  attribution = REQUIRED_ATTRIBUTION,
  periodRange,
  askedQuestionsTotal,
  domesticQuestionsTotal,
  isSample,
}: AttributionFooterProps) {
  const questionLabel =
    !isSample &&
    typeof domesticQuestionsTotal === "number" &&
    domesticQuestionsTotal !== askedQuestionsTotal
      ? `국내 질문 ${domesticQuestionsTotal}개(전체 ${askedQuestionsTotal}개)`
      : `질문 ${askedQuestionsTotal}개`;

  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <div className="footer-top-row">
          <span className="footer-attribution">{attribution}</span>
          <span className="tabular-nums">
            {isSample ? "[예시 데이터] " : "이번 조사 기준: "}
            {questionLabel} · {periodRange}
          </span>
          <Link href="/data" className="footer-link">
            데이터 설명·기준 보기
          </Link>
        </div>
        <p className="footer-disclaimer">
          {NON_RANK_DISCLAIMER} 모든 언급 수치는 이번 조사 질문 수와 기간 내 AI 텍스트 답변 집계입니다.
        </p>
      </div>
    </footer>
  );
}
