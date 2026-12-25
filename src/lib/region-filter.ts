import { getSidoShortName } from "@/lib/sido";
import type { AllowedSortKey, MentionStatus, SigunguTile } from "@/types/silent-village";

export interface RegionFilterState {
  status: MentionStatus | "all";
  sidoCode: string | "all";
  query: string;
}

export const SORT_OPTION_LABELS: Record<AllowedSortKey, string> = {
  name_asc: "가나다순",
  mentions_asc: "언급 횟수 적은 순",
  mentions_desc: "언급 횟수 많은 순",
};

export function matchesRegionFilter(tile: SigunguTile, filter: RegionFilterState): boolean {
  if (filter.status !== "all" && tile.status !== filter.status) {
    return false;
  }
  if (filter.sidoCode !== "all" && tile.sidoCode !== filter.sidoCode) {
    return false;
  }
  const normalizedQuery = filter.query.trim().toLowerCase();
  if (normalizedQuery.length > 0) {
    const sidoShort = getSidoShortName(tile);
    const haystack = [
      tile.nameKo,
      tile.shortLabel,
      tile.sidoName,
      sidoShort,
      `${tile.nameKo} (${tile.sidoName})`,
      `${tile.nameKo} (${sidoShort})`,
      `${sidoShort} ${tile.nameKo}`,
      tile.slug,
    ]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(normalizedQuery)) {
      return false;
    }
  }
  return true;
}

export function filterRegions(
  tiles: readonly SigunguTile[],
  filter: RegionFilterState,
): SigunguTile[] {
  return tiles.filter((tile) => matchesRegionFilter(tile, filter));
}

/**
 * 정렬 기준 적용 (mentions_asc / mentions_desc)
 * null mentionCount(조사 질문 없음·응답 부족)는 0으로 취급하지 않고 항상 뒤로 보낸다.
 * landmark_only는 지역 이름 언급(0)과 구분된 관광지 언급 횟수(landmarkMentionCount)로 정렬한다.
 */
function getMentionSortValue(tile: SigunguTile): number | null {
  if (tile.status === "landmark_only") {
    return tile.landmarkMentionCount ?? 0;
  }
  return tile.mentionCount;
}

export function sortRegions(
  tiles: readonly SigunguTile[],
  sortKey: AllowedSortKey,
): SigunguTile[] {
  const copy = [...tiles];
  copy.sort((a, b) => {
    if (sortKey === "name_asc") {
      const byName = a.nameKo.localeCompare(b.nameKo, "ko");
      if (byName !== 0) return byName;
      return getSidoShortName(a).localeCompare(getSidoShortName(b), "ko");
    }

    const aVal = getMentionSortValue(a);
    const bVal = getMentionSortValue(b);
    const aNull = aVal === null;
    const bNull = bVal === null;
    if (aNull && bNull) {
      return a.nameKo.localeCompare(b.nameKo, "ko");
    }
    if (aNull) return 1;
    if (bNull) return -1;

    const diff =
      sortKey === "mentions_asc"
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number);

    if (diff !== 0) return diff;
    return a.nameKo.localeCompare(b.nameKo, "ko");
  });
  return copy;
}

/** 랜덤 조용한 마을 대상(silent 상태) 선택 — 자치구보다 시·군(si/gun/admin_city)을 우선 */
export function pickRandomSilentTile(
  tiles: readonly SigunguTile[],
  randomValue: number = Math.random(),
  preferSiGun: boolean = true,
): SigunguTile | null {
  const silentTiles = tiles.filter((tile) => tile.status === "silent");
  if (silentTiles.length === 0) return null;
  const preferred = preferSiGun
    ? silentTiles.filter((tile) => tile.adminType !== "gu")
    : silentTiles;
  const pool = preferred.length > 0 ? preferred : silentTiles;
  const clamped = Math.min(Math.max(randomValue, 0), 0.9999999);
  const index = Math.floor(clamped * pool.length);
  return pool[index] ?? pool[0] ?? null;
}

/** 같은 이름의 시군구가 여러 개일 때 시·도를 괄호로 반드시 병기하기 위한 판별 */
export function hasDuplicateName(
  tiles: readonly SigunguTile[],
  nameKo: string,
): boolean {
  return tiles.filter((t) => t.nameKo === nameKo).length > 1;
}
