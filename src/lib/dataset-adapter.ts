import rawLiveDataset from "@/data/live-dataset.json";
import rawLiveGridMetadata from "@/data/sigungu-grid-live.json";
import rawSampleDataset from "@/data/sample-dataset.example.json";
import rawGridMetadata from "@/data/sigungu-grid.json";
import { validateDatasetInvariants } from "@/lib/expression-guard";
import { compareSidoOrder, getSidoShortName } from "@/lib/sido";
import type {
  DataMode,
  DatasetEnvelope,
  DatasetSourceAdapter,
  GridMetadata,
  SigunguDetail,
  SigunguTile,
} from "@/types/silent-village";

/**
 * 데이터 단일 진입 어댑터.
 * - 앱의 모든 페이지·컴포넌트·API 라우트는 JSON을 직접 import하지 않고 이 모듈만 통해 읽는다.
 * - 기본값은 실제 수집 집계 데이터(live-dataset.json, DATA_MODE=live).
 * - DATA_MODE=sample 을 지정하면 Phase 1 예시 데이터(sample-dataset.example.json)를 사용한다.
 */

export interface SidoOption {
  code: string;
  name: string;
  shortName: string;
  count: number;
}

const sampleDatasetAdapter: DatasetSourceAdapter = {
  mode: "sample",
  loadDataset(): DatasetEnvelope {
    const dataset = rawSampleDataset as unknown as DatasetEnvelope;
    const errors = validateDatasetInvariants(dataset);
    if (errors.length > 0) {
      throw new Error(`예시 데이터 계약 검증 오류: ${errors.join(" | ")}`);
    }
    return dataset;
  },
  loadGridMetadata(): GridMetadata {
    return rawGridMetadata as unknown as GridMetadata;
  },
};

const liveDatasetAdapter: DatasetSourceAdapter = {
  mode: "live",
  loadDataset(): DatasetEnvelope {
    const dataset = rawLiveDataset as unknown as DatasetEnvelope;
    const errors = validateDatasetInvariants(dataset);
    if (errors.length > 0) {
      throw new Error(`실데이터 계약 검증 오류: ${errors.join(" | ")}`);
    }
    return dataset;
  },
  loadGridMetadata(): GridMetadata {
    return rawLiveGridMetadata as unknown as GridMetadata;
  },
};

export function resolveDataMode(envValue: string | undefined = process.env.DATA_MODE): DataMode {
  return envValue === "sample" ? "sample" : "live";
}

export function getDatasetAdapter(mode: DataMode = resolveDataMode()): DatasetSourceAdapter {
  return mode === "sample" ? sampleDatasetAdapter : liveDatasetAdapter;
}

let cachedSampleDataset: DatasetEnvelope | null = null;
let cachedSampleGrid: GridMetadata | null = null;
let cachedLiveDataset: DatasetEnvelope | null = null;
let cachedLiveGrid: GridMetadata | null = null;

export function getDataset(mode: DataMode = resolveDataMode()): DatasetEnvelope {
  if (mode === "sample") {
    if (!cachedSampleDataset) {
      cachedSampleDataset = sampleDatasetAdapter.loadDataset();
    }
    return cachedSampleDataset;
  }
  if (!cachedLiveDataset) {
    cachedLiveDataset = liveDatasetAdapter.loadDataset();
  }
  return cachedLiveDataset;
}

export function getGridMetadata(mode: DataMode = resolveDataMode()): GridMetadata {
  if (mode === "sample") {
    if (!cachedSampleGrid) {
      cachedSampleGrid = sampleDatasetAdapter.loadGridMetadata();
    }
    return cachedSampleGrid;
  }
  if (!cachedLiveGrid) {
    cachedLiveGrid = liveDatasetAdapter.loadGridMetadata();
  }
  return cachedLiveGrid;
}

export function getAllTiles(mode?: DataMode): SigunguTile[] {
  return getDataset(mode).tiles;
}

export function getAllRegionSlugs(mode?: DataMode): string[] {
  return getDataset(mode).tiles.map((tile) => tile.slug);
}

export function getTileBySlug(slug: string, mode?: DataMode): SigunguTile | null {
  return getDataset(mode).tiles.find((tile) => tile.slug === slug) ?? null;
}

export function getRegionDetail(slug: string, mode?: DataMode): SigunguDetail | null {
  const dataset = getDataset(mode);
  return dataset.detailsBySlug[slug] ?? null;
}

export function getNeighborTiles(detail: SigunguDetail, mode?: DataMode): SigunguTile[] {
  const dataset = getDataset(mode);
  const bySlug = new Map(dataset.tiles.map((tile) => [tile.slug, tile]));
  return detail.neighborSlugs
    .slice(0, 4)
    .map((slug) => bySlug.get(slug))
    .filter((tile): tile is SigunguTile => Boolean(tile));
}

export function getSidoOptions(mode?: DataMode): SidoOption[] {
  const counts = new Map<string, SidoOption>();
  for (const tile of getDataset(mode).tiles) {
    const existing = counts.get(tile.sidoCode);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(tile.sidoCode, {
        code: tile.sidoCode,
        name: tile.sidoName,
        shortName: getSidoShortName({
          sidoCode: tile.sidoCode,
          sidoName: tile.sidoName,
        }),
        count: 1,
      });
    }
  }
  return Array.from(counts.values()).sort(compareSidoOrder);
}

/** 타일이 실제로 존재하는 격자 경계와 메타데이터 차원을 조합 */
export function getEffectiveGridDimensions(
  tiles: readonly SigunguTile[],
  grid: GridMetadata,
): { cols: number; rows: number } {
  const maxCol = tiles.reduce((m, t) => Math.max(m, t.grid.col + 1), 0);
  const maxRow = tiles.reduce((m, t) => Math.max(m, t.grid.row + 1), 0);
  return {
    cols: Math.max(grid.dimensions.cols, maxCol),
    rows: Math.max(grid.dimensions.rows, maxRow),
  };
}
