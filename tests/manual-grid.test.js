const test = require("node:test");
const assert = require("node:assert/strict");
const { fixImage, Strategies, FixelartInputError } = require("../dist/index.js");
const { makeImage } = require("./helpers.js");

const containerFactories = [
  ["number[]", (values) => [...values]],
  ["Uint8Array", (values) => Uint8Array.from(values)],
  ["Uint8ClampedArray", (values) => Uint8ClampedArray.from(values)],
  ["Buffer", (values) => Buffer.from(values)],
];

test("supported RGBA containers produce equivalent output", () => {
  const values = [
    10, 20, 30, 255, 11, 21, 31, 255,
    200, 210, 220, 255, 201, 211, 221, 255,
  ];
  const outputs = containerFactories.map(([, create]) => fixImage({
    width: 4,
    height: 1,
    data: create(values),
  }, {
    grid: { mode: "manual", columns: [0, 2, 4], rows: [0, 1] },
    strategy: Strategies.AVERAGE,
  }));

  for (const result of outputs) {
    assert.deepEqual([result.image.width, result.image.height], [2, 1]);
    assert.deepEqual([...result.image.data], [
      11, 21, 31, 255,
      201, 211, 221, 255,
    ]);
  }
});

test("fixImage leaves every supported source container unchanged", () => {
  const values = [
    10, 20, 30, 255, 11, 21, 31, 255,
    200, 210, 220, 255, 201, 211, 221, 255,
  ];

  for (const [name, create] of containerFactories) {
    const data = create(values);
    const before = [...data];
    fixImage({ width: 4, height: 1, data }, {
      grid: { mode: "manual", columns: [0, 2, 4], rows: [0, 1] },
      strategy: Strategies.MAJORITY,
    });
    assert.deepEqual([...data], before, name);
  }
});

test("manual exact boundaries produce one output pixel per cell", () => {
  const image = makeImage(4, 2, (x) => x < 2 ? [10, 20, 30, 255] : [200, 210, 220, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 2, 4], rows: [0, 2] },
    strategy: Strategies.MAJORITY,
  });
  assert.deepEqual([result.image.width, result.image.height], [2, 1]);
  assert.deepEqual(result.grid.columns, [0, 2, 4]);
  assert.deepEqual(result.grid.rows, [0, 2]);
  assert.ok(result.image.data instanceof Uint8ClampedArray);
  assert.deepEqual([...result.image.data], [
    10, 20, 30, 255,
    200, 210, 220, 255,
  ]);
});

test("manual regular grids preserve partial edge cells", () => {
  const image = makeImage(7, 5, () => [20, 30, 40, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", blockWidth: 3, blockHeight: 2, offsetX: 1, offsetY: 1 },
    strategy: Strategies.MAJORITY,
  });
  assert.deepEqual(result.grid.columns, [0, 1, 4, 7]);
  assert.deepEqual(result.grid.rows, [0, 1, 3, 5]);
  assert.deepEqual([result.image.width, result.image.height], [3, 3]);
});

test("manual regular grids normalize equivalent lattice offsets", () => {
  const image = makeImage(7, 5, () => [20, 30, 40, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", blockWidth: 3, blockHeight: 2, offsetX: -2, offsetY: 5 },
    strategy: Strategies.MAJORITY,
  });
  assert.deepEqual(result.grid.columns, [0, 1, 4, 7]);
  assert.deepEqual(result.grid.rows, [0, 1, 3, 5]);
});

test("exact manual replay of auto metadata is byte-identical", () => {
  const image = makeImage(12, 8, (x, y) => [
    Math.floor(x / 4) * 80,
    Math.floor(y / 4) * 100,
    (Math.floor(x / 4) + Math.floor(y / 4)) * 30,
    255,
  ]);
  const options = {
    strategy: Strategies.AVERAGE,
    tolerance: 0,
    scale: 2,
  };
  const automatic = fixImage(image, {
    ...options,
    grid: { mode: "auto", expectedBlockWidth: 4, expectedBlockHeight: 4 },
  });
  const replay = fixImage(image, {
    ...options,
    grid: {
      mode: "manual",
      columns: automatic.grid.columns,
      rows: automatic.grid.rows,
    },
  });

  assert.deepEqual([...replay.image.data], [...automatic.image.data]);
  assert.deepEqual(
    [replay.image.width, replay.image.height],
    [
      (automatic.grid.columns.length - 1) * options.scale,
      (automatic.grid.rows.length - 1) * options.scale,
    ],
  );
});

