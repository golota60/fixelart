# fixelart

Fixelart reconstructs the logical pixel grid in AI-generated pixel art. It detects the expanded source cells automatically, reduces each cell to one representative RGBA color, and returns both the logical image and the detected grid so the result can be inspected or replayed.

Read the original project story and see examples [here](https://szymon.codes/blog/fixing-ai-pixelart), or try the [playground](https://szymon.codes/fixelart-playground).

Fixelart is available as a JavaScript/TypeScript library and as a PNG command-line tool.

## Install

```sh
npm install fixelart
# or
yarn add fixelart
```

## Library usage

A reduction strategy is required. Grid detection is automatic when `grid` is omitted:

```ts
import { fixImage, Strategies } from "fixelart";
import { PNG } from "pngjs";
import fs from "node:fs";

const source = PNG.sync.read(fs.readFileSync("sprite.png"));
const result = fixImage(source, {
  strategy: Strategies.MAJORITY,
});

fs.writeFileSync(
  "sprite-fixed.png",
  PNG.sync.write(result.image as unknown as PNG),
);
console.log(result.grid.columns, result.grid.rows);
```

The default output contains one real pixel per detected logical cell. Set a positive integer `scale` to enlarge each logical pixel without changing the grid:

```ts
const result = fixImage(source, {
  strategy: Strategies.MAJORITY,
  scale: 4,
});
```

### Input, options, and result

```ts
interface ImageDataLike {
  readonly width: number;
  readonly height: number;
  readonly data:
    | Buffer
    | Uint8Array
    | Uint8ClampedArray
    | readonly number[];
}

type GridOptions =
  | {
      mode: "auto";
      expectedBlockWidth?: number;
      expectedBlockHeight?: number;
    }
  | {
      mode: "manual";
      blockWidth: number;
      blockHeight: number;
      offsetX?: number;
      offsetY?: number;
    }
  | {
      mode: "manual";
      readonly columns: readonly number[];
      readonly rows: readonly number[];
    };

interface FixOptions {
  strategy: StrategiesType;
  grid?: GridOptions;       // defaults to { mode: "auto" }
  tolerance?: number;       // non-negative; defaults to 1
  scale?: number;           // positive integer; defaults to 1
}

interface FixResult {
  image: {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  };
  grid: {
    mode: "auto" | "manual";
    columns: number[];
    rows: number[];
    estimatedBlockWidth: number;
    estimatedBlockHeight: number;
  };
}
```

`columns` and `rows` contain source-image boundaries, including both image edges. The output dimensions are `(columns.length - 1) * scale` by `(rows.length - 1) * scale`.

Browser callers can pass `ImageData`-shaped input directly because `Uint8ClampedArray` is supported; no Node `Buffer` is required:

```ts
const result = fixImage(canvasContext.getImageData(0, 0, width, height), {
  strategy: Strategies.AVERAGE,
});
const output = new ImageData(
  result.image.data,
  result.image.width,
  result.image.height,
);
```

### Automatic grids

Omit `grid` or select automatic mode explicitly. Optional dimensions are ranking hints: they can prefer supported periods but do not force a grid unsupported by the image.

```ts
const automatic = fixImage(source, {
  grid: {
    mode: "auto",
    expectedBlockWidth: 8,
    expectedBlockHeight: 8,
  },
  strategy: Strategies.MAJORITY,
});
```

### Manual regular grids

Use positive integer source block dimensions for a known regular lattice. Optional integer offsets locate the lattice; partial cells at image edges are preserved.

```ts
const regular = fixImage(source, {
  grid: {
    mode: "manual",
    blockWidth: 8,
    blockHeight: 8,
    offsetX: 2,
    offsetY: -1,
  },
  strategy: Strategies.AVERAGE,
});
```

### Manual exact boundaries and replay

Exact boundaries are useful for uneven grids and deterministic replay. Arrays must be strictly increasing integers, start at `0`, and end at the corresponding source dimension.

```ts
const detected = fixImage(source, {
  strategy: Strategies.MAJORITY,
});

const replayed = fixImage(source, {
  grid: {
    mode: "manual",
    columns: detected.grid.columns,
    rows: detected.grid.rows,
  },
  strategy: Strategies.MAJORITY,
});
```

Using the same source, strategy, tolerance, scale, and returned boundaries produces the same image bytes.

### Strategies and tolerance

Available strategies are:

- `Strategies.MAJORITY`
- `Strategies.AVERAGE`
- `Strategies.HARMONIC`
- `Strategies.GEOMETRIC`
- `Strategies.MIDRANGE`
- `Strategies.QUADRATIC`
- `Strategies.CUBIC`
- `Strategies.ALG05`, `ALG10`, `ALG20`, `ALG30`, `ALG40`, `ALG50`, `ALG60`, `ALG70`, `ALG80`, and `ALG90`

The numeric `ALGxx` strategies use the majority color when its share reaches the named threshold and otherwise use the arithmetic average. Mean strategies reduce each RGBA channel over all samples in a cell and round the final channel values. Harmonic and geometric means return zero for a channel when any sample in that channel is zero.

`tolerance` applies to majority-color grouping. Two colors match when the absolute difference in every RGBA channel is at most the inclusive tolerance. The first encountered matching color represents the group.

### Validation scope

Fixelart validates structure: positive integer dimensions, supported RGBA byte containers and lengths, strategy/options, and valid grid coordinates. Automatic reconstruction always returns its deterministic best grid, including for flat or unsuitable input. It does **not** judge whether an image is pixel art, report detector confidence, or guarantee artistic/visual quality. Inspect the returned metadata and use exact manual boundaries when automatic reconstruction is not appropriate.

## CLI usage

The CLI accepts PNG files. `--algo` is required; grid mode defaults to automatic; output scale defaults to logical 1×.

```sh
npx fixelart ./sprite.png --algo majority
```

This writes `sprite-fixed.png` beside the input and overwrites an existing output file.

Automatic mode with optional hints and all common output controls:

```sh
npx fixelart ./sprite.png \
  --algo alg50 \
  --grid auto \
  --expected-width 8 \
  --expected-height 8 \
  --tolerance 2 \
  --scale 4 \
  --output ./sprite-fixed.png
```

Regular manual mode:

```sh
npx fixelart ./sprite.png \
  --algo average \
  --grid manual \
  --block-width 8 \
  --block-height 8 \
  --offset-x 2 \
  --offset-y -1
```

Exact manual boundaries:

```sh
npx fixelart ./sprite.png \
  --algo majority \
  --grid manual \
  --columns 0,8,16,25,32 \
  --rows 0,7,15,24,32
```

A complete `GridOptions` JSON object can replace the individual grid flags:

```sh
npx fixelart ./sprite.png \
  --algo majority \
  --grid-options '{"mode":"manual","columns":[0,8,16,24,32],"rows":[0,8,16,24,32]}'
```

### CLI flags

- `<filename>`: required input PNG.
- `-a, --algo <strategy>`: required, case-insensitive strategy name: `majority`, `average`, `harmonic`, `geometric`, `midrange`, `quadratic`, `cubic`, `alg05`, `alg10`, `alg20`, `alg30`, `alg40`, `alg50`, `alg60`, `alg70`, `alg80`, or `alg90`.
- `-g, --grid <mode>`: `auto` or `manual`; defaults to `auto`.
- `--expected-width <number>`, `--expected-height <number>`: optional positive integer automatic-mode hints.
- `--block-width <number>`, `--block-height <number>`: required positive integer pair for a regular manual grid.
- `--offset-x <number>`, `--offset-y <number>`: optional integer offsets for a regular manual grid.
- `--columns <boundaries>`, `--rows <boundaries>`: required comma-separated integer pair for exact manual boundaries.
- `--grid-options <json>`: complete `GridOptions` object; cannot be combined with other grid flags.
- `-o, --output <path>`: output path; defaults to `<input-name>-fixed.png`.
- `-t, --tolerance <number>`: non-negative majority-color tolerance; defaults to `1`.
- `--scale <number>`: positive integer logical-pixel scale; defaults to `1`.
- `-h, --help`: show CLI help.
- `-V, --version`: show the package version.

## Feature requests and bugs

Please [open an issue](https://github.com/golota60/fixelart/issues) with a reproducible input and the options used.
