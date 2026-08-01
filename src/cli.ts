#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import { PNG } from "pngjs";
import packageJson from "../package.json";
import { Strategies, StrategiesType, fixImage } from "./index";

interface CliOptions {
  pixelWidth: string;
  pixelHeight: string;
  algo: string;
  output?: string;
  tolerance?: string;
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

const program = new Command();

program
  .name("fixelart")
  .description("Fix AI-generated pixel art or turn a PNG into pixel art")
  .version(packageJson.version)
  .argument("<filename>", "PNG file to process")
  .requiredOption("-w, --pixel-width <number>", "output pixel block width")
  .requiredOption("--pixel-height <number>", "output pixel block height")
  .requiredOption("-a, --algo <strategy>", "processing algorithm")
  .option("-o, --output <path>", "output PNG path")
  .option("-t, --tolerance <number>", "majority-color tolerance")
  .option("--shrink", "emit one real pixel per processed block", false)
  .action((filename: string, options: CliOptions) => {
    const inputPath = path.resolve(filename);
    const parsedInput = path.parse(inputPath);
    const outputPath = options.output
      ? path.resolve(options.output)
      : path.join(parsedInput.dir, `${parsedInput.name}-fixed.png`);
    const strategy = strategyByName[options.algo.toLowerCase()];
    const png = PNG.sync.read(fs.readFileSync(inputPath));
    const fixed = fixImage(png, {
      outPixWidth: Number(options.pixelWidth),
      outPixHeight: Number(options.pixelHeight),
      strategy,
      tolerance:
        options.tolerance === undefined ? undefined : Number(options.tolerance),
      shrinkOutput: options.shrink,
    });

    fs.writeFileSync(outputPath, PNG.sync.write(fixed));
    process.stdout.write(`Wrote ${outputPath}\n`);
  });

program.parse();
