import type { Metadata } from "next";
import localFont from "next/font/local";
import { AttributionFooter } from "@/components/AttributionFooter";
import { SampleBanner } from "@/components/SampleBanner";
import { SiteHeader } from "@/components/SiteHeader";
import { getDataset } from "@/lib/dataset-adapter";
import "./globals.css";

const galmuri = localFont({
  src: [
    {
      path: "../../node_modules/galmuri/dist/Galmuri11.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../node_modules/galmuri/dist/Galmuri11-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-galmuri",
  display: "swap",
});

export function generateMetadata(): Metadata {
  const dataset = getDataset();
  const sampleNote = dataset.isSample ? "[예시 데이터] " : "";
  const siteUrl = process.env.SITE_URL || "http://localhost:3045";
  const questionSummary =
    !dataset.isSample &&
    typeof dataset.coverage.domesticQuestionsTotal === "number" &&
    dataset.coverage.domesticQuestionsTotal !== dataset.coverage.askedQuestionsTotal
      ? `국내 질문 ${dataset.coverage.domesticQuestionsTotal}개(전체 ${dataset.coverage.askedQuestionsTotal}개)`
      : `질문 ${dataset.coverage.askedQuestionsTotal}개`;
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: `${sampleNote}말 없는 마을 — AI 여행 답변 픽셀 전국 지도`,
      template: "%s | 말 없는 마을",
    },
    description: `${sampleNote}이번 조사(${questionSummary} · ${dataset.period.displayRange})에서 지역 이름이 나오지 않은 시군구를 찾아 보여 주고 여행 정보 검색을 연결합니다. 출처: GenRank.com`,
    robots: dataset.isSample
      ? { index: false, follow: false }
      : { index: true, follow: true },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const dataset = getDataset();

  return (
    <html lang="ko" className={galmuri.variable}>
      <body>
        <a href="#main-content" className="skip-link">
          본문 바로가기
        </a>
        <SampleBanner isSample={dataset.isSample} displayBadge={dataset.displayBadge} />
        <SiteHeader />
        <main id="main-content" className="main-content container">
          {children}
        </main>
        <AttributionFooter
          attribution={dataset.attribution}
          periodRange={dataset.period.displayRange}
          askedQuestionsTotal={dataset.coverage.askedQuestionsTotal}
          domesticQuestionsTotal={dataset.coverage.domesticQuestionsTotal}
          isSample={dataset.isSample}
        />
      </body>
    </html>
  );
}
