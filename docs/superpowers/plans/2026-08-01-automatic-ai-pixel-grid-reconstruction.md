# Automatic AI Pixel-Grid Reconstruction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Fixelart v3 so it automatically reconstructs noisy, shifted, blurred, and moderately uneven AI pixel grids into deterministic logical sprites while retaining explicit manual-grid control and caller-selected reducers.

**Architecture:** `fixImage` will normalize image/options, resolve auto or manual options into explicit X/Y boundary arrays, reduce source cells directly from the RGBA buffer, and render a logical typed-array result at an optional integer scale. Automatic detection will build premultiplied transition features, estimate a dominant period and phase per axis, then optimize expected boundaries within constrained neighborhoods; all modes converge on one `GridMetadata` representation.

**Tech Stack:** TypeScript 5, Node.js 18+, `node:test`, `tsup`, Commander, pngjs.

## Global Constraints

- This is a breaking major-version API; do not retain the legacy `FixOptions` shape or a legacy wrapper.
- Omitted `grid` means `{ mode: "auto" }`; `strategy` remains required.
- Auto mode always returns a selected grid for structurally valid input and never rejects artistic suitability.
- Auto detection uses one deterministic period-estimation-plus-boundary-optimization path, with no hidden fallback model.
- Logical 1× output is the default; `scale` accepts positive integers only.
- Auto and regular manual modes cover the complete source image, including partial edge cells.
- Exact manual boundaries begin at zero, end at the source dimension, and are strictly increasing integers.
- The core accepts Node and browser byte containers and returns `Uint8ClampedArray`.
- Detection uses premultiplied RGBA features, but reducers receive original source RGBA values.
- Do not add background removal, artistic validation, confidence rejection, cropping, sprite-sheet, animation, atlas, engine-export, automatic-strategy, or global-palette features.
- Follow TDD for every behavior change and keep the working tree free of staged files after each task commit.

## File structure

- Create `src/types.ts`: public image, grid-option, result, and internal axis-grid types.
- Create `src/errors.ts`: stable structural validation error class.
- Create `src/grid/manual.ts`: manual regular/exact boundary normalization.
- Create `src/grid/features.ts`: premultiplied per-axis transition signals.
- Create `src/grid/period.ts`: deterministic period and phase ranking.
- Create `src/grid/optimize.ts`: constrained boundary optimization.
- Create `src/grid/auto.ts`: automatic axis detection orchestration.
- Create `src/reducers.ts`: built-in reducer registry and direct cell-reduction implementation.
- Create `src/render.ts`: logical output construction and exact integer scaling.
- Rewrite `src/fixImage.ts`: validation and orchestration only.
- Modify `src/index.ts`: export the v3 public API.
- Rewrite `src/utils.ts` or remove it after exports move to focused modules; do not leave duplicate strategy implementations.
- Modify `src/cli.ts`: v3 auto/manual options and logical output behavior.
- Create `tests/helpers.js`: deterministic RGBA/grid fixture builders.
- Create `tests/manual-grid.test.js`: public API, validation, manual boundaries, and scaling.
- Create `tests/reducers.test.js`: reducer correctness through the public API.
- Create `tests/auto-grid.test.js`: period, phase, uneven-grid, noise, blur, alpha, and replay behavior.
- Modify `tests/cli.test.js`: v3 CLI contract.
- Modify `package.json`: v3 version and complete test glob.
- Modify `README.md`: v3 API/CLI and migration documentation.
- Modify `CHANGELOG.md`: v3 breaking-change entry.

---

### Task 1: Public types, validation, and manual grid normalization

**Files:**
- Create: `src/types.ts`
- Create: `src/errors.ts`
- Create: `src/grid/manual.ts`
- Create: `tests/helpers.js`
- Create: `tests/manual-grid.test.js`
- Modify: `src/index.ts`
- Modify: `src/cli.ts` (transitional adapter that keeps the pre-v3 CLI tests green until Task 6)
- Modify: `package.json`

**Interfaces:**
- Produces: `ImageDataLike`, `AutoGridOptions`, `RegularManualGridOptions`, `BoundaryManualGridOptions`, `GridOptions`, `FixOptions`, `GridMetadata`, `FixedImageData`, and `FixResult` from `src/types.ts`.
- Produces: `FixelartInputError extends Error` with `code: string` from `src/errors.ts`.
- Produces: `resolveManualGrid(image, options): GridMetadata` from `src/grid/manual.ts`.
- Exact boundaries are coordinate arrays including both image edges.

