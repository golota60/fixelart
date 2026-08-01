const test = require("node:test");
const assert = require("node:assert/strict");
const {
  __estimatePeriodForTesting,
  fixImage,
  Strategies,
} = require("../dist/index.js");
const { blendPixels, expandGrid, makeImage } = require("./helpers.js");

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

test("auto mode optimizes moderately uneven row and column boundaries", () => {
  const logicalPixels = logicalFixture(4, 3);
  const fixture = expandGrid({
    columnWidths: [4, 5, 3, 4],
    rowHeights: [3, 4, 3],
    logicalPixels,
  });

  const result = detect(fixture);

  assert.equal(result.grid.estimatedBlockWidth, 4);
  assert.equal(result.grid.estimatedBlockHeight, 4);
  assert.deepEqual(result.grid.columns, [0, 4, 9, 12, 16]);
  assert.deepEqual(result.grid.rows, [0, 3, 7, 10]);
  assert.deepEqual([...result.image.data], logicalPixels.flat(2));
});

test("nonpositive expected dimensions do not disable fundamental refinement", () => {
  const fixture = expandGrid({
    columnWidths: [4, 5, 3, 4],
    rowHeights: [3, 4, 3],
    logicalPixels: logicalFixture(4, 3),
  });

  for (const expectedDimension of [0, -4]) {
    const result = detect(fixture, {
      mode: "auto",
      expectedBlockWidth: expectedDimension,
      expectedBlockHeight: expectedDimension,
    });

    assert.equal(result.grid.estimatedBlockWidth, 4);
    assert.equal(result.grid.estimatedBlockHeight, 4);
    assert.deepEqual(result.grid.columns, [0, 4, 9, 12, 16]);
    assert.deepEqual(result.grid.rows, [0, 3, 7, 10]);
  }
});

test("auto mode recovers uneven boundaries through deterministic noise and blur", () => {
  const logicalPixels = logicalFixture(5, 4);
  const fixture = expandGrid({
    columnWidths: [4, 5, 3, 4, 4],
    rowHeights: [3, 4, 3, 3],
    logicalPixels,
    mutate: ({ x, y, row, column, original }) => {
      if (x === 9 && column === 2) {
        return blendPixels(logicalPixels[row][column - 1], original);
      }
      if ((x * 17 + y * 31) % 29 === 0) {
        return [127, 131, 137, 255];
      }
      return original;
    },
  });

  const automatic = detect(fixture);
  const replay = fixImage(fixture, {
    grid: {
      mode: "manual",
      columns: automatic.grid.columns,
      rows: automatic.grid.rows,
    },
    strategy: Strategies.MAJORITY,
  });

  assert.deepEqual(automatic.grid.columns, [0, 4, 9, 12, 16, 20]);
  assert.deepEqual(automatic.grid.rows, [0, 3, 7, 10, 13]);
  assert.deepEqual([...automatic.image.data], logicalPixels.flat(2));
  assert.deepEqual([...replay.image.data], [...automatic.image.data]);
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

test("expected width and height hints influence supported rankings without forcing an unsupported period", () => {
  const channelValues = [0, 100, 85, 185, 170, 70];
  const image = expandGrid({
    columnWidths: [4, 4, 4, 4, 4, 4],
    rowHeights: [4, 4, 4, 4, 4, 4],
    logicalPixels: Array.from({ length: 6 }, (_, row) =>
      Array.from({ length: 6 }, (_, column) => [
        channelValues[column],
        channelValues[row],
        0,
        255,
      ])
    ),
  });

  const withoutHints = detect(image).grid;
  const supportedHints = detect(image, {
    mode: "auto",
    expectedBlockWidth: 8,
    expectedBlockHeight: 8,
  }).grid;
  const unsupportedHints = detect(image, {
    mode: "auto",
    expectedBlockWidth: 11,
    expectedBlockHeight: 11,
  }).grid;

  assert.deepEqual(
    [withoutHints.estimatedBlockWidth, withoutHints.estimatedBlockHeight],
    [4, 4],
  );
  assert.deepEqual(
    [supportedHints.estimatedBlockWidth, supportedHints.estimatedBlockHeight],
    [8, 8],
  );
  assert.deepEqual(supportedHints.columns, [0, 4, 12, 20, 24]);
  assert.deepEqual(supportedHints.rows, [0, 4, 12, 20, 24]);
  assert.deepEqual(
    [unsupportedHints.estimatedBlockWidth, unsupportedHints.estimatedBlockHeight],
    [8, 8],
  );
  assert.notEqual(unsupportedHints.estimatedBlockWidth, 11);
  assert.notEqual(unsupportedHints.estimatedBlockHeight, 11);
});

test("flat auto input falls back to one source pixel per output cell", () => {
  const image = makeImage(5, 3, () => [30, 60, 90, 255]);

  const result = detect(image);

  assert.deepEqual(result.grid, {
    mode: "auto",
    columns: [0, 1, 2, 3, 4, 5],
    rows: [0, 1, 2, 3],
    estimatedBlockWidth: 1,
    estimatedBlockHeight: 1,
  });
  assert.deepEqual([result.image.width, result.image.height], [5, 3]);
  assert.deepEqual([...result.image.data], [...image.data]);
});

const controlledAxisFeatures = (length, adjustments) => {
  const transitions = new Float64Array(length).fill(1);
  transitions[0] = 0;
  for (const [coordinate, adjustment] of adjustments) {
    transitions[coordinate] += adjustment;
  }
  return { length, transitions };
};

test("period ranking prefers higher evidence before boundary support", () => {
  const features = controlledAxisFeatures(20, [
    [1, 0.4375], [5, 0.4375],
    [3, 0.25], [11, 0.25], [19, 0.25],
    [7, -0.6875], [15, -0.6875], [2, -0.25],
  ]);

  assert.deepEqual(__estimatePeriodForTesting(features), {
    period: 4,
    phase: 1,
  });
});

test("period ranking prefers more supported boundaries when evidence ties", () => {
  const features = controlledAxisFeatures(20, [
    [1, 0.375], [5, 0.375],
    [3, 0.25], [11, 0.25], [19, 0.25],
    [7, -0.625], [15, -0.625], [2, -0.25],
  ]);

  assert.deepEqual(__estimatePeriodForTesting(features), {
    period: 8,
    phase: 3,
  });
});

test("period ranking prefers the smaller period when evidence and support tie", () => {
  const features = controlledAxisFeatures(20, [
    [1, 1], [9, 1], [17, 1],
    [2, -0.25], [3, -0.25], [4, -0.25], [6, -0.25],
    [7, -0.25], [8, -0.25], [10, -0.25], [11, -0.25],
    [12, -0.25], [14, -0.25], [15, -0.25], [16, -0.25],
  ]);

  assert.deepEqual(__estimatePeriodForTesting(features), {
    period: 4,
    phase: 1,
  });
});

test("period ranking prefers the smaller phase when all other ranks tie", () => {
  const features = controlledAxisFeatures(16, [
    [1, 0.25], [6, 0.25], [11, 0.25],
    [2, 0.25], [7, 0.25], [12, 0.25],
    [3, -0.25], [4, -0.25], [5, -0.25],
    [8, -0.25], [9, -0.25], [10, -0.25],
  ]);

  assert.deepEqual(__estimatePeriodForTesting(features), {
    period: 5,
    phase: 1,
  });
});
