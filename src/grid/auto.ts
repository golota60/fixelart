import { FixelartInputError } from "../errors";
import { AutoGridOptions, GridMetadata, ImageDataLike } from "../types";
import { AxisFeatures, buildAxisFeatures } from "./features";
import { optimizeBoundaries } from "./optimize";
import { estimatePeriod, PeriodEstimate } from "./period";

const refineFundamentalPeriod = (
  features: AxisFeatures,
  estimate: PeriodEstimate,
  expectedPeriod?: number,
): PeriodEstimate => {
  if (
    (Number.isFinite(expectedPeriod) && (expectedPeriod as number) > 0) ||
    estimate.period < 4 ||
    estimate.period % 2 !== 0
  ) {
    return estimate;
  }

  const period = estimate.period / 2;
  const phase = estimate.phase % period;
  let baseline = 0;
  for (let coordinate = 1; coordinate < features.length; coordinate += 1) {
    baseline += features.transitions[coordinate];
  }
  baseline /= Math.max(1, features.length - 1);

  const radius = Math.max(1, Math.floor(period / 3));
  let expectedCount = 0;
  let supportedCount = 0;
  for (let coordinate = 1; coordinate < features.length; coordinate += 1) {
    if (coordinate % period !== phase) {
      continue;
    }
    expectedCount += 1;
    let localMaximum = 0;
    for (
      let candidate = Math.max(1, coordinate - radius);
      candidate <= Math.min(features.length - 1, coordinate + radius);
      candidate += 1
    ) {
      localMaximum = Math.max(localMaximum, features.transitions[candidate]);
    }
    if (localMaximum > baseline) {
      supportedCount += 1;
    }
  }

  return expectedCount >= 2 && supportedCount === expectedCount
    ? { period, phase }
    : estimate;
};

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
  for (const dimension of [
    options.expectedBlockWidth,
    options.expectedBlockHeight,
  ]) {
    if (
      dimension !== undefined &&
      (!Number.isInteger(dimension) || dimension <= 0)
    ) {
      throw new FixelartInputError(
        "INVALID_EXPECTED_BLOCK_DIMENSION",
        "Expected block width and height must be positive integers",
      );
    }
  }

  const horizontalFeatures = buildAxisFeatures(image, "x");
  const verticalFeatures = buildAxisFeatures(image, "y");
  const horizontal = refineFundamentalPeriod(
    horizontalFeatures,
    estimatePeriod(horizontalFeatures, options.expectedBlockWidth),
    options.expectedBlockWidth,
  );
  const vertical = refineFundamentalPeriod(
    verticalFeatures,
    estimatePeriod(verticalFeatures, options.expectedBlockHeight),
    options.expectedBlockHeight,
  );
  const expectedColumns = regularBoundaries(image.width, horizontal);
  const expectedRows = regularBoundaries(image.height, vertical);

  return {
    mode: "auto",
    columns: optimizeBoundaries(
      horizontalFeatures,
      expectedColumns,
      horizontal.period,
    ),
    rows: optimizeBoundaries(verticalFeatures, expectedRows, vertical.period),
    estimatedBlockWidth: horizontal.period,
    estimatedBlockHeight: vertical.period,
  };
};
