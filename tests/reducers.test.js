const test = require("node:test");
const assert = require("node:assert/strict");
const { fixImage, Strategies, FixelartInputError } = require("../dist/index.js");
const { makeImage } = require("./helpers.js");

const reduceOneCell = (pixels, strategy, options = {}) => {
  const image = makeImage(pixels.length, 1, (x) => pixels[x]);
  return fixImage(image, {
    grid: { mode: "manual", columns: [0, pixels.length], rows: [0, 1] },
    strategy,
    ...options,
  }).image.data;
};

test("rejects a missing strategy with a classified error", () => {
  const image = makeImage(1, 1, () => [10, 20, 30, 255]);
  assert.throws(
    () => fixImage(image, {
      grid: { mode: "manual", columns: [0, 1], rows: [0, 1] },
    }),
    (error) => error instanceof FixelartInputError && error.code === "INVALID_STRATEGY",
  );
});

for (const [name, strategy] of [
  ["unknown string", "unknown"],
  ["unsupported numeric threshold", 0.123],
]) {
  test(`rejects an ${name} strategy with a classified error`, () => {
    const image = makeImage(1, 1, () => [10, 20, 30, 255]);
    assert.throws(
      () => fixImage(image, {
        grid: { mode: "manual", columns: [0, 1], rows: [0, 1] },
        strategy,
      }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_STRATEGY",
    );
  });
}

for (const [name, tolerance] of [
  ["negative", -1],
  ["infinite", Infinity],
  ["NaN", NaN],
]) {
  test(`rejects ${name} tolerance with a classified error`, () => {
    const image = makeImage(1, 1, () => [10, 20, 30, 255]);
    assert.throws(
      () => fixImage(image, {
        grid: { mode: "manual", columns: [0, 1], rows: [0, 1] },
        strategy: Strategies.MAJORITY,
        tolerance,
      }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_TOLERANCE",
    );
  });
}

test("average reduction skips majority counting for a high-cardinality cell", () => {
  const image = makeImage(65_536, 1, (x) => [
    x & 255,
    (x >> 8) & 255,
    0,
    255,
  ]);
  const startedAt = performance.now();
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 65_536], rows: [0, 1] },
    strategy: Strategies.AVERAGE,
    tolerance: 0,
  });
  const elapsed = performance.now() - startedAt;
  assert.deepEqual([...result.image.data], [128, 128, 0, 255]);
  assert.ok(elapsed < 1_500, `average reduction took ${elapsed.toFixed(0)}ms`);
});

test("exact majority counting is keyed for a high-cardinality cell", () => {
  const image = makeImage(65_536, 1, (x) => [
    x & 255,
    (x >> 8) & 255,
    0,
    255,
  ]);
  const startedAt = performance.now();
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 65_536], rows: [0, 1] },
    strategy: Strategies.MAJORITY,
    tolerance: 0,
  });
  const elapsed = performance.now() - startedAt;
  assert.deepEqual([...result.image.data], [0, 0, 0, 255]);
  assert.ok(elapsed < 1_500, `majority reduction took ${elapsed.toFixed(0)}ms`);
});

test("majority tolerance zero still counts identical colors", () => {
  const image = makeImage(2, 2, (x, y) =>
    x + y < 2 ? [10, 10, 10, 255] : [200, 200, 200, 255]
  );
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 2], rows: [0, 2] },
    strategy: Strategies.MAJORITY,
    tolerance: 0,
  });
  assert.deepEqual([...result.image.data], [10, 10, 10, 255]);
});

test("geometric mean returns zero for a channel containing zero", () => {
  const image = makeImage(2, 1, (x) => x === 0 ? [0, 16, 16, 255] : [16, 16, 16, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 2], rows: [0, 1] },
    strategy: Strategies.GEOMETRIC,
  });
  assert.equal(result.image.data[0], 0);
  assert.deepEqual([...result.image.data], [0, 16, 16, 255]);
});

