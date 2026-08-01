const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");
const test = require("node:test");
const { fixImage, Strategies } = require("../dist/index.js");

const colors = [
  [220, 20, 40, 255],
  [20, 180, 60, 255],
  [30, 70, 220, 255],
  [240, 190, 20, 255],
];

const makeExpandedFixture = (size, blockSize) => {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const logicalX = Math.floor(x / blockSize);
      const logicalY = Math.floor(y / blockSize);
      const color = colors[(logicalX + logicalY) % colors.length];
      data.set(color, (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
};

const timedFix = (t, label, image, options) => {
  const started = performance.now();
  const result = fixImage(image, options);
  const elapsed = performance.now() - started;
  t.diagnostic(`${label}: ${elapsed.toFixed(1)}ms`);
  return result;
};

test("default-tolerance majority reduces a 1024-square cell without per-pixel neighbor-key overhead", {
  timeout: 15_000,
}, (t) => {
  const size = 1024;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let pixel = 0; pixel < size * size; pixel += 1) {
    const offset = pixel * 4;
    const variation = pixel & 1;
    data[offset] = 40 + variation;
    data[offset + 1] = 80 + variation;
    data[offset + 2] = 120 + variation;
    data[offset + 3] = 254 + variation;
  }

  const started = performance.now();
  const result = fixImage({ width: size, height: size, data }, {
    grid: { mode: "manual", columns: [0, size], rows: [0, size] },
    strategy: Strategies.MAJORITY,
  });
  const elapsed = performance.now() - started;

  t.diagnostic(`default majority 1024x1024 cell: ${elapsed.toFixed(1)}ms`);
  assert.deepEqual([...result.image.data], [40, 80, 120, 254]);
  assert.ok(
    elapsed < 5_000,
    `default majority reduction took ${elapsed.toFixed(0)}ms (limit: 5000ms)`,
  );
});

for (const [size, expected] of [
  [512, [64, 64]],
  [1024, [128, 128]],
]) {
  test(`${size}x${size} automatic and manual reconstruction completes`, {
    timeout: 120_000,
  }, (t) => {
    const image = makeExpandedFixture(size, 8);
    const automatic = timedFix(t, `auto ${size}x${size}`, image, {
      strategy: Strategies.MAJORITY,
    });
    const manual = timedFix(t, `manual ${size}x${size}`, image, {
      grid: { mode: "manual", blockWidth: 8, blockHeight: 8 },
      strategy: Strategies.MAJORITY,
    });

    assert.deepEqual(
      [automatic.image.width, automatic.image.height],
      expected,
    );
    assert.deepEqual([manual.image.width, manual.image.height], expected);
  });
}
