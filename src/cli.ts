#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { Command, InvalidArgumentError } from "commander";
import { PNG } from "pngjs";
import packageJson from "../package.json";
import { Strategies, StrategiesType, fixImage } from "./index";

interface CliOptions {
  pixelWidth: number;
  pixelHeight: number;
  algo: StrategiesType;
  output?: string;
  tolerance?: number;
  shrink: boolean;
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

const program = new Command();

program
  .name("fixelart")
  .description("Fix AI-generated pixel art or turn a PNG into pixel art")
  .version(packageJson.version)
  .argument("<filename>", "PNG file to process")
  .requiredOption("-pw, --pixel-width <number>", "output pixel block width", parsePositiveInteger("pixel width"))
  .requiredOption("-ph, --pixel-height <number>", "output pixel block height", parsePositiveInteger("pixel height"))
  .requiredOption("-a, --algo <strategy>", "processing algorithm", parseStrategy)
  .option("-o, --output <path>", "output PNG path")
  .option("-t, --tolerance <number>", "majority-color tolerance", parseNonNegativeNumber)
  .option("--shrink", "emit one real pixel per processed block", false)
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

    const parsedInput = path.parse(inputPath);
    const outputPath = options.output
      ? path.resolve(options.output)
      : path.join(parsedInput.dir, `${parsedInput.name}-fixed.png`);
    const png = PNG.sync.read(fs.readFileSync(inputPath));
    const result = fixImage(png, {
      grid: {
        mode: "manual",
        blockWidth: options.pixelWidth,
        blockHeight: options.pixelHeight,
      },
      strategy: options.algo,
      tolerance: options.tolerance,
      scale: options.shrink
        ? 1
        : options.pixelWidth === options.pixelHeight
          ? options.pixelWidth
          : undefined,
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
