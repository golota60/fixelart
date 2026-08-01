# Automatic AI Pixel-Grid Reconstruction Design

**Date:** 2026-08-01
**Status:** Approved

## Summary

Fixelart will remain a focused image-processing library for converting AI-generated, pixel-art-looking images into clean logical pixel sprites. The next major version will detect noisy, blurred, shifted, and moderately uneven pixel grids, then reconstruct one output pixel per detected cell using a strategy explicitly selected by the caller.

The library will not decide whether an input is valid pixel art. Automatic mode will always return its chosen grid unless the image data or options are structurally malformed. When automatic detection is unsuitable, callers can select a manual grid.

## Product promise

> Fixelart detects the intended grid in noisy, blurred, shifted, or uneven AI-generated pixel art and reconstructs one clean pixel per detected cell using an explicitly selected color strategy.

## Goals

- Make automatic grid detection the default behavior.
- Support regular, shifted, rectangular, and moderately uneven logical pixel cells.
- Produce a logical 1× sprite by default.
- Keep color reconstruction under explicit caller control.
- Make automatic results inspectable and exactly reproducible.
- Provide deterministic behavior across repeated runs with identical input and options.
- Support Node.js and browser image buffers without coupling the core API to PNG decoding.
- Improve reducer correctness, performance, and automated coverage.

## Non-goals

This release will not:

- Determine whether an image is valid pixel art.
- Reject an image because automatic detection appears uncertain.
- Convert arbitrary illustrations that lack an intended pixel grid.
- Remove backgrounds or generate transparency.
- Perform content-aware cropping or normalize sprite canvases.
- Split sprite sheets or align animation frames.
- Handle animation, atlas, pivot, or engine-specific metadata.
- Pack texture atlases or generate engine import files.
- Select a color strategy automatically.
- Perform global palette reduction beyond the colors produced by per-cell reducers.

These remain possible later features, but they are outside this release's API and implementation scope.

## Public API

This is a breaking major-version redesign. The legacy `FixOptions` shape is not retained.

### Input

```ts
export interface ImageDataLike {
  width: number;
  height: number;
  data: Buffer | Uint8Array | Uint8ClampedArray | number[];
}
```

The implementation must not require `Buffer` at runtime in browser environments. Browser-safe declarations may express the byte-container contract without forcing consumers to install Node types.

### Grid options

```ts
export interface AutoGridOptions {
  mode: "auto";
  expectedBlockWidth?: number;
  expectedBlockHeight?: number;
}

export interface RegularManualGridOptions {
  mode: "manual";
  blockWidth: number;
  blockHeight: number;
  offsetX?: number;
  offsetY?: number;
}

export interface BoundaryManualGridOptions {
  mode: "manual";
  columns: number[];
  rows: number[];
}

export type GridOptions =
  | AutoGridOptions
  | RegularManualGridOptions
  | BoundaryManualGridOptions;
```

There are two user-controlled modes:

- `auto` always runs the automatic detector described below.
- `manual` uses either a regular lattice or exact caller-supplied boundaries.

For a regular manual grid, `offsetX` and `offsetY` describe the logical lattice origin relative to the image origin. The implementation generates all lattice boundaries inside the image and adds the image edges. This preserves partial cells at image borders instead of silently cropping them.

For exact manual boundaries:

- `columns` contains X coordinates and must begin at `0` and end at the input width.
- `rows` contains Y coordinates and must begin at `0` and end at the input height.
- Coordinates must be strictly increasing integers.

Exact boundaries allow an automatic result to be replayed without running detection again.

### Processing options

```ts
export interface FixOptions {
  grid?: GridOptions;
  strategy: StrategiesType;
  tolerance?: number;
  scale?: number;
}
```

Behavior:

- Omitted `grid` means `{ mode: "auto" }`.
- `strategy` is required. The library never chooses one automatically.
- `tolerance` keeps its strategy-specific meaning and defaults to `1` where applicable.
- `scale` is a positive integer and defaults to `1`.
- At scale 1, every detected cell becomes one physical output pixel.
- At larger scales, the logical result is enlarged with exact integer blocks; no interpolation is used.

### Result

```ts
export interface GridMetadata {
  mode: "auto" | "manual";
  columns: number[];
  rows: number[];
  estimatedBlockWidth: number;
  estimatedBlockHeight: number;
}

export interface FixedImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface FixResult {
  image: FixedImageData;
  grid: GridMetadata;
}
```

`columns` and `rows` contain complete source-image boundary coordinates, including both image edges. Output dimensions before scaling are therefore `columns.length - 1` by `rows.length - 1`.