- [ ] **Step 1: Add failing public API and manual-boundary tests**

Create `tests/helpers.js` with reusable image construction:

```js
const makeImage = (width, height, pixelAt) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(pixelAt(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, data };
};

module.exports = { makeImage };
```

Create `tests/manual-grid.test.js` asserting the exported v3 shapes and manual behavior through `fixImage`:

```js
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixImage, Strategies, FixelartInputError } = require("../dist/index.js");
const { makeImage } = require("./helpers.js");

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

test("rejects malformed RGBA length with a classified error", () => {
  assert.throws(
    () => fixImage({ width: 2, height: 2, data: [0, 0, 0, 0] }, {
      grid: { mode: "manual", columns: [0, 2], rows: [0, 2] },
      strategy: Strategies.MAJORITY,
    }),
    (error) => error instanceof FixelartInputError && error.code === "INVALID_RGBA_LENGTH",
  );
});
```

Also cover noninteger dimensions, invalid block dimensions/offsets, missing image edges, unordered boundaries, zero-sized cells, and invalid scale.

- [ ] **Step 2: Run tests and confirm the v3 contract fails**

Run: `yarn build && node --test tests/manual-grid.test.js`

Expected: FAIL because the old `fixImage` result and grid option contract do not exist.

- [ ] **Step 3: Define public types and classified structural errors**

Implement the interfaces from the approved spec in `src/types.ts`. For this task, import the strategy type from `src/utils.ts`; Task 2 moves that definition into `src/reducers.ts` and updates the import. Implement:

```ts
export class FixelartInputError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "FixelartInputError";
  }
}
```

Export the class and public types from `src/index.ts`.

- [ ] **Step 4: Implement regular and exact manual boundary normalization**

Implement `resolveManualGrid` with these rules:

```ts
export const resolveManualGrid = (
  image: Pick<ImageDataLike, "width" | "height">,
  options: RegularManualGridOptions | BoundaryManualGridOptions,
): GridMetadata => {
  // Exact mode validates [0, ..., dimension].
  // Regular mode inserts 0/dimension plus offset + k * blockSize values
  // strictly inside the image, deduplicates, and sorts numerically.
};
```

For regular mode, normalize offsets modulo block size so equivalent lattice origins produce equivalent boundaries. Median exact-boundary cell sizes populate `estimatedBlockWidth` and `estimatedBlockHeight`.

Add the minimum orchestration in `fixImage` needed to validate image structure and resolve manual boundaries. Return a correctly sized zero-initialized `Uint8ClampedArray`; Task 2 replaces this minimal output path with complete cell reduction and rendering.

- [ ] **Step 5: Run focused tests**

Run: `yarn build && node --test tests/manual-grid.test.js`

Expected: PASS for types, errors, boundaries, metadata, and structural validation.

- [ ] **Step 6: Keep the pre-v3 CLI suite green through a transitional adapter**

Update the existing CLI's call site to read `result.image`. Map its required legacy block dimensions to regular manual mode. Map legacy `--shrink` to `scale: 1`; otherwise set `scale` to the block dimensions only when width and height are equal, preserving the existing CLI fixtures until Task 6 replaces this interface. Do not document this transitional adapter as a supported v3 API.

Set:

```json
"test": "yarn build && node --test tests/*.test.js"
```

Run: `yarn test`

Expected: the manual-grid tests and existing CLI tests all PASS.

- [ ] **Step 7: Commit**

```bash
git add src/types.ts src/errors.ts src/grid/manual.ts src/fixImage.ts src/index.ts src/cli.ts tests/helpers.js tests/manual-grid.test.js package.json
git commit -m "feat: define v3 manual grid contract"
```

---

### Task 2: Correct reducers, direct cell reduction, and integer rendering

**Files:**
- Create: `src/reducers.ts`
- Create: `src/render.ts`
- Create: `tests/reducers.test.js`
- Modify: `src/fixImage.ts`
- Modify: `src/types.ts`
- Modify: `src/index.ts`
- Delete or reduce: `src/utils.ts`
- Modify: `tests/manual-grid.test.js`

