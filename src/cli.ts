#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { Command, InvalidArgumentError } from "commander";
import { PNG } from "pngjs";
import packageJson from "../package.json";
import {
  GridOptions,
  Strategies,
  StrategiesType,
  fixImage,
} from "./index";

type GridMode = "auto" | "manual";

interface CliOptions {
  algo: StrategiesType;
  grid?: GridMode;
  expectedWidth?: number;
  expectedHeight?: number;
  blockWidth?: number;
  blockHeight?: number;
  offsetX?: number;
  offsetY?: number;
  columns?: number[];
  rows?: number[];
  gridOptions?: GridOptions;
  output?: string;
  tolerance?: number;
  scale: number;
}

const strategyByName: Record<string, StrategiesType> = {
  majority: Strategies.MAJORITY,
  average: Strategies.AVERAGE,
  harmonic: Strategies.HARMONIC,
  geometric: Strategies.GEOMETRIC,
  midrange: Strategies.MIDRANGE,
  quadratic: Strategies.QUADRATIC,
  cubic: Strategies.CUBIC,
  alg05: Strategies.ALG05,
  alg10: Strategies.ALG10,
  alg20: Strategies.ALG20,
  alg30: Strategies.ALG30,
  alg40: Strategies.ALG40,
  alg50: Strategies.ALG50,
  alg60: Strategies.ALG60,
  alg70: Strategies.ALG70,
  alg80: Strategies.ALG80,
  alg90: Strategies.ALG90,
};

const parsePositiveInteger = (label: string) => (value: string): number => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new InvalidArgumentError(`${label} must be a positive integer`);
  }
  return parsed;
};

const parseInteger = (label: string) => (value: string): number => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new InvalidArgumentError(`${label} must be an integer`);
  }
  return parsed;
};

const parseBoundaryList = (label: string) => (value: string): number[] => {
  const entries = value.split(",");
  const parsed = entries.map(Number);
  if (
    parsed.length < 2 ||
    entries.some((entry) => entry.trim() === "") ||
    parsed.some((coordinate) => !Number.isInteger(coordinate))
  ) {
    throw new InvalidArgumentError(
      `${label} must be a comma-separated list of integers`,
    );
  }
  return parsed;
};

const parseGridMode = (value: string): GridMode => {
  const normalized = value.toLowerCase();
  if (normalized !== "auto" && normalized !== "manual") {
    throw new InvalidArgumentError("grid must be auto or manual");
  }
  return normalized;
};

const parseGridOptions = (value: string): GridOptions => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new InvalidArgumentError("grid options must be valid JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InvalidArgumentError("grid options must be a JSON object");
  }
  return parsed as GridOptions;
};

const parseNonNegativeNumber = (value: string): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new InvalidArgumentError("tolerance must be a non-negative number");
  }
  return parsed;
};

const parseStrategy = (value: string): StrategiesType => {
  const strategy = strategyByName[value.toLowerCase()];
  if (strategy === undefined) {
    throw new InvalidArgumentError(`unknown algorithm: ${value}`);
  }
  return strategy;
};

const hasValue = (value: unknown): boolean => value !== undefined;

interface JsonGridFields {
  mode?: unknown;
  expectedBlockWidth?: unknown;
  expectedBlockHeight?: unknown;
  blockWidth?: unknown;
  blockHeight?: unknown;
  offsetX?: unknown;
  offsetY?: unknown;
  columns?: unknown;
  rows?: unknown;
}

const validateJsonGridOptions = (options: GridOptions): GridOptions => {
  const fields = options as GridOptions & JsonGridFields;
  const hasAutoHints = hasValue(fields.expectedBlockWidth) ||
    hasValue(fields.expectedBlockHeight);
  const hasRegularDimensions = hasValue(fields.blockWidth) ||
    hasValue(fields.blockHeight);
  const hasExactBoundaries = hasValue(fields.columns) || hasValue(fields.rows);
  const hasOffsets = hasValue(fields.offsetX) || hasValue(fields.offsetY);
  const hasManualOptions = hasRegularDimensions || hasExactBoundaries ||
    hasOffsets;

  if (fields.mode === "auto" && hasManualOptions) {
    throw new Error("Manual grid options cannot be used with auto mode");
  }
  if (fields.mode === "manual" && hasAutoHints) {
    throw new Error("Automatic grid hints cannot be used with manual mode");
  }
  if (fields.mode === "manual" && hasRegularDimensions && hasExactBoundaries) {
    throw new Error("Regular dimensions and exact boundaries cannot be combined");
  }
  if (fields.mode === "manual" && hasRegularDimensions &&
    (!hasValue(fields.blockWidth) || !hasValue(fields.blockHeight))) {
    throw new Error("Block width and block height must be provided together");
  }
  if (fields.mode === "manual" && hasExactBoundaries &&
    (!hasValue(fields.columns) || !hasValue(fields.rows))) {
    throw new Error("Columns and rows must be provided together");
  }
  if (fields.mode === "manual" && hasOffsets && !hasRegularDimensions) {
    throw new Error("Offsets require regular block dimensions");
  }
  if (fields.mode === "manual" && !hasRegularDimensions &&
    !hasExactBoundaries) {
    throw new Error("Manual mode requires block dimensions or exact boundaries");
  }
  return options;
};