For regular manual mode, estimated block dimensions equal the configured dimensions. For exact-boundary manual mode, they equal the median interior cell dimensions. They are descriptive metadata, not validation judgments.

## Architecture

The implementation is divided into five isolated components.

### 1. Detection feature builder

Builds compact color and edge features from source RGBA data. Detection uses premultiplied color so arbitrary RGB values under fully transparent pixels do not dominate grid inference. This affects detection only; reducers continue to receive the source RGBA values according to their documented semantics.

### 2. Automatic grid detector

Estimates dominant horizontal and vertical periods, generates expected boundaries, and optimizes them within constrained neighborhoods. It returns explicit row and column boundaries and descriptive period metadata.

### 3. Grid model

Normalizes automatic and manual options into the same explicit boundary representation. It owns structural invariants such as ordered boundaries, image-edge coverage, and nonzero cell dimensions.

### 4. Cell reducer

Visits each cell directly in the source byte array and applies the caller-selected strategy. Built-in reducers remain independently testable and reusable. The implementation does not materialize the entire image as nested pixel objects.

### 5. Renderer

Writes one RGBA value per logical cell into a `Uint8ClampedArray`, then performs exact integer enlargement when `scale > 1`.

These components communicate through explicit types. Detection does not select or change the color reducer, and reducers do not influence grid mode selection.

## Automatic detection algorithm

Automatic mode always follows one deterministic algorithm. There is no hidden fallback to a different detection model.

### Step 1: Build robust image features

- Read source RGBA data without mutating it.
- Build premultiplied color features.
- Derive horizontal and vertical transition-strength signals.
- Aggregate evidence across multiple rows and columns so isolated object outlines do not alone define the grid.

### Step 2: Estimate dominant periods

Estimate block width and height independently from repeated transitions and color-run structure. This permits rectangular logical pixels.

`expectedBlockWidth` and `expectedBlockHeight` are optional hints. A supplied hint influences candidate ranking but does not replace boundary optimization or force a regular grid.

Candidate selection and ties must have stable ordering. No random sampling or platform-dependent iteration order is permitted.

### Step 3: Generate expected boundaries

Construct an initial regular lattice from each selected period. Phase is estimated rather than assumed to begin at coordinate zero, allowing shifted source grids.

### Step 4: Optimize boundaries

For every expected boundary, consider positions within a bounded neighborhood. Constrained optimization selects an ordered set that balances:

- Lower color variation inside resulting cells.
- Stronger transition evidence at cell boundaries.
- A penalty for large differences between neighboring cell dimensions.
- A prohibition on crossed or zero-sized cells.

The regular lattice is a preference, not a requirement. All auto inputs use this same optimization, whether the final boundaries happen to be regular or uneven.

The detector may optimize axes independently and perform a deterministic refinement pass using the combined two-dimensional cells. Implementation details and scoring weights remain internal so the first release does not expose unstable tuning controls.

### Step 5: Cover image edges

Coordinates `0`, `width`, and `height` are always represented by the appropriate boundary arrays. If the source begins or ends partway through a logical pixel, the partial edge region remains a cell. Automatic mode does not crop source regions.

### Step 6: Reduce and render

Apply the selected strategy uniformly to each cell. Render the resulting logical image at the requested integer scale.

### Poor detections

Automatic mode does not assign a validity verdict, reject an image, or choose an alternate processing path. It returns its selected boundaries and output. Callers that need complete control can provide regular or exact manual boundaries.

## Strategy behavior

The existing strategy family remains available:

- Majority
- Arithmetic average
- Harmonic mean
- Geometric mean
- Midrange
- Quadratic mean
- Cubic mean
- Existing majority-coverage threshold variants

The redesign must correct known mathematical and boundary defects, including:

- Identical colors must match when tolerance is zero.
- A channel difference exactly equal to the documented tolerance must follow the documented inclusive rule.
- Geometric means containing a zero channel must handle zero mathematically rather than replace it with multiplicative identity.
- Harmonic mean zero-channel behavior must be defined and tested rather than producing accidental infinities or `NaN`.

Alpha behavior must be documented per reducer and covered by tests. Changing alpha semantics globally or adding palette-wide processing is outside this design.

## CLI

The CLI remains a thin PNG adapter around the core library. Its conceptual usage is:

```sh
fixelart sprite.png --algo majority
fixelart sprite.png --grid auto --expected-width 8 --algo majority
fixelart sprite.png --grid manual --block-width 8 --block-height 8 --algo majority
```

Requirements:

