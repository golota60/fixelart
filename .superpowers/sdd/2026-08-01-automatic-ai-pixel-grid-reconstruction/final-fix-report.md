# Fixelart v3 Final Fix Wave Report

Date: 2026-08-01
Branch: `feat/automatic-grid-v3`
Implementation commit: `2f1b2c1 fix: address final automatic grid review`

## Scope and approved-design preservation

This wave addresses only the requested final-review findings. It does not add product features or alter automatic-grid selection, grid metadata, reducer selection, CLI option semantics, or the approved poor-detection behavior.

## Changed files

- `package.json` — replaces the arbitrary-image conversion promise with the intended-grid product description.
- `src/cli.ts` — uses the same constrained product description in CLI help.
- `src/fixImage.ts` — classifies null image/options/grid structures and distinguishes omitted grid from explicit `grid: null`.
- `src/index.ts` — restricts the package surface to the approved entry points and types.
- `src/reducers.ts` — replaces string bin keys with packed numeric keys and caches the selected bucket per exact RGBA value.
- `src/types.ts` — removes `Buffer` from the public data union; Node `Buffer` remains accepted through its `Uint8Array` inheritance.
- `tests/auto-grid.test.js` — loads period estimation directly from source through the test-only `ts-node` hook rather than a package export.
- `tests/cli.test.js` — protects the constrained CLI description.
- `tests/manual-grid.test.js` — covers null image, null options, and explicit null grid classified errors.
- `tests/performance.test.js` — adds the 1024² single-cell default-tolerance majority regression threshold.
- `tests/public-api.test.js` — protects approved runtime exports, browser declaration consumption, and package description.
- `tests/reducers.test.js` — verifies varying-alpha formulas for arithmetic, harmonic, geometric, midrange, quadratic, and cubic reducers.
- `tests/types/browser-consumer.ts` — browser-only declaration consumer fixture.
- `tests/types/tsconfig.json` — compiles that fixture with DOM libraries and `types: []`.

Diff summary for the implementation commit: 14 files changed, 197 insertions, 40 deletions.

## Implementation details

### Browser-safe declarations and Buffer runtime compatibility

`ImageDataLike.data` is now `Uint8Array | Uint8ClampedArray | readonly number[]`. The emitted declaration has no Node globals. Existing public-behavior coverage still passes a real Node `Buffer`, and output equivalence remains covered by `supported RGBA containers produce equivalent output`.

### Default-majority performance

Tolerance bins now use collision-free packed numeric RGBA/bin keys. For nonzero tolerance, classification of each exact RGBA value is cached after its first spatial lookup. Repeated colors therefore require one numeric map lookup rather than rebuilding 81 string keys per pixel. New colors still inspect at most the fixed neighboring-bin range; each bin can create at most one representative because colors in the same bin are within the inclusive tolerance. Work remains linear in source pixels with a constant neighborhood bound rather than pairwise comparison.

Inclusive four-channel tolerance remains enforced by `pixelsMatch`, and candidate selection still explicitly chooses the lowest `order`, preserving first-encountered grouping and winner ties.

### Null structure handling

Runtime null values now produce:

- null image: `FixelartInputError` / `INVALID_IMAGE`
- null options: `FixelartInputError` / `INVALID_OPTIONS`
- explicit `grid: null`: `FixelartInputError` / `INVALID_GRID_STRUCTURE`

Only `grid === undefined` defaults to `{ mode: "auto" }`; explicit null no longer defaults.

### Public API

Runtime package keys are exactly:

```text
[ 'FixelartInputError', 'Strategies', 'fixImage' ]
```

The main declaration exports the approved types plus those three values. `__estimatePeriodForTesting`, `reduceCell`, and `renderGrid` are absent from both runtime exports and `dist/index.d.ts`. Period-ranking unit tests use a test-only source loader and do not affect package artifacts.

## TDD RED evidence

Tests were added before production changes.

### Structural/public/declaration/description RED

Command:

```sh
yarn build
node --test tests/manual-grid.test.js tests/public-api.test.js tests/cli.test.js tests/reducers.test.js
```

Exit codes: build `0`; focused tests `1`.

Observed failure output (relevant exact diagnostics):

```text
AssertionError: /intended grid/i did not match CLI help:
Fix AI-generated pixel art or turn a PNG into pixel art

null image actual: TypeError: Cannot read properties of null (reading 'width')
null options actual: TypeError: Cannot read properties of null (reading 'strategy')
explicit null grid: Missing expected exception.

AssertionError: __estimatePeriodForTesting must be internal

dist/index.d.ts(37,20): error TS2591: Cannot find name 'Buffer'.

package description actual:
Tool to fix AI-generated pixelart - or just turn your image into pixelart
```

The new varying-alpha mean tests passed immediately because they are required formula characterization coverage, not a production behavior change.

### Performance RED

Independent pre-change benchmark:

```text
baseline run 1: 9755.1ms [ 40, 80, 120, 254 ]
baseline run 2: 9718.4ms [ 40, 80, 120, 254 ]
```

Command:

```sh
node --test tests/performance.test.js
```

Exit code: `1`.

Output:

```text
✖ default-tolerance majority reduces a 1024-square cell without per-pixel neighbor-key overhead (9670.067666ms)
ℹ default majority 1024x1024 cell: 9665.5ms
AssertionError: default majority reduction took 9666ms (limit: 5000ms)
ℹ tests 3
ℹ pass 2
ℹ fail 1
ℹ duration_ms 34316.647167
```