for (const [name, strategy, expected] of [
  ["arithmetic", Strategies.AVERAGE, 7],
  ["harmonic", Strategies.HARMONIC, 2],
  ["geometric", Strategies.GEOMETRIC, 4],
  ["midrange", Strategies.MIDRANGE, 9],
  ["quadratic", Strategies.QUADRATIC, 10],
  ["cubic", Strategies.CUBIC, 11],
]) {
  test(`${name} reducer applies its channel formula to varying alpha`, () => {
    const data = reduceOneCell([
      [1, 1, 1, 1],
      [4, 4, 4, 4],
      [16, 16, 16, 16],
    ], strategy);
    assert.deepEqual([...data], [expected, expected, expected, expected]);
  });
}

test("harmonic mean returns zero for each channel containing zero", () => {
  const data = reduceOneCell([
    [0, 16, 0, 255],
    [16, 16, 16, 255],
  ], Strategies.HARMONIC);
  assert.deepEqual([...data], [0, 16, 0, 255]);
});

test("majority comparison includes colors exactly at the tolerance", () => {
  const data = reduceOneCell([
    [200, 200, 200, 255],
    [10, 20, 30, 255],
    [12, 22, 32, 255],
  ], Strategies.MAJORITY, { tolerance: 2 });
  assert.deepEqual([...data], [10, 20, 30, 255]);
});

test("majority ties select the first encountered winning color", () => {
  const data = reduceOneCell([
    [20, 30, 40, 255],
    [200, 210, 220, 255],
    [20, 30, 40, 255],
    [200, 210, 220, 255],
  ], Strategies.MAJORITY, { tolerance: 0 });
  assert.deepEqual([...data], [20, 30, 40, 255]);
});

for (const [name, strategy, expected] of [
  ["ALG05", Strategies.ALG05, 10],
  ["ALG10", Strategies.ALG10, 10],
  ["ALG20", Strategies.ALG20, 10],
  ["ALG30", Strategies.ALG30, 10],
  ["ALG40", Strategies.ALG40, 10],
  ["ALG50", Strategies.ALG50, 10],
  ["ALG60", Strategies.ALG60, 10],
  ["ALG70", Strategies.ALG70, 50],
  ["ALG80", Strategies.ALG80, 50],
  ["ALG90", Strategies.ALG90, 50],
]) {
  test(`${name} selects majority only when its coverage reaches the threshold`, () => {
    const data = reduceOneCell([
      [10, 10, 10, 255],
      [10, 10, 10, 255],
      [10, 10, 10, 255],
      [10, 10, 10, 255],
      [10, 10, 10, 255],
      [10, 10, 10, 255],
      [50, 50, 50, 255],
      [90, 90, 90, 255],
      [130, 130, 130, 255],
      [170, 170, 170, 255],
    ], strategy, { tolerance: 0 });
    assert.deepEqual([...data], [expected, expected, expected, 255]);
  });
}

test("threshold coverage uses the actual area of a partial edge cell", () => {
  const image = makeImage(5, 1, (x) => [x < 3 ? 100 : 10 + (x - 3) * 10, 0, 0, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", blockWidth: 3, blockHeight: 1 },
    strategy: Strategies.ALG50,
    tolerance: 0,
  });
  assert.deepEqual([...result.image.data], [100, 0, 0, 255, 10, 0, 0, 255]);
});

test("scale three duplicates logical pixels into exact RGBA blocks", () => {
  const image = makeImage(2, 2, (x, y) => [1 + x * 4 + y * 8, 2 + x * 4 + y * 8, 3 + x * 4 + y * 8, 4 + x * 4 + y * 8]);
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 1, 2], rows: [0, 1, 2] },
    strategy: Strategies.MAJORITY,
    tolerance: 0,
    scale: 3,
  });
  const topRow = [
    1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4,
    5, 6, 7, 8, 5, 6, 7, 8, 5, 6, 7, 8,
  ];
  const bottomRow = [
    9, 10, 11, 12, 9, 10, 11, 12, 9, 10, 11, 12,
    13, 14, 15, 16, 13, 14, 15, 16, 13, 14, 15, 16,
  ];
  assert.deepEqual([result.image.width, result.image.height], [6, 6]);
  assert.deepEqual([...result.image.data], [
    ...topRow, ...topRow, ...topRow,
    ...bottomRow, ...bottomRow, ...bottomRow,
  ]);
});
