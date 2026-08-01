import { AutoGridOptions, GridMetadata, ImageDataLike } from "../types";
import { buildAxisFeatures } from "./features";
import { estimatePeriod, PeriodEstimate } from "./period";

const regularBoundaries = (
  length: number,
  estimate: PeriodEstimate,
): number[] => {
  const boundaries = new Set<number>([0, length]);
  for (let coordinate = 1; coordinate < length; coordinate += 1) {
    if (coordinate % estimate.period === estimate.phase) {
      boundaries.add(coordinate);
    }
  }
  return [...boundaries].sort((left, right) => left - right);
};

export const detectAutoGrid = (
  image: ImageDataLike,
  options: AutoGridOptions,
): GridMetadata => {
  const horizontal = estimatePeriod(
    buildAxisFeatures(image, "x"),
    options.expectedBlockWidth,
  );
  const vertical = estimatePeriod(
    buildAxisFeatures(image, "y"),
    options.expectedBlockHeight,
  );

  return {
    mode: "auto",
    columns: regularBoundaries(image.width, horizontal),
    rows: regularBoundaries(image.height, vertical),
    estimatedBlockWidth: horizontal.period,
    estimatedBlockHeight: vertical.period,
  };
};
