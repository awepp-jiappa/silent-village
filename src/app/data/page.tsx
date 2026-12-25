import type { Metadata } from "next";
import Link from "next/link";
import { StatusMark } from "@/components/StatusMark";
import { getDataset, getGridMetadata } from "@/lib/dataset-adapter";
import {
  COURSE_RECHECK_NOTICE,
  NON_RANK_DISCLAIMER,
  REQUIRED_ATTRIBUTION,
} from "@/lib/expression-guard";
import { ALL_STATUSES, STATUS_META } from "@/lib/status-meta";

export function generateMetadata(): Metadata {
  const dataset = getDataset();
  const samplePrefix = dataset.isSample ? "[예시 데이터] " : "";
  return {
    title: `${samplePrefix}데이터 설명 및 집계 기준`,
    description: `${samplePrefix}말 없는 마을의 데이터 출처, 6개 상태 판정 기준, 지도 좌표 출처·기준일, 2026년 행정구역 미확정 항목, AI 도구 사용 범위를 안내합니다. ${REQUIRED_ATTRIBUTION}`,
    robots: dataset.isSample
      ? { index: false, follow: false }
      : { index: true, follow: true },
  };
}

const API_CHECK_ITEMS_LIVE: ReadonlyArray<{
  code: string;
  item: string;
  status: "확인 완료" | "확인 안 됨";
  note: string;
}> = [
  { code: "U-01", item: "GET /regions?language=ko 시군구 수", status: "확인 완료", note: "전체 84건 중 시군구 67곳 (전국 229개 명단은 자체 대조)" },
  { code: "U-02", item: "2026년 7월 행정구역 개편의 GenRank /regions 반영 여부", status: "확인 완료", note: "전남광주통합특별시·인천 신설 구 미반영(false)" },
  { code: "U-03", item: "여행·문화·숙박 카테고리 및 활성 질문 수", status: "확인 완료", note: "카테고리 68개 중 여행 관련 활성 질문 60개 (국내 46 · 해외·세계 14)" },
  { code: "U-04", item: "답변 추출 방식", status: "확인 완료", note: "response_text 본문·엔티티 대조(match_nationwide.py) + 0회 후보 관광지·산·강 재집계(landmark_recount.py)" },
  { code: "U-06", item: "updated_since 사용 시 unchanged[] 쿼터 차감 여부", status: "확인 완료", note: "ETag 304 지원, unchanged=1 응답 시 쿼터 차감 2 확인" },
  { code: "U-08", item: "AI 모델 수 및 방법론 버전", status: "확인 완료", note: "모델 6종, 방법론 버전 7.2 (2026-12-20 적용)" },
  { code: "U-10", item: "GenRank 공개 질문·지역 페이지 링크 패턴", status: "확인 안 됨", note: "현재 질문별 원본 URL은 비활성 처리" },
  { code: "U-11", item: "공식 공모전 페이지 세부 배점·약관 3조 원문 전체", status: "확인 안 됨", note: "제작자 브라우저 직접 열람 확인 필요" },
  { code: "U-13", item: "주말 코스 데이터 공급원(TourAPI KorService2 연동 여부)", status: "확인 안 됨", note: "확인하지 않은 코스를 만들지 않고 지도 검색 2개 링크 제공(대한민국 구석구석은 '서비스 지연 안내'로 제외)" },
];

