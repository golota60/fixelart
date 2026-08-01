const test = require("node:test");
const assert = require("node:assert/strict");
const { fixImage, Strategies } = require("../dist/index.js");
const { expandGrid } = require("./helpers.js");

const colors = [
  [220, 20, 40, 255],
  [20, 180, 60, 255],
  [30, 70, 220, 255],
  [240, 190, 20, 255],
];

const logicalFixture = (columns, rows) =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      colors[(row + column) % colors.length]
    )
  );

const detect = (image, grid = { mode: "auto" }) => fixImage(image, {
  grid,
  strategy: Strategies.MAJORITY,
});

test("auto mode detects regular 4 by 4 source blocks", () => {
  const image = expandGrid({
    columnWidths: [4, 4, 4, 4, 4, 4],
    rowHeights: [4, 4, 4, 4, 4],
    logicalPixels: logicalFixture(6, 5),
  });

  const result = detect(image);

  assert.deepEqual(result.grid, {
    mode: "auto",
    columns: [0, 4, 8, 12, 16, 20, 24],
    rows: [0, 4, 8, 12, 16, 20],
    estimatedBlockWidth: 4,
    estimatedBlockHeight: 4,
  });
  assert.deepEqual([result.image.width, result.image.height], [6, 5]);
});

test("auto mode estimates rectangular source block axes independently", () => {
  const image = expandGrid({
    columnWidths: [5, 5, 5, 5, 5, 5],
    rowHeights: [3, 3, 3, 3, 3, 3],
    logicalPixels: logicalFixture(6, 6),
  });

  const result = detect(image);

  assert.deepEqual(result.grid.columns, [0, 5, 10, 15, 20, 25, 30]);
  assert.deepEqual(result.grid.rows, [0, 3, 6, 9, 12, 15, 18]);
  assert.equal(result.grid.estimatedBlockWidth, 5);
  assert.equal(result.grid.estimatedBlockHeight, 3);
});

test("auto mode includes image edges around a shifted regular lattice", () => {
  const image = expandGrid({
    columnWidths: [2, 4, 4, 4, 2],
    rowHeights: [1, 3, 3, 3, 2],
    logicalPixels: logicalFixture(5, 5),
  });

  const result = detect(image);

  assert.deepEqual(result.grid.columns, [0, 2, 6, 10, 14, 16]);
  assert.deepEqual(result.grid.rows, [0, 1, 4, 7, 10, 12]);
  assert.equal(result.grid.estimatedBlockWidth, 4);
  assert.equal(result.grid.estimatedBlockHeight, 3);
});

test("hidden RGB values under alpha zero do not change auto metadata", () => {
  const transparentFixture = Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 6 }, (_, column) =>
      (row + column) % 2 === 0
        ? [180, 40, 220, 255]
        : [0, 0, 0, 0]
    )
  );
  const fixture = {
    columnWidths: [4, 4, 4, 4, 4, 4],
    rowHeights: [4, 4, 4, 4, 4],
    logicalPixels: transparentFixture,
  };
  const unchanged = expandGrid(fixture);
  const hiddenRgbChanged = expandGrid({
    ...fixture,
    mutate: ({ x, y, original }) => original[3] === 0
      ? [(x * 47) % 256, (y * 83) % 256, ((x + y) * 29) % 256, 0]
      : original,
  });

  assert.deepEqual(detect(hiddenRgbChanged).grid, detect(unchanged).grid);
  assert.equal(detect(hiddenRgbChanged).grid.estimatedBlockWidth, 4);
  assert.equal(detect(hiddenRgbChanged).grid.estimatedBlockHeight, 4);
});

test("omitting grid selects automatic detection", () => {
  const image = expandGrid({
    columnWidths: [4, 4, 4, 4, 4],
    rowHeights: [4, 4, 4, 4, 4],
    logicalPixels: logicalFixture(5, 5),
  });

  const result = fixImage(image, { strategy: Strategies.MAJORITY });

  assert.equal(result.grid.mode, "auto");
  assert.deepEqual(result.grid.columns, [0, 4, 8, 12, 16, 20]);
  assert.deepEqual(result.grid.rows, [0, 4, 8, 12, 16, 20]);
});
