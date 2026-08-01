import { reduceCell, StrategiesType } from "./reducers";
import { FixedImageData, GridMetadata, ImageDataLike } from "./types";

export const renderGrid = (
  image: ImageDataLike,
  grid: GridMetadata,
  strategy: StrategiesType,
  tolerance: number,
  scale: number,
): FixedImageData => {
  const logicalWidth = grid.columns.length - 1;
  const logicalHeight = grid.rows.length - 1;
  const logicalData = new Uint8ClampedArray(logicalWidth * logicalHeight * 4);

  for (let row = 0; row < logicalHeight; row += 1) {
    for (let column = 0; column < logicalWidth; column += 1) {
      const pixel = reduceCell(
        image.data,
        image.width,
        {
          left: grid.columns[column],
          top: grid.rows[row],
          right: grid.columns[column + 1],
          bottom: grid.rows[row + 1],
        },
        strategy,
        tolerance,
      );
      logicalData.set(pixel, (row * logicalWidth + column) * 4);
    }
  }

  if (scale === 1) {
    return {
      width: logicalWidth,
      height: logicalHeight,
      data: logicalData,
    };
  }

  const width = logicalWidth * scale;
  const height = logicalHeight * scale;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let logicalY = 0; logicalY < logicalHeight; logicalY += 1) {
    for (let logicalX = 0; logicalX < logicalWidth; logicalX += 1) {
      const sourceIndex = (logicalY * logicalWidth + logicalX) * 4;
      for (let blockY = 0; blockY < scale; blockY += 1) {
        for (let blockX = 0; blockX < scale; blockX += 1) {
          const targetX = logicalX * scale + blockX;
          const targetY = logicalY * scale + blockY;
          const targetIndex = (targetY * width + targetX) * 4;
          data.set(logicalData.subarray(sourceIndex, sourceIndex + 4), targetIndex);
        }
      }
    }
  }

  return { width, height, data };
};