const buildGridOptions = (options: CliOptions): GridOptions => {
  const hasGridFlags = [
    options.grid,
    options.expectedWidth,
    options.expectedHeight,
    options.blockWidth,
    options.blockHeight,
    options.offsetX,
    options.offsetY,
    options.columns,
    options.rows,
  ].some(hasValue);

  if (options.gridOptions !== undefined) {
    if (hasGridFlags) {
      throw new Error(
        "Grid options JSON cannot be combined with other grid options",
      );
    }
    return validateJsonGridOptions(options.gridOptions);
  }

  const mode = options.grid ?? "auto";
  const hasAutoHints = hasValue(options.expectedWidth) ||
    hasValue(options.expectedHeight);
  const hasRegularDimensions = hasValue(options.blockWidth) ||
    hasValue(options.blockHeight);
  const hasExactBoundaries = hasValue(options.columns) || hasValue(options.rows);
  const hasOffsets = hasValue(options.offsetX) || hasValue(options.offsetY);
  const hasManualOptions = hasRegularDimensions || hasExactBoundaries ||
    hasOffsets;

  if (mode === "auto") {
    if (hasManualOptions) {
      throw new Error("Manual grid options cannot be used with auto mode");
    }
    return {
      mode: "auto",
      ...(options.expectedWidth === undefined
        ? {}
        : { expectedBlockWidth: options.expectedWidth }),
      ...(options.expectedHeight === undefined
        ? {}
        : { expectedBlockHeight: options.expectedHeight }),
    };
  }

  if (hasAutoHints) {
    throw new Error("Automatic grid hints cannot be used with manual mode");
  }
  if (hasRegularDimensions && hasExactBoundaries) {
    throw new Error("Regular dimensions and exact boundaries cannot be combined");
  }
  if (hasRegularDimensions &&
    (options.blockWidth === undefined || options.blockHeight === undefined)) {
    throw new Error("Block width and block height must be provided together");
  }
  if (hasExactBoundaries &&
    (options.columns === undefined || options.rows === undefined)) {
    throw new Error("Columns and rows must be provided together");
  }
  if (hasOffsets && !hasRegularDimensions) {
    throw new Error("Offsets require regular block dimensions");
  }
  if (options.blockWidth !== undefined && options.blockHeight !== undefined) {
    return {
      mode: "manual",
      blockWidth: options.blockWidth,
      blockHeight: options.blockHeight,
      ...(options.offsetX === undefined ? {} : { offsetX: options.offsetX }),
      ...(options.offsetY === undefined ? {} : { offsetY: options.offsetY }),
    };
  }
  if (options.columns !== undefined && options.rows !== undefined) {
    return {
      mode: "manual",
      columns: options.columns,
      rows: options.rows,
    };
  }
  throw new Error("Manual mode requires block dimensions or exact boundaries");
};

const program = new Command();

program
  .name("fixelart")
  .description("Fix AI-generated pixel art or turn a PNG into pixel art")
  .version(packageJson.version)
  .argument("<filename>", "PNG file to process")
  .requiredOption("-a, --algo <strategy>", "processing algorithm", parseStrategy)
  .option("-g, --grid <mode>", "grid mode (default: auto)", parseGridMode)
  .option("--expected-width <number>", "expected automatic block width", parsePositiveInteger("expected width"))
  .option("--expected-height <number>", "expected automatic block height", parsePositiveInteger("expected height"))
  .option("--block-width <number>", "manual block width", parsePositiveInteger("block width"))
  .option("--block-height <number>", "manual block height", parsePositiveInteger("block height"))
  .option("--offset-x <number>", "manual horizontal grid offset", parseInteger("offset x"))
  .option("--offset-y <number>", "manual vertical grid offset", parseInteger("offset y"))
  .option("--columns <boundaries>", "comma-separated exact column boundaries", parseBoundaryList("columns"))
  .option("--rows <boundaries>", "comma-separated exact row boundaries", parseBoundaryList("rows"))
  .option("--grid-options <json>", "complete GridOptions JSON", parseGridOptions)
  .option("-o, --output <path>", "output PNG path")
  .option("-t, --tolerance <number>", "majority-color tolerance", parseNonNegativeNumber)
  .option("--scale <number>", "integer output scale", parsePositiveInteger("scale"), 1)
  .action((filename: string, options: CliOptions) => {
    const inputPath = path.resolve(filename);
    if (!fs.existsSync(inputPath)) {
      throw new Error(`Input file does not exist: ${inputPath}`);
    }
    if (!fs.statSync(inputPath).isFile()) {
      throw new Error(`Input path is not a file: ${inputPath}`);
    }
    if (path.extname(inputPath).toLowerCase() !== ".png") {
      throw new Error(`Input must be a PNG file: ${inputPath}`);
    }

    const grid = buildGridOptions(options);
    const parsedInput = path.parse(inputPath);
    const outputPath = options.output
      ? path.resolve(options.output)
      : path.join(parsedInput.dir, `${parsedInput.name}-fixed.png`);
    const png = PNG.sync.read(fs.readFileSync(inputPath));
    const result = fixImage(png, {
      grid,
      strategy: options.algo,
      tolerance: options.tolerance,
      scale: options.scale,
    });

    fs.writeFileSync(outputPath, PNG.sync.write(result.image as unknown as PNG));
    process.stdout.write(`Wrote ${outputPath}\n`);
  });

const main = async (): Promise<void> => {
  await program.parseAsync(process.argv);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error: ${message}\n`);
  process.exitCode = 1;
});
