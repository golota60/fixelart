import { ImageDataLike } from "../types";

export interface AxisFeatures {
  length: number;
  transitions: Float64Array;
  localDispersion?: Float64Array;
}

const premultipliedDifference = (
  data: ImageDataLike["data"],
  leftOffset: number,
  rightOffset: number,
): number => {
  const leftAlpha = data[leftOffset + 3] / 255;
  const rightAlpha = data[rightOffset + 3] / 255;
  let difference = Math.abs(leftAlpha - rightAlpha);

  for (let channel = 0; channel < 3; channel += 1) {
    const left = (data[leftOffset + channel] / 255) * leftAlpha;
    const right = (data[rightOffset + channel] / 255) * rightAlpha;
    difference += Math.abs(left - right);
  }

  return difference / 4;
};

const premultipliedChannel = (
  data: ImageDataLike["data"],
  offset: number,
  channel: number,
): number => {
  const alpha = data[offset + 3] / 255;
  return channel === 3 ? alpha : (data[offset + channel] / 255) * alpha;
};

export const buildAxisFeatures = (
  image: ImageDataLike,
  axis: "x" | "y",
): AxisFeatures => {
  const length = axis === "x" ? image.width : image.height;
  const samplesPerTransition = axis === "x" ? image.height : image.width;
  const transitions = new Float64Array(length);
  const localDispersion = new Float64Array(length);

  for (let coordinate = 1; coordinate < length; coordinate += 1) {
    let total = 0;
    let dispersion = 0;
    for (let sample = 0; sample < samplesPerTransition; sample += 1) {
      const leftX = axis === "x" ? coordinate - 1 : sample;
      const leftY = axis === "x" ? sample : coordinate - 1;
      const rightX = axis === "x" ? coordinate : sample;
      const rightY = axis === "x" ? sample : coordinate;
      const leftOffset = (leftY * image.width + leftX) * 4;
      const rightOffset = (rightY * image.width + rightX) * 4;
      total += premultipliedDifference(image.data, leftOffset, rightOffset);

      for (const [start, end] of [
        [Math.max(0, coordinate - 2), coordinate],
        [coordinate, Math.min(length, coordinate + 2)],
      ]) {
        const count = end - start;
        if (count < 2) {
          continue;
        }
        for (let channel = 0; channel < 4; channel += 1) {
          let sum = 0;
          let squareSum = 0;
          for (let position = start; position < end; position += 1) {
            const x = axis === "x" ? position : sample;
            const y = axis === "x" ? sample : position;
            const value = premultipliedChannel(
              image.data,
              (y * image.width + x) * 4,
              channel,
            );
            sum += value;
            squareSum += value * value;
          }
          dispersion += squareSum / count - (sum / count) ** 2;
        }
      }
    }
    transitions[coordinate] = total / samplesPerTransition;
    localDispersion[coordinate] = dispersion / (samplesPerTransition * 8);
  }

  return { length, transitions, localDispersion };
};