The 5000ms limit is deliberately far above the post-fix runtime and approximately half the repeatable pre-fix runtime, avoiding a microbenchmark-sized timing margin.

## GREEN evidence

### Focused functional GREEN

Command:

```sh
yarn build
node --test tests/manual-grid.test.js tests/public-api.test.js tests/cli.test.js tests/reducers.test.js
```

Exit codes: build `0`; focused tests `0`.

Output summary:

```text
ℹ tests 94
ℹ pass 94
ℹ fail 0
ℹ duration_ms 1332.6185
```

This includes all three classified null cases, the runtime-export check, browser declaration compilation, both description checks, Buffer runtime equivalence, inclusive tolerance, first-winner ties, and all six varying-alpha formula cases.

### Focused performance GREEN

Command:

```sh
node --test tests/performance.test.js
```

Exit code: `0`.

Initial GREEN output:

```text
✔ default-tolerance majority reduces a 1024-square cell without per-pixel neighbor-key overhead (46.926667ms)
ℹ default majority 1024x1024 cell: 42.7ms
✔ 512x512 automatic and manual reconstruction completes (159.083375ms)
ℹ auto 512x512: 139.8ms
ℹ manual 512x512: 12.5ms
✔ 1024x1024 automatic and manual reconstruction completes (712.611167ms)
ℹ auto 1024x1024: 640.5ms
ℹ manual 1024x1024: 48.0ms
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Final verification

All commands below were run after the final source/test edits and before the implementation commit.

### Full tests

Command: `yarn test`

Exit code: `0`.

Output tail:

```text
ℹ tests 113
ℹ suites 0
ℹ pass 113
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1404.362791
Done in 3.05s.
```

### Standalone build

Command: `yarn build`

Exit code: `0`.

Output summary:

```text
CJS Build success
ESM Build success
DTS Build success
dist/index.d.ts 2.10 KB
dist/cli.d.ts 20.00 B
```

### CLI help

Command: `node dist/cli.js --help`

Exit code: `0`.

Output head:

```text
Usage: fixelart [options] <filename>

Reconstruct the intended grid in AI-generated pixel art

Arguments:
  filename                    PNG file to process
```

### Package dry run

Command: `npm pack --dry-run`

Exit code: `0`.

Output tail:

```text
npm notice filename: fixelart-3.0.0.tgz
npm notice package size: 76.6 kB
npm notice unpacked size: 338.2 kB
npm notice total files: 15
fixelart-3.0.0.tgz
```

The dry-run package contains `dist/index.d.ts`, CJS/ESM library and CLI artifacts, source maps, `README.md`, `CHANGELOG.md`, and `package.json`; it does not contain tests or test-only source-loading hooks.

### TypeScript checks

Command: `yarn tsc --noEmit`

Exit code: `0`.

Output:

```text
yarn run v1.22.22
$ .../node_modules/.bin/tsc --noEmit
Done in 1.10s.
```

Command: `./node_modules/.bin/tsc --project tests/types/tsconfig.json`

Exit code: `0`.

Output: empty (successful no-emit compilation with DOM libs and `types: []`).

### Diff check

Command: `git diff --check`

Exit code: `0`.

Output: empty.

### Final performance rerun

Command: `node --test tests/performance.test.js`

Exit code: `0`.

Output:

```text
✔ default-tolerance majority reduces a 1024-square cell without per-pixel neighbor-key overhead (46.308792ms)
ℹ default majority 1024x1024 cell: 42.1ms
✔ 512x512 automatic and manual reconstruction completes (159.459625ms)
ℹ auto 512x512: 140.2ms
ℹ manual 512x512: 12.5ms
✔ 1024x1024 automatic and manual reconstruction completes (711.261375ms)
ℹ auto 1024x1024: 639.3ms
ℹ manual 1024x1024: 48.1ms
ℹ tests 3
ℹ pass 3
ℹ fail 0
ℹ duration_ms 958.335583
```

## Performance before/after

Representative 1024² single-cell default-majority result on the same host:

- Before: 9755.1ms and 9718.4ms standalone; 9665.5ms RED test.
- After: 42.7ms initial GREEN; 42.1ms final verification.
- Improvement versus first standalone baseline: approximately 232×.
- Threshold headroom: final measured reducer time is about 1/119 of the 5000ms limit.

## Declaration inspection

`dist/index.d.ts` declares:

```ts
interface ImageDataLike {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array | Uint8ClampedArray | readonly number[];
}
```

Its export list is:

```ts
export {
  AutoGridOptions,
  BoundaryManualGridOptions,
  FixOptions,
  FixResult,
  FixedImageData,
  FixelartInputError,
  GridMetadata,
  GridOptions,
  ImageDataLike,
  RegularManualGridOptions,
  Strategies,
  StrategiesType,
  fixImage
};
```

There is no `Buffer`, `__estimatePeriodForTesting`, `reduceCell`, `renderGrid`, or `Pixel` public declaration.

## Residual risks and explicitly deferred coverage

- The 5000ms performance guard is an absolute wall-clock threshold. It has more than two orders of magnitude of measured headroom, but an extremely constrained or heavily contended runner could still affect it.
- The exact-RGBA classification cache is proportional to the number of distinct source colors. High-entropy work remains linear with a fixed neighboring-bin bound, but high-entropy inputs use more map memory than low-entropy sprites.
- As explicitly allowed, CLI hint forwarding-effect coverage and corrupt-PNG/write-failure E2E coverage remain deferred.
- `.pi-subagents/` is a pre-existing untracked runtime directory and was intentionally excluded from commits. No product file is staged after commits.