**Interfaces:**
- Produces: `Strategies`, `StrategiesType`, `Pixel`, and `reduceCell(data, imageWidth, bounds, strategy, tolerance): Pixel`.
- Produces: `renderGrid(image, grid, strategy, tolerance, scale): FixedImageData`.
- Consumes: `GridMetadata` and validated image data from Task 1.

- [ ] **Step 1: Write failing reducer and renderer tests**

Create `tests/reducers.test.js` using exact manual one-cell grids. Include:

```js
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
});
```

Add table-driven assertions for arithmetic, harmonic, midrange, quadratic, cubic, and every threshold strategy. Define harmonic mean of any channel containing zero as zero. Add an inclusive-tolerance test and a `scale: 3` test that verifies exact repeated RGBA blocks.

- [ ] **Step 2: Run reducer tests and verify failures**

Run: `yarn build && node --test tests/reducers.test.js tests/manual-grid.test.js`

Expected: FAIL because the minimal zero-initialized output path does not perform cell reduction and because the old reducers contain known tolerance/geometric defects.

- [ ] **Step 3: Implement focused reducer module**

Move strategy constants and public reducer types into `src/reducers.ts`. Implement reducers over numeric accumulators rather than arrays of pixel objects. Majority uses deterministic insertion-order buckets keyed by quantized/comparison groups and inclusive channel comparison:

```ts
const withinTolerance = (a: number, b: number, tolerance: number) =>
  Math.abs(a - b) <= tolerance;
```

Tie-breaking must select the first encountered winning color. Coverage thresholds divide by the actual cell area, including partial edge cells.

- [ ] **Step 4: Implement direct rendering and scaling**

Implement `renderGrid` so each boundary rectangle is reduced directly from source bytes and written once to a logical `Uint8ClampedArray`. If `scale > 1`, allocate the final array and duplicate logical pixels into exact `scale × scale` blocks.

Rewrite `fixImage` manual flow to return `{ image, grid }` through `renderGrid`. Remove duplicate implementations from `src/utils.ts`; retain only deliberate compatibility-free exports or delete the file.

- [ ] **Step 5: Run reducer, manual, build, and type checks**

Run: `yarn build && node --test tests/reducers.test.js tests/manual-grid.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/reducers.ts src/render.ts src/fixImage.ts src/types.ts src/index.ts src/utils.ts tests/reducers.test.js tests/manual-grid.test.js
git commit -m "feat: rebuild cell reducers and renderer"
```

---

### Task 3: Premultiplied transition features and dominant period/phase estimation

**Files:**
- Create: `src/grid/features.ts`
- Create: `src/grid/period.ts`
- Create: `src/grid/auto.ts`
- Create: `tests/auto-grid.test.js`
- Modify: `src/fixImage.ts`

**Interfaces:**
- Produces: `AxisFeatures { length: number; transitions: Float64Array }`.
- Produces: `buildAxisFeatures(image, axis): AxisFeatures` for `axis: "x" | "y"`.
- Produces: `estimatePeriod(features, expectedPeriod?): { period: number; phase: number }`.
- Produces: initial `detectAutoGrid(image, options): GridMetadata` using regular expected boundaries before Task 4 optimization.

- [ ] **Step 1: Add failing regular, rectangular, shifted, and transparent-RGB tests**

Generate logical fixtures by expanding a small logical image into source cells. Add a helper:

```js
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
```

Add tests asserting:

- 4×4 blocks are detected from a multicolor logical fixture.
- Width 5 and height 3 are estimated independently.
- A grid shifted by partial edge cells yields edge-inclusive boundaries.
- Different RGB values under alpha zero do not alter detected metadata.
- Omitted `grid` runs auto mode.

Use fixtures with enough alternating and repeated color transitions to identify a unique period; do not make ambiguous all-flat fixtures assert a specific artistic grid.

- [ ] **Step 2: Run focused auto tests and confirm failure**

Run: `yarn build && node --test tests/auto-grid.test.js`

Expected: FAIL because auto detection is not implemented.

- [ ] **Step 3: Build premultiplied axis transition signals**

For each interior X coordinate, average the absolute premultiplied RGBA difference between `(x - 1, y)` and `(x, y)` across all rows. Build the Y signal analogously across columns. Normalize channels consistently and avoid hidden RGB influence when alpha is zero.

- [ ] **Step 4: Implement deterministic period and phase ranking**

Evaluate period candidates from 1 through a bounded maximum derived from the axis length. For every period and phase, score recurring boundary positions using transition strength relative to the axis-wide baseline. Require repeated support when the axis is large enough, prefer stronger normalized evidence, and use stable ties in this order:

1. higher evidence score;
2. more supported expected boundaries;
3. smaller period;
4. smaller phase.

An expected-period hint adds a documented ranking bias toward nearby candidates but does not force the answer. If all candidates have no positive evidence, return period 1 and phase 0, preserving source pixels rather than rejecting the input.

- [ ] **Step 5: Construct initial edge-inclusive auto grids and integrate them**

Implement `detectAutoGrid` to convert `(period, phase)` into boundaries:

```ts
const boundaries = [0, ...interiorLatticeBoundaries, axisLength];
```

Deduplicate and sort. Return auto metadata and make `fixImage` call it whenever `grid` is omitted or has `mode: "auto"`.

- [ ] **Step 6: Run focused and existing v3 tests**

Run: `yarn build && node --test tests/auto-grid.test.js tests/manual-grid.test.js tests/reducers.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/grid/features.ts src/grid/period.ts src/grid/auto.ts src/fixImage.ts tests/helpers.js tests/auto-grid.test.js
git commit -m "feat: detect dominant pixel grid periods"
```

---

### Task 4: Constrained optimization for uneven boundaries, blur, and noise

**Files:**
- Create: `src/grid/optimize.ts`
- Modify: `src/grid/auto.ts`
- Modify: `src/grid/features.ts`
- Modify: `tests/helpers.js`
- Modify: `tests/auto-grid.test.js`

**Interfaces:**
- Produces: `optimizeBoundaries(features, expectedBoundaries, period): number[]`.
- Consumes: edge-inclusive expected boundaries from `src/grid/auto.ts`.
- Preserves: deterministic, strictly increasing, edge-inclusive boundary arrays.

- [ ] **Step 1: Add failing uneven, blurred, and noisy grid tests**

Create fixtures with explicit source widths such as `[4, 5, 3, 4]` and heights such as `[3, 4, 3]`, then assert exact boundary recovery where transitions are unambiguous:

```js
test("auto mode optimizes moderately uneven row and column boundaries", () => {
  const fixture = makeExpandedFixture({
    columnWidths: [4, 5, 3, 4],
    rowHeights: [3, 4, 3],
    logicalPixels: checkerboardPixels(4, 3),
  });
  const result = fixImage(fixture, { strategy: Strategies.MAJORITY });
  assert.deepEqual(result.grid.columns, [0, 4, 9, 12, 16]);
  assert.deepEqual(result.grid.rows, [0, 3, 7, 10]);
});
```

Add deterministic noise to minority source pixels inside cells and a one-pixel blur band around selected boundaries. Assert logical output and boundaries, not merely dimensions. Add a replay test that passes auto `columns` and `rows` into manual mode and expects byte-identical output.

- [ ] **Step 2: Run the uneven-grid tests and confirm failure**

Run: `yarn build && node --test tests/auto-grid.test.js`

Expected: regular cases pass; uneven/blur/noise cases FAIL.

- [ ] **Step 3: Implement constrained boundary optimization**

For each expected interior boundary, generate candidates within a deterministic radius derived from the estimated period, capped so candidates cannot cross adjacent expected neighborhoods. Score candidates using:

- transition strength at and immediately around the coordinate;
- a penalty proportional to deviation from the expected coordinate;
- a penalty for adjacent cell widths departing excessively from the estimated period.

Use dynamic programming over `(boundaryIndex, candidatePosition)` to select the highest-scoring ordered path. Resolve equal scores toward smaller absolute adjustment, then smaller coordinate. Keep source edges fixed.

- [ ] **Step 4: Add deterministic refinement with cell homogeneity evidence**

When transition candidates tie or blur spreads a boundary signal, compare local premultiplied color dispersion on both sides of each candidate. Prefer the split that lowers within-cell dispersion. Keep this evidence local and bounded so object outlines cannot move a boundary arbitrarily far.

- [ ] **Step 5: Integrate X and Y optimization into auto detection**

Run the same optimizer for both axes after period/phase estimation. Do not branch between regular and flexible models; regular images simply retain their expected boundaries when those score best.

- [ ] **Step 6: Run auto fixtures repeatedly and verify determinism**

Run:

```bash
yarn build
node --test tests/auto-grid.test.js
node --test tests/auto-grid.test.js
```

