const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const packageJson = require("../package.json");
const publicApi = require("../dist/index.js");

const repositoryRoot = path.resolve(__dirname, "..");

test("main package exports only approved processing entry points", () => {
  for (const internalName of [
    "__estimatePeriodForTesting",
    "reduceCell",
    "renderGrid",
  ]) {
    assert.equal(publicApi[internalName], undefined, `${internalName} must be internal`);
  }
  assert.equal(typeof publicApi.fixImage, "function");
  assert.equal(typeof publicApi.Strategies, "object");
  assert.equal(typeof publicApi.FixelartInputError, "function");
});

test("emitted declarations compile for a browser consumer without Node types", () => {
  const result = spawnSync(
    process.execPath,
    [
      path.join(repositoryRoot, "node_modules", "typescript", "bin", "tsc"),
      "--project",
      path.join(repositoryRoot, "tests", "types", "tsconfig.json"),
    ],
    { cwd: repositoryRoot, encoding: "utf8" },
  );

  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

test("package description stays within the intended-grid product promise", () => {
  assert.match(packageJson.description, /intended grid/i);
  assert.doesNotMatch(packageJson.description, /turn .*image into pixel ?art/i);
});