test("manual exact boundaries report median cell dimensions", () => {
  const image = makeImage(8, 6, () => [20, 30, 40, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 1, 3, 7, 8], rows: [0, 1, 4, 6] },
    strategy: Strategies.MAJORITY,
  });
  assert.equal(result.grid.estimatedBlockWidth, 1.5);
  assert.equal(result.grid.estimatedBlockHeight, 2);
});

for (const [name, image, options, code] of [
  ["null image", null, { strategy: Strategies.MAJORITY }, "INVALID_IMAGE"],
  ["null options", makeImage(1, 1, () => [0, 0, 0, 255]), null, "INVALID_OPTIONS"],
  ["an explicit null grid", makeImage(1, 1, () => [0, 0, 0, 255]), { grid: null, strategy: Strategies.MAJORITY }, "INVALID_GRID_STRUCTURE"],
]) {
  test(`rejects ${name} with a classified error`, () => {
    assert.throws(
      () => fixImage(image, options),
      (error) => error instanceof FixelartInputError && error.code === code,
    );
  });
}

test("rejects malformed RGBA length with a classified error", () => {
  assert.throws(
    () => fixImage({ width: 2, height: 2, data: [0, 0, 0, 0] }, {
      grid: { mode: "manual", columns: [0, 2], rows: [0, 2] },
      strategy: Strategies.MAJORITY,
    }),
    (error) => error instanceof FixelartInputError && error.code === "INVALID_RGBA_LENGTH",
  );
});

test("rejects malformed RGBA data containers", () => {
  assert.throws(
    () => fixImage({ width: 1, height: 1, data: { length: 4 } }, {
      grid: { mode: "manual", columns: [0, 1], rows: [0, 1] },
      strategy: Strategies.MAJORITY,
    }),
    (error) => error instanceof FixelartInputError && error.code === "INVALID_RGBA_DATA",
  );
});

test("rejects unsupported RGBA array values", () => {
  for (const data of [
    [-1, 0, 0, 255],
    [1.5, 0, 0, 255],
  ]) {
    assert.throws(
      () => fixImage({ width: 1, height: 1, data }, {
        grid: { mode: "manual", columns: [0, 1], rows: [0, 1] },
        strategy: Strategies.MAJORITY,
      }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_RGBA_VALUE",
    );
  }
});

test("rejects sparse RGBA arrays with a classified error", () => {
  const data = [0, 0, 0, 255];
  delete data[2];
  assert.throws(
    () => fixImage({ width: 1, height: 1, data }, {
      grid: { mode: "manual", columns: [0, 1], rows: [0, 1] },
      strategy: Strategies.MAJORITY,
    }),
    (error) => error instanceof FixelartInputError && error.code === "INVALID_RGBA_VALUE",
  );
});

test("rejects nonpositive or noninteger image dimensions", () => {
  for (const image of [
    { width: 1.5, height: 2, data: new Uint8ClampedArray(12) },
    { width: 2, height: 0, data: new Uint8ClampedArray(0) },
  ]) {
    assert.throws(
      () => fixImage(image, {
        grid: { mode: "manual", columns: [0, image.width], rows: [0, image.height] },
        strategy: Strategies.MAJORITY,
      }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_IMAGE_DIMENSIONS",
    );
  }
});

test("rejects missing exact boundary properties with a classified error", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  for (const grid of [
    { mode: "manual", columns: [0, 4] },
    { mode: "manual", rows: [0, 4] },
  ]) {
    assert.throws(
      () => fixImage(image, { grid, strategy: Strategies.MAJORITY }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_BOUNDARY_STRUCTURE",
    );
  }
});

test("rejects non-array exact boundary properties with a classified error", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  const arrayLikeBoundaries = { 0: 0, 1: 4, length: 2 };
  for (const grid of [
    { mode: "manual", columns: arrayLikeBoundaries, rows: [0, 4] },
    { mode: "manual", columns: [0, 4], rows: arrayLikeBoundaries },
  ]) {
    assert.throws(
      () => fixImage(image, { grid, strategy: Strategies.MAJORITY }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_BOUNDARY_STRUCTURE",
    );
  }
});

test("rejects exact boundaries that omit image edges", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  for (const grid of [
    { mode: "manual", columns: [1, 4], rows: [0, 4] },
    { mode: "manual", columns: [0, 4], rows: [0, 3] },
  ]) {
    assert.throws(
      () => fixImage(image, { grid, strategy: Strategies.MAJORITY }),
      (error) => error instanceof FixelartInputError && error.code === "MISSING_IMAGE_EDGE",
    );
  }
});

test("rejects unordered exact boundaries", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  assert.throws(
    () => fixImage(image, {
      grid: { mode: "manual", columns: [0, 3, 2, 4], rows: [0, 4] },
      strategy: Strategies.MAJORITY,
    }),
    (error) => error instanceof FixelartInputError && error.code === "UNORDERED_BOUNDARIES",
  );
});

