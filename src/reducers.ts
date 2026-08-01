export type Pixel = [number, number, number, number];

export const Strategies = Object.freeze({
  MAJORITY: "majority",
  AVERAGE: "average",
  HARMONIC: "harmonic",
  GEOMETRIC: "geometric",
  MIDRANGE: "midrange",
  QUADRATIC: "quadratic",
  CUBIC: "cubic",
  ALG05: 0.05,
  ALG10: 0.1,
  ALG20: 0.2,
  ALG30: 0.3,
  ALG40: 0.4,
  ALG50: 0.5,
  ALG60: 0.6,
  ALG70: 0.7,
  ALG80: 0.8,
  ALG90: 0.9,
} as const);

export type StrategiesType = (typeof Strategies)[keyof typeof Strategies];

interface ColorBucket {
  color: Pixel;
  occurrences: number;
  order: number;
}

const withinTolerance = (a: number, b: number, tolerance: number) =>
  Math.abs(a - b) <= tolerance;

const pixelsMatch = (a: Pixel, b: Pixel, tolerance: number): boolean =>
  withinTolerance(a[0], b[0], tolerance) &&
  withinTolerance(a[1], b[1], tolerance) &&
  withinTolerance(a[2], b[2], tolerance) &&
  withinTolerance(a[3], b[3], tolerance);

const roundedChannels = (
  calculate: (channel: number) => number,
): Pixel => [
  Math.round(calculate(0)),
  Math.round(calculate(1)),
  Math.round(calculate(2)),
  Math.round(calculate(3)),
];

const rgbaKey = (pixel: Pixel): number =>
  ((pixel[0] * 256 + pixel[1]) * 256 + pixel[2]) * 256 + pixel[3];

const spatialKey = (coordinates: Pixel): string => coordinates.join(",");

const binCoordinates = (pixel: Pixel, binSize: number): Pixel => [
  Math.floor(pixel[0] / binSize),
  Math.floor(pixel[1] / binSize),
  Math.floor(pixel[2] / binSize),
  Math.floor(pixel[3] / binSize),
];

const findToleranceBucket = (
  pixel: Pixel,
  coordinates: Pixel,
  tolerance: number,
  spatialBuckets: Map<string, ColorBucket[]>,
): ColorBucket | undefined => {
  let found: ColorBucket | undefined;
  for (let redOffset = -1; redOffset <= 1; redOffset += 1) {
    for (let greenOffset = -1; greenOffset <= 1; greenOffset += 1) {
      for (let blueOffset = -1; blueOffset <= 1; blueOffset += 1) {
        for (let alphaOffset = -1; alphaOffset <= 1; alphaOffset += 1) {
          const candidates = spatialBuckets.get(spatialKey([
            coordinates[0] + redOffset,
            coordinates[1] + greenOffset,
            coordinates[2] + blueOffset,
            coordinates[3] + alphaOffset,
          ]));
          if (!candidates) {
            continue;
          }
          for (const candidate of candidates) {
            if (
              (!found || candidate.order < found.order) &&
              pixelsMatch(candidate.color, pixel, tolerance)
            ) {
              found = candidate;
            }
          }
        }
      }
    }
  }
  return found;
};

