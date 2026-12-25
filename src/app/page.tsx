import { ExplorerClient } from "@/components/ExplorerClient";
import {
  getDataset,
  getEffectiveGridDimensions,
  getGridMetadata,
  getSidoOptions,
} from "@/lib/dataset-adapter";

export default function HomePage() {
  const dataset = getDataset();
  const grid = getGridMetadata();
  const sidoOptions = getSidoOptions();
  const dimensions = getEffectiveGridDimensions(dataset.tiles, grid);

  return (
    <ExplorerClient
      tiles={dataset.tiles}
      sidoOptions={sidoOptions}
      grid={grid}
      dimensions={dimensions}
      coverage={dataset.coverage}
      period={dataset.period}
      modelCount={dataset.models.length}
      attribution={dataset.attribution}
      isSample={dataset.isSample}
    />
  );
}
