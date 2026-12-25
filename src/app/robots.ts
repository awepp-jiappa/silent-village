import type { MetadataRoute } from "next";
import { getDataset } from "@/lib/dataset-adapter";

export default function robots(): MetadataRoute.Robots {
  const dataset = getDataset();
  // sample 모드 배포본은 검색 색인 오해를 막기 위해 차단
  if (dataset.isSample) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
    };
  }
  const siteUrl = process.env.SITE_URL?.replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: siteUrl ? `${siteUrl}/sitemap.xml` : undefined,
  };
}