export const reduceCell = (
  data: ArrayLike<number>,
  imageWidth: number,
  bounds: { left: number; top: number; right: number; bottom: number },
  strategy: StrategiesType,
  tolerance: number,
): Pixel => {
  const count = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
  const needsAverage = strategy === Strategies.AVERAGE || typeof strategy === "number";
  const needsMajority = strategy === Strategies.MAJORITY || typeof strategy === "number";
  const sums = [0, 0, 0, 0];
  const reciprocalSums = [0, 0, 0, 0];
  const logarithmSums = [0, 0, 0, 0];
  const squareSums = [0, 0, 0, 0];
  const cubeSums = [0, 0, 0, 0];
  const minimums = [255, 255, 255, 255];
  const maximums = [0, 0, 0, 0];
  const containsZero = [false, false, false, false];
  const exactBuckets = needsMajority && tolerance === 0
    ? new Map<number, ColorBucket>()
    : undefined;
  const spatialBuckets = needsMajority && tolerance !== 0
    ? new Map<string, ColorBucket[]>()
    : undefined;
  const binSize = Math.max(tolerance, 1);
  let winner: ColorBucket | undefined;
  let nextBucketOrder = 0;

  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    for (let x = bounds.left; x < bounds.right; x += 1) {
      const index = (y * imageWidth + x) * 4;

      for (let channel = 0; channel < 4; channel += 1) {
        const value = data[index + channel];
        if (needsAverage) {
          sums[channel] += value;
        }
        if (strategy === Strategies.HARMONIC) {
          if (value === 0) {
            containsZero[channel] = true;
          } else {
            reciprocalSums[channel] += 1 / value;
          }
        } else if (strategy === Strategies.GEOMETRIC) {
          if (value === 0) {
            containsZero[channel] = true;
          } else {
            logarithmSums[channel] += Math.log(value);
          }
        } else if (strategy === Strategies.MIDRANGE) {
          minimums[channel] = Math.min(minimums[channel], value);
          maximums[channel] = Math.max(maximums[channel], value);
        } else if (strategy === Strategies.QUADRATIC) {
          squareSums[channel] += value * value;
        } else if (strategy === Strategies.CUBIC) {
          cubeSums[channel] += value * value * value;
        }
      }

      if (!needsMajority) {
        continue;
      }

      const pixel: Pixel = [
        data[index],
        data[index + 1],
        data[index + 2],
        data[index + 3],
      ];
      let bucket: ColorBucket | undefined;
      let coordinates: Pixel | undefined;
      if (exactBuckets) {
        bucket = exactBuckets.get(rgbaKey(pixel));
      } else if (spatialBuckets) {
        coordinates = binCoordinates(pixel, binSize);
        bucket = findToleranceBucket(
          pixel,
          coordinates,
          tolerance,
          spatialBuckets,
        );
      }

      if (bucket) {
        bucket.occurrences += 1;
      } else {
        bucket = { color: pixel, occurrences: 1, order: nextBucketOrder };
        nextBucketOrder += 1;
        if (exactBuckets) {
          exactBuckets.set(rgbaKey(pixel), bucket);
        } else if (spatialBuckets && coordinates) {
          const key = spatialKey(coordinates);
          const existing = spatialBuckets.get(key);
          if (existing) {
            existing.push(bucket);
          } else {
            spatialBuckets.set(key, [bucket]);
          }
        }
      }

      if (
        !winner ||
        bucket.occurrences > winner.occurrences ||
        (
          bucket.occurrences === winner.occurrences &&
          bucket.order < winner.order
        )
      ) {
        winner = bucket;
      }
    }
  }

  if (strategy === Strategies.AVERAGE) {
    return roundedChannels((channel) => sums[channel] / count);
  }
  if (strategy === Strategies.HARMONIC) {
    return roundedChannels((channel) =>
      containsZero[channel] ? 0 : count / reciprocalSums[channel],
    );
  }
  if (strategy === Strategies.GEOMETRIC) {
    return roundedChannels((channel) =>
      containsZero[channel] ? 0 : Math.exp(logarithmSums[channel] / count),
    );
  }
  if (strategy === Strategies.MIDRANGE) {
    return roundedChannels((channel) =>
      (minimums[channel] + maximums[channel]) / 2,
    );
  }
  if (strategy === Strategies.QUADRATIC) {
    return roundedChannels((channel) =>
      Math.sqrt(squareSums[channel] / count),
    );
  }
  if (strategy === Strategies.CUBIC) {
    return roundedChannels((channel) =>
      Math.cbrt(cubeSums[channel] / count),
    );
  }
  if (strategy === Strategies.MAJORITY && winner) {
    return winner.color;
  }
  if (typeof strategy === "number" && winner) {
    return winner.occurrences / count >= strategy
      ? winner.color
      : roundedChannels((channel) => sums[channel] / count);
  }

  throw new Error("There is no such strategy");
};
