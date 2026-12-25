import type { MetadataRoute } from "next";
import { getDataset } from "@/lib/dataset-adapter";

export default function sitemap(): MetadataRoute.Sitemap {
  const dataset = getDataset();
  if (dataset.isSample) {
    return [];
  }
  const siteUrl = (process.env.SITE_URL ?? "http://localhost:3045").replace(/\/$/, "");
  const lastModified = new Date(dataset.generatedAt);
  return [
    { url: `${siteUrl}/`, lastModified },
    { url: `${siteUrl}/data`, lastModified },
    ...dataset.tiles.map((tile) => ({
      url: `${siteUrl}/region/${tile.slug}`,
      lastModified,
    })),
  ];
}
