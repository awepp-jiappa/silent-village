interface SampleBannerProps {
  isSample: boolean;
  displayBadge: "예시 데이터" | null;
}

/**
 * 예시 데이터 배지 #1: 전역 상단 고정 리본 (닫기 버튼 없음).
 * dataMode === "sample" 이면 모든 화면에서 강제로 표시한다.
 */
export function SampleBanner({ isSample, displayBadge }: SampleBannerProps) {
  if (!isSample) return null;

  return (
    <div className="sample-banner" role="note" aria-label="예시 데이터 안내">
      <div className="container sample-banner-inner">
        <span className="sample-banner-tag">
          <span aria-hidden="true">!</span>
          <span>{displayBadge ?? "예시 데이터"}</span>
        </span>
        <p className="sample-banner-text">
          실제 GenRank 측정 결과가 아닌 화면 확인용 가상 수치입니다. 실제 지자체명·순위가 아닙니다.
        </p>
      </div>
    </div>
  );
}
