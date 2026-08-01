import { ImageDataLike } from "../types";

export interface AxisFeatures {
  length: number;
  transitions: Float64Array;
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

export const buildAxisFeatures = (
  image: ImageDataLike,
  axis: "x" | "y",
): AxisFeatures => {
  const length = axis === "x" ? image.width : image.height;
  const samplesPerTransition = axis === "x" ? image.height : image.width;
  const transitions = new Float64Array(length);

  for (let coordinate = 1; coordinate < length; coordinate += 1) {
    let total = 0;
    for (let sample = 0; sample < samplesPerTransition; sample += 1) {
      const leftX = axis === "x" ? coordinate - 1 : sample;
      const leftY = axis === "x" ? sample : coordinate - 1;
      const rightX = axis === "x" ? coordinate : sample;
      const rightY = axis === "x" ? sample : coordinate;
      const leftOffset = (leftY * image.width + leftX) * 4;
      const rightOffset = (rightY * image.width + rightX) * 4;
      total += premultipliedDifference(image.data, leftOffset, rightOffset);
    }
    transitions[coordinate] = total / samplesPerTransition;
  }

  return { length, transitions };
};