export default function DataExplanationPage() {
  const dataset = getDataset();
  const grid = getGridMetadata();
  const hasDomesticSplit =
    !dataset.isSample &&
    typeof dataset.coverage.domesticQuestionsTotal === "number" &&
    typeof dataset.coverage.overseasQuestionsTotal === "number";

  return (
    <div className="data-stack">
      <nav className="subpage-nav" aria-label="데이터 설명 이동">
        <Link href="/" className="btn">
          ← 전국 지도
        </Link>
        {dataset.isSample && (
          <span className="sample-chip">{dataset.displayBadge ?? "예시 데이터"}</span>
        )}
      </nav>

      <header>
        <h1 className="detail-title" style={{ marginBottom: 6 }}>
          데이터 설명 및 기준
        </h1>
        <p style={{ margin: 0, fontSize: "0.9375rem", color: "#4F5B56" }}>
          「말 없는 마을」은 과장 없는 근거 병기와 투명한 한계 고지를 원칙으로 합니다.
        </p>
      </header>

      {/* 1. 이 지도가 뜻하는 것 */}
      <section className="panel data-section" aria-labelledby="sec-meaning">
        <h2 id="sec-meaning">1. 이 지도가 뜻하는 것</h2>
        <p>
          &ldquo;0회 언급(조용한 마을)&rdquo;은 <strong>이번 조사 질문 수·기간·AI 모델 범위</strong> 안에서
          언급이 0회였다는 뜻일 뿐, 영구적인 무관심이나 지역 품질 평가를 뜻하지 않습니다.
        </p>
        <p>
          현재 화면은{" "}
          <strong>{dataset.dataMode === "sample" ? "예시 데이터(sample)" : "실제 수집 데이터(live)"}</strong>{" "}
          모드로 동작 중이며, 조사 기준은{" "}
          <strong>
            {hasDomesticSplit
              ? `국내 질문 ${dataset.coverage.domesticQuestionsTotal}개 · 해외·세계 ${dataset.coverage.overseasQuestionsTotal}개(전체 ${dataset.coverage.askedQuestionsTotal}개)`
              : `질문 ${dataset.coverage.askedQuestionsTotal}개`}{" "}
            · {dataset.period.displayRange} ·{" "}
            {dataset.isSample ? `예시 AI ${dataset.models.length}종` : `AI ${dataset.models.length}종`}{" "}
            · 유효 답변 {dataset.coverage.validAnswersTotal}/{dataset.coverage.totalExpectedAnswers}건
          </strong>
          입니다.
        </p>
        {hasDomesticSplit && dataset.coverage.sigunSummary && dataset.coverage.guSummary && (
          <p>
            전국 229개 시군구 대조 결과: 지역 이름 언급{" "}
            <strong className="tabular-nums">
              {dataset.coverage.countsByStatus.low + dataset.coverage.countsByStatus.active}곳
            </strong>
            (가끔 {dataset.coverage.countsByStatus.low} · 자주 {dataset.coverage.countsByStatus.active}),{" "}
            지역 이름 없이 관광지로만 언급{" "}
            <strong className="tabular-nums">
              {dataset.coverage.countsByStatus.landmark_only ?? 0}곳
            </strong>
            (시·군 {dataset.coverage.sigunSummary.landmarkOnly ?? 0} · 자치구{" "}
            {dataset.coverage.guSummary.landmarkOnly ?? 0}), 이름·관광지 모두 확정 0회{" "}
            <strong className="tabular-nums">{dataset.coverage.countsByStatus.silent}곳</strong>
            (시·군 {dataset.coverage.sigunSummary.silent} · 자치구 {dataset.coverage.guSummary.silent}),{" "}
            다른 곳과 이름이 같거나 여러 지역 산·강이 겹쳐 판정 보류{" "}
            <strong className="tabular-nums">{dataset.coverage.countsByStatus.insufficient_data}곳</strong>
            (시·군 {dataset.coverage.sigunSummary.insufficientData} · 자치구{" "}
            {dataset.coverage.guSummary.insufficientData})입니다.
          </p>
        )}
      </section>

      {/* 2. 데이터 출처와 갱신 */}
      <section className="panel data-section" aria-labelledby="sec-sources">
        <h2 id="sec-sources">2. 데이터 출처와 갱신 방식</h2>
        <p>
          <strong>{dataset.attribution}</strong> — 모든 데이터 화면, 공유 카드(1080×1350), OG 이미지(1200×630)에 출처를 상시 표기합니다.
        </p>
        <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
          {dataset.explanation.sources.map((src) => (
            <li key={src.name} style={{ marginBottom: 6 }}>
              <strong>{src.name}</strong> ({src.updatedCycle}) — {src.licenseNote}
              <div style={{ fontSize: "0.8125rem", color: "#4F5B56" }}>명세 주소: {src.url}</div>
            </li>
          ))}
        </ul>
        <p style={{ marginTop: 10, fontSize: "0.875rem", color: "#4F5B56" }}>
          실제 GenRank API 호출은 브라우저에서 수행하지 않으며, 로컬 수집 도구(<code>tools/collect-genrank.mjs</code>)와
          변환 스크립트(<code>tools/build-live-dataset.py</code>)가 만든 집계 JSON을 단일 데이터 어댑터(
          <code>src/lib/dataset-adapter.ts</code>)로 읽습니다. 답변 원문과 API 키는 저장소에 포함하지 않습니다.
        </p>
      </section>

      {/* 3. 판정 구간 기준 및 질문 분류·자치구 안내 */}
      <section className="panel data-section" aria-labelledby="sec-status">
        <h2 id="sec-status">3. 6개 상태 판정 기준 및 질문 분류</h2>
        <p style={{ marginTop: 0 }}>
          최소 유효 질문 기준: <strong className="tabular-nums">{dataset.coverage.minValidQuestions}개</strong> ·
          가끔 언급(low) 상한 기준:{" "}
          <strong className="tabular-nums">
            {dataset.coverage.lowMaxMentions !== null
              ? `${dataset.coverage.lowMaxMentions}회 (1~${dataset.coverage.lowMaxMentions}회 가끔, ${(dataset.coverage.lowMaxMentions ?? 5) + 1}회 이상 자주)`
              : "확인 안 됨"}
          </strong>
        </p>
        <p className="table-scroll-hint">← 표를 좌우로 밀어 전체 열을 확인할 수 있습니다 →</p>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>상태 (색 + 모양)</th>
                <th>정의</th>
                <th>0회 합산 여부</th>
                <th>금지 표현</th>
              </tr>
            </thead>
            <tbody>
              {ALL_STATUSES.map((status) => {
                const meta = STATUS_META[status];
                return (
                  <tr key={status}>
                    <td>
                      <span className={`status-badge status-surface-${status}`}>
                        <StatusMark status={status} size={13} />
                        <span>{meta.fullLabel}</span>
                      </span>
                      <div style={{ marginTop: 4, fontSize: "0.75rem", color: "#4F5B56" }}>
                        {meta.patternLabel}
                      </div>
                    </td>
                    <td>{meta.definition}</td>
                    <td>{meta.countedInSilent ? "포함 (silent만)" : "제외"}</td>
                    <td>{meta.forbiddenPhrases.join(", ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="callout-box" style={{ marginTop: 12, fontWeight: 400, fontSize: "0.875rem" }}>
          <strong>자치구 집계 주의:</strong> 서울·부산 등 광역시·특별시 <strong>자치구(69곳)</strong>는
          AI 답변에서 개별 자치구 이름 대신 &lsquo;서울&rsquo;·&lsquo;부산&rsquo;처럼 상위 시 이름으로
          묶여 나오는 경우가 많습니다. 그래서 지도에 자치구를 모두 표시하되, 첫 화면의 대표 숫자와
          &lsquo;조용한 마을 만나기&rsquo; 버튼은 <strong>시·군(160곳: 시 76 · 군 82 · 제주 행정시 2)</strong>을
          우선합니다.
        </div>
        {hasDomesticSplit && dataset.coverage.sigunSummary && dataset.coverage.guSummary && (
          <p style={{ marginTop: 10, fontSize: "0.875rem", color: "#4F5B56" }}>
            <strong>국내/해외 질문 분류 기준:</strong> 질문 문구에 &lsquo;국내&rsquo;가 들어가면 국내 질문(8개),
            &lsquo;국내&rsquo; 없이 &lsquo;해외&rsquo;·&lsquo;세계&rsquo;·&lsquo;나라&rsquo;가 들어가면
            해외·세계 질문(14개), 범위를 적지 않은 한국어 일반 여행 질문은 국내 포함 질문(38개)으로 묶어{" "}
            <strong>국내 46개 / 해외·세계 14개</strong>로 나눴습니다. 국내 질문 46개만으로 다시 집계해도
            지역명 언급 {dataset.coverage.countsByStatus.low + dataset.coverage.countsByStatus.active}곳 ·
            관광지로만 언급 {dataset.coverage.countsByStatus.landmark_only ?? 0}곳 · 확정 0회{" "}
            {dataset.coverage.countsByStatus.silent}곳 · 판정 보류{" "}
            {dataset.coverage.countsByStatus.insufficient_data}곳 결과는 전체 60개 기준과 같습니다.
          </p>
        )}
        <p style={{ marginTop: 10, fontSize: "0.875rem", color: "#4F5B56" }}>
          <strong>관광지 재집계 및 판정 보류 규칙:</strong> 고성군(강원/경남)과 광역시 자치구(중구·동구·서구·남구·북구 등)처럼
          동명이인·일반 낱말이 겹치는 지역은 시·도명 단서 없이 단독 매칭하지 않습니다. 또한 시군구 이름이
          0회였던 58곳에 대해서는 대표 관광지·산·강·시장·축제 목록(지자체·공공 관광 출처 확인)으로 360개
          답변을 다시 대조해, 그 지역에만 속하는 관광지 이름으로만 언급된 곳은{" "}
          <code>관광지로만 언급</code>으로 0회에서 빼고, 여러 지역에 걸친 산·강 이름이 답변에 나온 곳은{" "}
          <code>판정 보류</code>로 옮겨 0회로 단정하지 않습니다.
        </p>
      </section>

      {/* 4. 순위·언급 횟수 해석 금지 */}
      <section className="panel data-section" aria-labelledby="sec-non-rank">
        <h2 id="sec-non-rank">4. 순위·언급 횟수 해석 금지</h2>
        <div className="callout-box">{NON_RANK_DISCLAIMER}</div>
        <p style={{ marginTop: 10 }}>
          목록 보기 정렬 역시 가나다순 · 언급 횟수 적은 순 · 언급 횟수 많은 순만 제공하며, 인기순·품질순·추천순 표현을 쓰지 않습니다.
        </p>
      </section>

      {/* 5. 지도 좌표 출처·기준일 및 행정구역 개편 주의 */}
      <section className="panel data-section" aria-labelledby="sec-admin">
        <h2 id="sec-admin">5. 지도 좌표 출처·기준일 및 행정구역·API 확인 현황</h2>
        <p>
          <strong>좌표 자료 출처:</strong> {grid.source} ({grid.title}) ·{" "}
          <strong>기준일:</strong> <span className="tabular-nums">{grid.asOf}</span> ·{" "}
          <strong>격자 크기:</strong> {grid.dimensions.cols}×{grid.dimensions.rows}
        </p>
        <p>{grid.coordinateNote}</p>
        <p>{dataset.explanation.adminReorgNotice}</p>

        <h3 style={{ margin: "14px 0 8px", fontSize: "0.9375rem" }}>
          행정구역·API 확인 현황
        </h3>
        <p className="table-scroll-hint">← 표를 좌우로 밀어 전체 열을 확인할 수 있습니다 →</p>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>구분</th>
                <th>항목</th>
                <th>상태</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {grid.unconfirmedAdminRegions.map((item) => (
                <tr key={item.name}>
                  <td className="cell-nowrap">행정구역·좌표</td>
                  <td>{item.name}</td>
                  <td>
                    <span className="unconfirmed-badge">{item.status}</span>
                  </td>
                  <td>{item.reason}</td>
                </tr>
              ))}
              {API_CHECK_ITEMS_LIVE.map((item) => (
                <tr key={item.code}>
                  <td className="tabular-nums">{item.code}</td>
                  <td>{item.item}</td>
                  <td>
                    <span
                      className={
                        item.status === "확인 완료" ? "confirmed-badge" : "unconfirmed-badge"
                      }
                    >
                      {item.status}
                    </span>
                  </td>
                  <td>{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 style={{ margin: "14px 0 6px", fontSize: "0.9375rem" }}>기타 한계</h3>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {dataset.explanation.limitations.map((item, idx) => (
            <li key={idx} style={{ marginBottom: 4 }}>
              {item}
            </li>
          ))}
        </ul>
      </section>

      {/* 6. 주말 코스 출처 및 주의 */}
      <section className="panel data-section" aria-labelledby="sec-course">
        <h2 id="sec-course">6. 여행 정보 링크 안내</h2>
        <p>
          실데이터 모드에서는 확인하지 않은 장소명·운영시간·코스를 임의로 생성하지 않습니다.
          각 시군구 상세 화면에서 <strong>카카오맵</strong>과 <strong>네이버 지도</strong>의
          지역 검색 링크 2개를 바로 제공합니다. 대한민국 구석구석 검색 링크는 자동 확인 시
          &lsquo;서비스 지연 안내&rsquo; 화면만 반환되어 제외했습니다.
        </p>
        <p>
          {dataset.isSample
            ? COURSE_RECHECK_NOTICE
            : COURSE_RECHECK_NOTICE.replace("제안 코스의 ", "")}
        </p>
      </section>

      {/* 7. AI 도구와 사용 범위 */}
      <section className="panel data-section" aria-labelledby="sec-ai">
        <h2 id="sec-ai">7. AI 도구와 사용 범위</h2>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>도구</th>
                <th>사용 범위</th>
                <th>사람 검수 범위</th>
              </tr>
            </thead>
            <tbody>
              {dataset.explanation.aiUsageDisclosure.map((row) => (
                <tr key={row.tool}>
                  <td>{row.tool}</td>
                  <td>{row.scope}</td>
                  <td>{row.humanReview}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: 10, fontSize: "0.875rem", color: "#4F5B56" }}>
          최종 제출 시 실제 사용한 AI 도구명과 사용 범위를 확정 기재하며, 생성물에 대한 최종 책임은 제작자에게 있습니다.
        </p>
      </section>

      {/* 8. 정정·제보·문의 */}
      <section className="panel data-section" aria-labelledby="sec-contact">
        <h2 id="sec-contact">8. 정정·제보·문의</h2>
        <p>{dataset.explanation.correctionContact}</p>
      </section>
    </div>
  );
}