- Auto grid mode is the default.
- Manual regular-grid options include dimensions and optional offsets.
- Exact-boundary manual mode is available through unambiguous row/column list options or a JSON options file.
- Strategy remains required.
- Output scale defaults to 1.
- CLI and library use the same option validation and processing path.
- Existing output-path behavior may remain, but the old `--shrink` distinction disappears because logical 1× output is now the default; `--scale` replaces it.
- Errors are concise and do not include stack traces during ordinary CLI use.

Exact flag spelling should be finalized in the implementation plan without changing these semantics.

## Error handling

Fixelart validates data integrity and option structure, not artistic suitability.

It throws typed or clearly classified errors for:

- Nonpositive or noninteger image dimensions.
- RGBA data whose length is not `width * height * 4`.
- Unsupported byte values or malformed data containers.
- Nonpositive manual block dimensions.
- Invalid offsets.
- Boundary arrays that omit image edges, contain nonintegers, are unordered, or create zero-sized cells.
- Nonpositive or noninteger output scale.
- Unknown strategies or invalid strategy parameters.

It does not throw merely because an image lacks a convincing grid or produces an unattractive result.

## Performance design

The current implementation copies source data into JavaScript arrays, materializes every block as nested pixel arrays, and performs allocation-heavy majority counting. The redesign will:

- Read cells directly from the source byte container.
- Use compact typed or numeric feature arrays for detection.
- Use constrained candidate ranges for boundary optimization.
- Use keyed counting for majority reduction instead of repeated `find`, `filter`, and accumulator copying.
- Allocate the logical output once.
- Avoid a second object-heavy representation of every source pixel.

Manual mode should be substantially cheaper than automatic mode because it skips feature construction and optimization. Automatic mode is permitted to spend additional CPU for detection, but peak memory should remain proportional to the source image, detection features, and output.

## Testing strategy

### Unit tests

Cover:

- Period estimation.
- Phase estimation.
- Boundary optimization.
- Manual-grid normalization.
- Every built-in reducer.
- Tolerance zero and inclusive tolerance boundaries.
- Alpha-channel behavior.
- Zero-channel geometric and harmonic means.
- Integer output scaling.
- Structural option and input errors.

### Generated fixtures

Programmatically generate images with known logical grids and then introduce controlled defects:

- Square and rectangular logical pixels.
- Shifted lattice origins.
- Independently uneven rows and columns.
- Blurred boundaries.
- Per-source-pixel color noise.
- Transparent regions containing arbitrary hidden RGB.
- Partial cells at image edges.
- Combinations of noise, blur, shift, and unevenness.

Tests compare detected boundaries or reconstructed logical images with known expected results. Boundary tolerances must be explicit in each fixture rather than hidden in a global permissive threshold.

### Invariants and property tests

For every successful result:

- Identical input and options produce identical bytes and metadata.
- Boundaries are strictly ordered and cover both image edges.
- No cell has zero width or height.
- Every source pixel belongs to exactly one cell.
- Logical output dimensions match boundary counts.
- Replaying auto metadata as exact manual boundaries reproduces the same image exactly.
- Integer enlargement preserves every logical color without interpolation.

### Real AI-generated fixtures

Maintain a curated fixture set with reviewed expected logical dimensions and golden outputs. These fixtures demonstrate and protect known behavior; they do not constitute validation of arbitrary AI-generated images.

### CLI tests

Cover default auto mode, both manual representations, every public option, output dimensions, representative output pixels, malformed input, and concise failures.

### Performance baselines

Track representative 512×512 and 1024×1024 inputs. Record manual and automatic runtime separately and monitor peak allocation or a practical memory proxy. Performance thresholds should prevent major regressions without promising hardware-independent absolute timings.

## Compatibility and migration

This change requires a new major release.

Migration principles:

- Existing block dimensions map conceptually to regular manual `blockWidth` and `blockHeight`.
- Existing `shrinkOutput: true` maps to the new default `scale: 1` behavior.
- Existing source-scale output maps to an explicit integer `scale` matching the intended logical block enlargement.
- Existing strategies retain recognizable names, subject to documented correctness fixes.
- Release notes must call out changed output defaults and corrected tolerance/mean behavior.

A separate legacy wrapper is not part of the core design. A small migration guide is sufficient.

## Future considerations

After this release proves reliable, possible follow-up projects include:

1. Background removal, transparency cleanup, tight cropping, padding, and consistent canvas sizing.
2. Sprite-sheet frame splitting and alignment.
3. Animation metadata and atlas workflows.
4. Engine-specific export or import-setting guidance.

Each is a separate product-design cycle and must not expand the automatic grid reconstruction implementation.
