"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteHeader() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isData = pathname === "/data";

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link href="/" className="brand-link" aria-label="말 없는 마을 첫 화면으로 이동">
          <span className="brand-mark" aria-hidden="true">
            <span style={{ background: "#E5DED0" }} />
            <span style={{ background: "#2C4A63" }} />
            <span style={{ background: "#E8C77B" }} />
            <span style={{ background: "#2D6A4F" }} />
            <span style={{ background: "#2C4A63" }} />
            <span style={{ background: "#E5DED0" }} />
            <span style={{ background: "#B7C0C7" }} />
            <span style={{ background: "#2C4A63" }} />
            <span style={{ background: "#B84A32" }} />
          </span>
          <span>
            <span className="brand-title" style={{ display: "block" }}>
              말 없는 마을
            </span>
            <span className="brand-subtitle" style={{ display: "block" }}>
              AI 여행 답변에 지역 이름이 나오지 않은 시군구와 여행 정보 찾기
            </span>
          </span>
        </Link>
        <nav className="site-nav" aria-label="주요 메뉴">
          <Link
            href="/"
            className={isHome ? "nav-link nav-link-active" : "nav-link"}
            aria-current={isHome ? "page" : undefined}
          >
            전국 지도
          </Link>
          <Link
            href="/data"
            className={isData ? "nav-link nav-link-active" : "nav-link"}
            aria-current={isData ? "page" : undefined}
          >
            데이터 설명
          </Link>
        </nav>
      </div>
    </header>
  );
}
