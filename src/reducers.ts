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

export const reduceCell = (
  data: ArrayLike<number>,
  imageWidth: number,
  bounds: { left: number; top: number; right: number; bottom: number },
  strategy: StrategiesType,
  tolerance: number,
): Pixel => {
  const count = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
  const sums = [0, 0, 0, 0];
  const reciprocalSums = [0, 0, 0, 0];
  const logarithmSums = [0, 0, 0, 0];
  const squareSums = [0, 0, 0, 0];
  const cubeSums = [0, 0, 0, 0];
  const minimums = [255, 255, 255, 255];
  const maximums = [0, 0, 0, 0];
  const containsZero = [false, false, false, false];
  const buckets: ColorBucket[] = [];

  for (let y = bounds.top; y < bounds.bottom; y += 1) {
    for (let x = bounds.left; x < bounds.right; x += 1) {
      const index = (y * imageWidth + x) * 4;
      const pixel: Pixel = [
        data[index],
        data[index + 1],
        data[index + 2],
        data[index + 3],
      ];

      for (let channel = 0; channel < 4; channel += 1) {
        const value = pixel[channel];
        sums[channel] += value;
        squareSums[channel] += value * value;
        cubeSums[channel] += value * value * value;
        minimums[channel] = Math.min(minimums[channel], value);
        maximums[channel] = Math.max(maximums[channel], value);
        if (value === 0) {
          containsZero[channel] = true;
        } else {
          reciprocalSums[channel] += 1 / value;
          logarithmSums[channel] += Math.log(value);
        }
      }

      const bucket = buckets.find((candidate) =>
        pixelsMatch(candidate.color, pixel, tolerance),
      );
      if (bucket) {
        bucket.occurrences += 1;
      } else {
        buckets.push({ color: pixel, occurrences: 1 });
      }
    }
  }

  const average = roundedChannels((channel) => sums[channel] / count);
  let winner = buckets[0];
  for (let index = 1; index < buckets.length; index += 1) {
    if (buckets[index].occurrences > winner.occurrences) {
      winner = buckets[index];
    }
  }

  if (strategy === Strategies.MAJORITY) {
    return winner.color;
  }
  if (strategy === Strategies.AVERAGE) {
    return average;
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
  if (typeof strategy === "number") {
    return winner.occurrences / count >= strategy ? winner.color : average;
  }

  throw new Error("There is no such strategy");
};