Expected: both runs PASS with identical golden metadata and bytes.

- [ ] **Step 7: Run all v3 core tests**

Run: `node --test tests/manual-grid.test.js tests/reducers.test.js tests/auto-grid.test.js`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/grid/optimize.ts src/grid/auto.ts src/grid/features.ts tests/helpers.js tests/auto-grid.test.js
git commit -m "feat: optimize uneven pixel grid boundaries"
```

---

### Task 5: Complete API semantics, metadata replay, and real fixtures

**Files:**
- Modify: `src/fixImage.ts`
- Modify: `src/types.ts`
- Modify: `src/grid/auto.ts`
- Modify: `src/grid/manual.ts`
- Create: `tests/fixtures/README.md`
- Add: `tests/assets/*.png` only for curated, reviewable AI examples already available or explicitly selected from repository-owned assets
- Modify: `tests/auto-grid.test.js`
- Modify: `tests/manual-grid.test.js`

**Interfaces:**
- Finalizes: `fixImage(image: ImageDataLike, options: FixOptions): FixResult`.
- Guarantees: exact manual replay of auto metadata and immutable source input.

- [ ] **Step 1: Add failing contract and invariant tests**

Add tests that verify:

```js
assert.deepEqual(
  [...fixImage(image, { strategy }).image.data],
  [...fixImage(image, { grid: { mode: "auto" }, strategy }).image.data],
);
```

Also assert source data is unchanged, output dimensions equal `(columns.length - 1) * scale` and `(rows.length - 1) * scale`, exact-boundary replay is byte-identical, invalid expected dimensions fail structurally, and `number[]`, `Uint8Array`, `Uint8ClampedArray`, and `Buffer` inputs produce equivalent output.

- [ ] **Step 2: Run the contract tests and verify any gaps fail**

Run: `yarn build && node --test tests/manual-grid.test.js tests/auto-grid.test.js`

Expected: newly exposed semantic gaps FAIL before final orchestration fixes.

- [ ] **Step 3: Finalize validation and orchestration**

Keep `fixImage` focused:

```ts
export const fixImage = (
  image: ImageDataLike,
  options: FixOptions,
): FixResult => {
  validateImage(image);
  validateOptions(options);
  const grid = resolveGrid(image, options.grid ?? { mode: "auto" });
  return {
    image: renderGrid(image, grid, options.strategy, options.tolerance ?? 1, options.scale ?? 1),
    grid,
  };
};
```

Ensure validation checks only structural integrity and never detection confidence or artistic quality.

- [ ] **Step 4: Add curated fixture expectations**

Document every real fixture's provenance and expected logical dimensions in `tests/fixtures/README.md`. Reuse repository-owned AI-generated examples where licensing/provenance is clear. Add golden assertions for dimensions, boundaries, and selected representative pixels; do not claim the fixtures prove arbitrary-input validity.

- [ ] **Step 5: Run core and fixture tests**

Run: `yarn build && node --test tests/manual-grid.test.js tests/reducers.test.js tests/auto-grid.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/fixImage.ts src/types.ts src/grid/auto.ts src/grid/manual.ts tests/manual-grid.test.js tests/auto-grid.test.js tests/fixtures tests/assets
git commit -m "feat: finalize automatic reconstruction API"
```

---

### Task 6: Migrate the CLI to the v3 contract

**Files:**
- Modify: `src/cli.ts`
- Rewrite: `tests/cli.test.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: final `fixImage`, `GridOptions`, and `Strategies` public API.
- Produces: PNG CLI supporting default auto, explicit auto hints, regular manual grids, exact boundaries/options JSON, and integer scale.

- [ ] **Step 1: Replace old CLI assertions with failing v3 tests**

Cover:

```js
test("processes a PNG with automatic grid mode by default", () => {
  const result = runCli([input, "--algo", "majority"]);
  assert.equal(result.status, 0, result.stderr);
  const output = PNG.sync.read(readFileSync(outputPath));
  assert.deepEqual([output.width, output.height], expectedLogicalDimensions);
});
```

Add cases for `--grid auto`, `--expected-width`, `--expected-height`, `--grid manual`, block dimensions, offsets, exact boundary lists or JSON options, `--scale`, output path, unknown strategies, malformed values, missing files, and concise errors. Assert old `--shrink`, `-pw`, and `-ph` usage is rejected or absent from help.

- [ ] **Step 2: Run CLI tests and confirm failures**

Run: `yarn build && node --test tests/cli.test.js`

Expected: FAIL because the old CLI requires pixel dimensions and calls the old API.

- [ ] **Step 3: Implement v3 CLI parsing and option construction**

Make `--algo` required and `--grid` optional with default `auto`. Build exactly one `GridOptions` object from mutually exclusive auto/manual inputs. Reject mixed auto hints and manual dimensions, incomplete manual pairs, or simultaneous regular and exact boundaries. Replace `--shrink` with positive integer `--scale` defaulting to 1.

Keep synchronous PNG I/O and default `<name>-fixed.png` behavior unless a test demonstrates a necessary compatibility change.

- [ ] **Step 4: Set package version and complete test command**

Set package version to `3.0.0` and ensure:

```json
"test": "yarn build && node --test tests/*.test.js"
```

Do not publish or create a release tag.

- [ ] **Step 5: Run CLI and complete test suite**

Run: `yarn test`

Expected: build succeeds and every test passes.

- [ ] **Step 6: Commit**

```bash
git add src/cli.ts tests/cli.test.js package.json
git commit -m "feat: migrate CLI to automatic grid reconstruction"
```

---

### Task 7: Documentation, migration notes, performance baseline, and final verification

**Files:**
- Modify: `README.md`
- Modify: `CHANGELOG.md`
- Create: `tests/performance.test.js`
- Modify: `package.json` only if a separate non-default benchmark command is needed

**Interfaces:**
- Documents: final library and CLI contracts exactly as implemented.
- Produces: repeatable performance-smoke coverage for 512×512 and 1024×1024 images without hardware-specific promises.

- [ ] **Step 1: Add a failing performance smoke test**

Create deterministic 512×512 and 1024×1024 expanded fixtures. Assert automatic and manual calls complete, return expected dimensions, and stay under a deliberately generous timeout suitable for CI. Record elapsed values as test diagnostics rather than strict benchmark claims:

```js
const started = performance.now();
const result = fixImage(image, { strategy: Strategies.MAJORITY });
const elapsed = performance.now() - started;
assert.deepEqual([result.image.width, result.image.height], expected);
t.diagnostic(`auto 512x512: ${elapsed.toFixed(1)}ms`);
```

Keep 1024×1024 behind the normal suite only if measured runtime is stable and reasonable; otherwise expose it through `yarn test:performance` and retain a smaller default smoke case.

- [ ] **Step 2: Run the performance test before optimization**

Run: `yarn build && node --test tests/performance.test.js`

Expected: PASS functionally. Record elapsed time and inspect memory behavior; if it times out or allocates excessively, optimize the measured hot path without changing output.

- [ ] **Step 3: Update README with final API and CLI examples**

Document:

- focused AI-pixel-art reconstruction promise;
- automatic default behavior;
- manual regular and exact boundaries;
- required strategy selection;
- logical 1× output and integer scale;
- returned grid metadata and replay example;
- structural validation versus no artistic-quality validation;
- browser-compatible byte input;
- complete CLI flag examples.

Remove stale legacy examples and unsupported strategy names.

- [ ] **Step 4: Add v3 changelog and migration section**

Document the breaking return shape, renamed grid options, removed `shrinkOutput`/CLI `--shrink`, logical output default, corrected tolerance and mean behavior, and migration from legacy block dimensions.

- [ ] **Step 5: Run documentation and package checks**

Run:

```bash
yarn test
yarn build
node dist/cli.js --help
npm pack --dry-run
```

Expected: all commands exit 0; package dry run includes README, changelog, CJS, ESM, declarations, and CLI artifacts, with no test fixtures or temporary research artifacts unintentionally shipped.

- [ ] **Step 6: Inspect final diff and repository state**

Run:

```bash
git diff --check
git status --short
git diff --stat HEAD~6..HEAD
```

Expected: no whitespace errors, only intended source/tests/docs/package changes, and no staged files.

- [ ] **Step 7: Commit documentation and performance coverage**

```bash
git add README.md CHANGELOG.md tests/performance.test.js package.json
git commit -m "docs: document automatic grid reconstruction"
```

- [ ] **Step 8: Run final acceptance verification**

Run:

```bash
yarn test
yarn build
node dist/cli.js --help
npm pack --dry-run
git status --short
```

Expected: tests/build/help/dry-run all succeed and the working tree is clean.
