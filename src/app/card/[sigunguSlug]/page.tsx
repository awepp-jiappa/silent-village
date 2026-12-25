import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareCardClient } from "@/components/ShareCardClient";
import {
  getAllRegionSlugs,
  getDataset,
  getEffectiveGridDimensions,
  getGridMetadata,
  getRegionDetail,
} from "@/lib/dataset-adapter";
import { REQUIRED_ATTRIBUTION, formatAdminRegionTitle } from "@/lib/expression-guard";
import { getSidoShortName } from "@/lib/sido";

interface CardPageProps {
  params: Promise<{ sigunguSlug: string }>;
}

export function generateStaticParams() {
  return getAllRegionSlugs().map((sigunguSlug) => ({ sigunguSlug }));
}

export async function generateMetadata({ params }: CardPageProps): Promise<Metadata> {
  const { sigunguSlug } = await params;
  const dataset = getDataset();
  const detail = getRegionDetail(sigunguSlug);
  if (!detail) {
    return {
      title: "공유 카드 — 등록되지 않은 시군구",
      robots: { index: false, follow: false },
    };
  }
  const samplePrefix = dataset.isSample ? "[예시 데이터] " : "";
  return {
    title: `${samplePrefix}${detail.nameKo} 공유 카드`,
    description: `${samplePrefix}${detail.nameKo}(${getSidoShortName(detail)}) AI 여행 답변 언급 근거 공유 카드. ${REQUIRED_ATTRIBUTION}`,
    robots: { index: false, follow: false },
  };
}

export default async function ShareCardPage({ params }: CardPageProps) {
  const { sigunguSlug } = await params;
  const dataset = getDataset();
  const grid = getGridMetadata();
  const detail = getRegionDetail(sigunguSlug);

  if (!detail) {
    notFound();
  }

  const dimensions = getEffectiveGridDimensions(dataset.tiles, grid);

  return (
    <div className="detail-stack">
      <nav className="subpage-nav" aria-label="공유 카드 이동">
        <Link href={`/region/${detail.slug}`} className="btn">
          ← {detail.nameKo} 상세
        </Link>
        <Link href="/" className="btn">
          전국 지도
        </Link>
      </nav>

      <header>
        <h1 className="detail-title" style={{ marginBottom: 6 }}>
          공유 카드 만들기
        </h1>
        <p style={{ margin: 0, fontSize: "0.9375rem", color: "#4F5B56" }}>
          {formatAdminRegionTitle(detail)}의 조사 근거를 세로(1080×1350) PNG 또는 가로 OG(1200×630) 카드로 저장·공유할 수 있습니다.
        </p>
      </header>

      <ShareCardClient
        detail={detail}
        allTiles={dataset.tiles}
        dimensions={dimensions}
        period={dataset.period}
        modelCount={dataset.models.length}
        isSample={dataset.isSample}
      />
    </div>
  );
}
