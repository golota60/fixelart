const assert = require("node:assert/strict");
const { readFileSync, mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const packageJson = require("../package.json");

const cliPath = path.resolve(__dirname, "../dist/cli.js");

const runCli = (args) =>
  spawnSync(process.execPath, [cliPath, ...args], {
    encoding: "utf8",
  });

const makeTempDir = () => mkdtempSync(path.join(tmpdir(), "fixelart-cli-"));

test("built CLI has a Node shebang and exposes help", () => {
  const result = runCli(["--help"]);

  assert.equal(result.status, 0);
  assert.match(readFileSync(cliPath, "utf8"), /^#!\/usr\/bin\/env node/);
  assert.match(result.stdout, /Usage: fixelart/);
  assert.match(result.stdout, /--pixel-width/);
  assert.match(result.stdout, /--pixel-height/);
  assert.match(result.stdout, /--algo/);
});

test("CLI reports the package version", () => {
  const result = runCli(["--version"]);

  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), packageJson.version);
});
