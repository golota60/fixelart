const makeImage = (width, height, pixelAt) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(pixelAt(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, data };
};

const blendPixels = (left, right) => left.map((value, channel) =>
  Math.round((value + right[channel]) / 2)
);

const expandGrid = ({ columnWidths, rowHeights, logicalPixels, mutate }) => {
  const columns = [0];
  const rows = [0];
  for (const width of columnWidths) columns.push(columns.at(-1) + width);
  for (const height of rowHeights) rows.push(rows.at(-1) + height);

  const image = makeImage(columns.at(-1), rows.at(-1), (x, y) => {
    const column = columns.findIndex((boundary, index) =>
      index > 0 && x < boundary
    ) - 1;
    const row = rows.findIndex((boundary, index) =>
      index > 0 && y < boundary
    ) - 1;
    const original = logicalPixels[row][column];
    return mutate ? mutate({ x, y, row, column, original }) : original;
  });

  return { ...image, columns, rows };
};

module.exports = { blendPixels, expandGrid, makeImage };
