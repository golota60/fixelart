#!/usr/bin/env node

import { Command } from "commander";
import packageJson from "../package.json";

const program = new Command();

program
  .name("fixelart")
  .description("Fix AI-generated pixel art or turn a PNG into pixel art")
  .version(packageJson.version)
  .argument("<filename>", "PNG file to process")
  .requiredOption("-w, --pixel-width <number>", "output pixel block width")
  .requiredOption("--pixel-height <number>", "output pixel block height")
  .requiredOption("-a, --algo <strategy>", "processing algorithm");

program.parse();