test("rejects exact boundaries that create zero-sized cells", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  assert.throws(
    () => fixImage(image, {
      grid: { mode: "manual", columns: [0, 2, 2, 4], rows: [0, 4] },
      strategy: Strategies.MAJORITY,
    }),
    (error) => error instanceof FixelartInputError && error.code === "ZERO_SIZED_CELL",
  );
});

test("rejects noninteger or nonfinite exact boundary coordinates", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  for (const grid of [
    { mode: "manual", columns: [0, 2.5, 4], rows: [0, 4] },
    { mode: "manual", columns: [0, 4], rows: [0, Infinity, 4] },
  ]) {
    assert.throws(
      () => fixImage(image, { grid, strategy: Strategies.MAJORITY }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_BOUNDARY_COORDINATE",
    );
  }
});

test("scale multiplies manual grid output dimensions", () => {
  const image = makeImage(4, 2, () => [0, 0, 0, 255]);
  const result = fixImage(image, {
    grid: { mode: "manual", columns: [0, 2, 4], rows: [0, 2] },
    strategy: Strategies.MAJORITY,
    scale: 3,
  });
  assert.deepEqual([result.image.width, result.image.height], [6, 3]);
  assert.equal(result.image.data.length, 72);
});

test("rejects nonpositive or noninteger scale", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  for (const scale of [0, 1.5]) {
    assert.throws(
      () => fixImage(image, {
        grid: { mode: "manual", columns: [0, 4], rows: [0, 4] },
        strategy: Strategies.MAJORITY,
        scale,
      }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_SCALE",
    );
  }
});

test("rejects noninteger or nonfinite manual offsets", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  for (const grid of [
    { mode: "manual", blockWidth: 2, blockHeight: 2, offsetX: 0.5 },
    { mode: "manual", blockWidth: 2, blockHeight: 2, offsetY: Infinity },
  ]) {
    assert.throws(
      () => fixImage(image, { grid, strategy: Strategies.MAJORITY }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_GRID_OFFSET",
    );
  }
});

test("rejects nonpositive or noninteger manual block dimensions", () => {
  const image = makeImage(4, 4, () => [0, 0, 0, 255]);
  for (const grid of [
    { mode: "manual", blockWidth: 2, blockHeight: 1.5 },
    { mode: "manual", blockWidth: 0, blockHeight: 2 },
  ]) {
    assert.throws(
      () => fixImage(image, { grid, strategy: Strategies.MAJORITY }),
      (error) => error instanceof FixelartInputError && error.code === "INVALID_BLOCK_DIMENSIONS",
    );
  }
});
