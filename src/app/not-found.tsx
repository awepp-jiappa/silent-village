import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel panel-strong not-found-box" aria-labelledby="not-found-heading">
      <p className="not-found-code" aria-hidden="true">
        404
      </p>
      <h1 id="not-found-heading" className="pixel-text" style={{ margin: "8px 0 10px" }}>
        등록되지 않은 시군구입니다
      </h1>
      <p style={{ margin: "0 0 18px", color: "#4F5B56" }}>
        요청하신 지역 코드를 찾지 못했습니다. 전국 지도에서 검색하거나 목록에서 다시 선택해 주세요.
      </p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        <Link href="/" className="btn btn-primary">
          전국 지도로 돌아가기
        </Link>
        <Link href="/data" className="btn">
          데이터 설명 보기
        </Link>
      </div>
    </section>
  );
}
