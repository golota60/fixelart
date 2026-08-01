# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## 3.0.0 (2026-08-01)

### Breaking changes

- `fixImage` now returns `{ image, grid }` instead of returning image data directly. Read pixels and dimensions from `result.image`.
- Automatic grid reconstruction is now the default. A strategy remains required, while grid dimensions are no longer top-level processing options.
- Legacy `outPixWidth` and `outPixHeight` are replaced by `grid: { mode: "manual", blockWidth, blockHeight }` for a regular known grid. Exact uneven grids can instead provide `columns` and `rows` boundary arrays.
- `shrinkOutput` and CLI `--shrink` are removed. Output is logical 1× by default; use the positive integer `scale` option or CLI `--scale` to enlarge logical pixels.
- CLI `-pw`/`--pixel-width` and `-ph`/`--pixel-height` are removed. Use automatic mode, `--block-width`/`--block-height`, exact `--columns`/`--rows`, or `--grid-options` JSON.

### Features

- Detect regular and moderately uneven expanded pixel grids automatically, with optional expected block-size ranking hints.
- Support regular manual lattices with offsets and exact manual source-boundary replay.
- Return complete grid metadata: mode, source column/row boundaries, and estimated source block dimensions.
- Accept browser-compatible `Uint8Array` and `Uint8ClampedArray` byte input in addition to numeric arrays and Node buffers.
- Add deterministic 512×512 and 1024×1024 automatic/manual performance smoke coverage with elapsed-time diagnostics rather than hardware-specific benchmark promises.

### Corrections

- Majority tolerance now uses inclusive absolute differences across every RGBA channel and a deterministic first-observed representative.
- Arithmetic, harmonic, geometric, quadratic, and cubic means now apply their formulas per RGBA channel across every sample in the cell and round the final channel value. Harmonic and geometric channels containing zero resolve to zero.

### Migration from 2.x

Before:

```ts
const image = fixImage(source, {
  outPixWidth: 8,
  outPixHeight: 8,
  strategy: Strategies.MAJORITY,
  shrinkOutput: true,
});
```

After, for automatic reconstruction and logical 1× output:

```ts
const { image, grid } = fixImage(source, {
  strategy: Strategies.MAJORITY,
});
```

After, when the legacy block dimensions must be retained exactly:

```ts
const { image, grid } = fixImage(source, {
  grid: {
    mode: "manual",
    blockWidth: 8,
    blockHeight: 8,
  },
  strategy: Strategies.MAJORITY,
});
```

For square legacy cells, reproduce the former unshrunk output size by setting `scale` to the old block dimension (for example, `scale: 8` above). Scale is uniform; v3 does not provide independent horizontal and vertical output scales. To replay an automatic result exactly, pass its returned `grid.columns` and `grid.rows` as an exact manual grid with the same source, reducer options, and scale.

## [1.0.0](https://github.com/golota60/fixelart/compare/v0.0.8...v1.0.0) (2026-08-01)


### Features

* allow to use as CLI ([#2](https://github.com/golota60/fixelart/issues/2)) ([12b7667](https://github.com/golota60/fixelart/commit/12b766753a342194ba794e573620993ac1d9cf13))

### [0.0.9](https://github.com/golota60/fixelart/compare/v0.0.8...v0.0.9) (2023-04-22)

### [0.0.8](https://github.com/golota60/fixelart/compare/v0.0.7...v0.0.8) (2023-04-22)

### [0.0.7](https://github.com/golota60/fixelart/compare/v0.0.6...v0.0.7) (2023-04-20)


### Bug Fixes

* geometric mean for big numbers ([7df3f03](https://github.com/golota60/fixelart/commit/7df3f03c6d9569ec5dc8cf63d364f4b071462f56))

### [0.0.6](https://github.com/golota60/fixelart/compare/v0.0.5...v0.0.6) (2023-04-20)


### Features

* add cubnic and quadratic means ([017fb60](https://github.com/golota60/fixelart/commit/017fb60d8d5b0c8729ea47853e27884b7de07480))
* add harmonic and geometric mean ([4e03768](https://github.com/golota60/fixelart/commit/4e0376868cf877626fb73abcca8cab14a2f4f7e6))
* add midrange alg ([402f88b](https://github.com/golota60/fixelart/commit/402f88b5b71ac095bf36c0ef3106be556e7bdac8))

### [0.0.5](https://github.com/golota60/fixelart/compare/v0.0.4...v0.0.5) (2023-04-19)


### Features

* add shrink option + better readme ([24fe168](https://github.com/golota60/fixelart/commit/24fe168d5f65c55996f8cba34e3eab363c4cd981))

### [0.0.4](https://github.com/golota60/fixelart/compare/v0.0.3...v0.0.4) (2023-04-19)


### Features

* support non-whole values ([05d435d](https://github.com/golota60/fixelart/commit/05d435dfd875c488ed5446e1c240e745d0bdcbe1))

### [0.0.3](https://github.com/golota60/fixelart/compare/v0.0.2...v0.0.3) (2023-04-18)


### Features

* some improvements ([78c1820](https://github.com/golota60/fixelart/commit/78c1820741606d82577a160a979df6b9a5880870))

### [0.0.2](https://github.com/golota60/fixelart/compare/v0.0.1...v0.0.2) (2023-04-17)

### 0.0.1 (2023-04-17)


### Features

* add majority alg ([df909e8](https://github.com/golota60/fixelart/commit/df909e80913f0facfbef77033d04b927b2fecfe4))
* add some algs ([055fe61](https://github.com/golota60/fixelart/commit/055fe61e10b6607bf6fa7ac280b3f20791d9b2b7))
* add some examples and general useful stuff ([fafc2e9](https://github.com/golota60/fixelart/commit/fafc2e9684b95cd826d3a33e30ed6294554c26d8))
* decouple libraries ([def8029](https://github.com/golota60/fixelart/commit/def8029fc3b0b4d5d09b75cccd1af3408b24424b))
