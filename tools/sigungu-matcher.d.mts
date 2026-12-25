export interface SigunguCatalogRow {
  id: string;
  slug: string;
  nameKo: string;
  sidoId: string | null;
  sidoName: string;
  level: string;
  aliases: string[];
  genrankPublished: boolean | null;
  mentionCount: number;
  ambiguousCount: number;
}

export interface BuiltSigunguCatalog {
  totalRegionsRaw: number;
  sigunguList: SigunguCatalogRow[];
  adminReorgCheck: {
    jeonnamGwangjuDetected: boolean;
    incheonJemulpoDetected: boolean;
    incheonYeongjongDetected: boolean;
    incheonGeomdanDetected: boolean;
  };
}

export function buildSigunguCatalog(payload: unknown): BuiltSigunguCatalog;
export function buildMatcherIndex(
  catalog: Array<{ slug: string; nameKo: string; sidoName: string; aliases?: string[] }>,
): unknown;
export function detectSigunguMentionsInResponse(
  responseObj: Record<string, unknown>,
  index: unknown,
): { matchedSlugs: Set<string>; ambiguousSlugs: Set<string> };
