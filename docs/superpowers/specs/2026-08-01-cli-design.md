# Fixelart CLI Design

## Goal

Make the `fixelart` package usable in two ways:

1. Directly from a shell through `npx fixelart` or an installed `fixelart` binary.
2. As the existing JavaScript/TypeScript library.

The CLI will process PNG files using the existing `fixImage` implementation. It will not change the public library API or add support for other image formats.

## Command interface

The command accepts one positional input path and requires the output pixel block dimensions and algorithm:

```bash
npx fixelart <filename> \
  --pixel-width <number> \
  --pixel-height <number> \
  --algo <strategy>
```

Optional flags:

```text
--output <path>       Output path. Defaults to <input-name>-fixed.png beside the input.
--tolerance <number>  Majority-color tolerance. Defaults to fixImage's current value of 1.
--shrink              Emit one real pixel per processed block.
```

Commander will also provide `--help` and `--version`.

Algorithm names are case-insensitive. Supported names are:

- `majority`
- `average`
- `harmonic`
- `geometric`
- `midrange`
- `quadratic`
- `cubic`
- `alg05`, `alg10`, `alg20`, `alg30`, `alg40`, `alg50`, `alg60`, `alg70`, `alg80`, and `alg90`

The `algXX` names map to the existing numeric `Strategies.ALGXX` values.

## Architecture

Add a dedicated `src/cli.ts` executable entry point. It will:

1. Configure Commander and parse arguments.
2. Validate the input path and option values.
3. Resolve the requested algorithm to an existing `Strategies` value.
4. Decode the PNG with `pngjs`.
5. Call the existing `fixImage` function.
6. Encode and write the resulting PNG.
7. Print the output path after success.

The CLI entry point will have a Node shebang. It will remain separate from `src/index.ts`, so importing the library never invokes command-line behavior and the exported library surface remains unchanged.

`tsup` will build both `src/index.ts` and `src/cli.ts`. `package.json` will register the executable:

```json
{
  "bin": {
    "fixelart": "dist/cli.js"
  }
}
```

Both `commander` and `pngjs` are runtime dependencies because the published executable requires them. Existing output files are overwritten.

## Validation and errors

The CLI will reject:

- Missing or unreadable input files.
- Input paths that are not files.
- Inputs without a `.png` extension, compared case-insensitively.
- Pixel width or height values that are not positive integers.
- Tolerance values that are not non-negative numbers.
- Unknown algorithm names.
- PNG decoding, processing, or output-writing failures.

Failures produce a concise message on stderr and a non-zero exit status. Commander handles argument-shape errors and usage output. Processing errors are caught at the executable boundary so users do not receive an unhandled stack trace during ordinary misuse.

## Output naming

Without `--output`, an input such as:

```text
/path/to/image.png
```

produces:

```text
/path/to/image-fixed.png
```

An explicit `--output` may point elsewhere. Parent directories are not created automatically; writing fails clearly if the destination directory does not exist.

## Testing

Use Node's built-in test runner against the built CLI as a subprocess. This tests the same executable path that package consumers use without introducing another test framework.

Tests will create temporary PNG fixtures and cover:

- `--help` and `--version`.
- Successful processing with all required arguments.
- Default and explicit output paths.
- Standard and `algXX` algorithm mapping.
- `--tolerance` and `--shrink`.
- Valid output PNG data and expected dimensions.
- Missing input, invalid dimensions, invalid tolerance, and unknown algorithms.
- Non-zero exit statuses and concise stderr messages for failures.

Package scripts will expose the build and test workflow.

## Documentation

Revise the README introduction and usage structure to state clearly that Fixelart can be:

- Run directly as a CLI with `npx`.
- Installed and imported as a library.

The CLI section will document the command syntax, every flag, output naming, supported algorithms, and practical examples. The existing library API and examples will remain available in a separate library-usage section.

## Out of scope

- Automatic pixel-size detection.
- Image formats other than PNG.
- Recursive directory or batch processing.
- Interactive prompts.
- Changes to the `fixImage` algorithm or public library API.
