const assert = require("node:assert/strict");
const {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { PNG } = require("pngjs");
const packageJson = require("../package.json");

const cliPath = path.resolve(__dirname, "../dist/cli.js");

const runCli = (args) => spawnSync(process.execPath, [cliPath, ...args], {
  encoding: "utf8",
});

const makeTempDir = () => mkdtempSync(path.join(tmpdir(), "fixelart-cli-"));

const writeFixture = (filePath) => {
  const blockWidth = 4;
  const blockHeight = 4;
  const logicalWidth = 6;
  const logicalHeight = 5;
  const colors = [
    [220, 20, 40, 255],
    [20, 180, 60, 255],
    [30, 70, 220, 255],
    [240, 190, 20, 255],
  ];
  const png = new PNG({
    width: logicalWidth * blockWidth,
    height: logicalHeight * blockHeight,
  });

  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const offset = (png.width * y + x) << 2;
      const color = colors[(Math.floor(x / blockWidth) + Math.floor(y / blockHeight)) % colors.length];
      png.data.set(color, offset);
    }
  }

  writeFileSync(filePath, PNG.sync.write(png));
};

const withFixture = (callback) => {
  const dir = makeTempDir();
  const input = path.join(dir, "sprite.png");
  writeFixture(input);
  try {
    return callback({ dir, input });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const readDimensions = (filePath) => {
  const output = PNG.sync.read(readFileSync(filePath));
  return [output.width, output.height];
};

const assertConciseError = (result, message) => {
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, message);
  assert.doesNotMatch(result.stderr, /\n\s+at\s/);
};

test("built CLI exposes only the v3 grid and scale options", () => {
  const result = runCli(["--help"]);

  assert.equal(result.status, 0);
  assert.match(readFileSync(cliPath, "utf8"), /^#!\/usr\/bin\/env node/);
  assert.match(result.stdout, /--grid <mode>/);
  assert.match(result.stdout, /--expected-width <number>/);
  assert.match(result.stdout, /--block-width <number>/);
  assert.match(result.stdout, /--columns <boundaries>/);
  assert.match(result.stdout, /--grid-options <json>/);
  assert.match(result.stdout, /--scale <number>/);
  assert.match(result.stdout, /--algo <strategy>/);
  assert.match(result.stdout, /intended grid/i);
  assert.doesNotMatch(result.stdout, /turn .*PNG into pixel art/i);
  assert.doesNotMatch(result.stdout, /--shrink|-pw,|--pixel-width|-ph,|--pixel-height/);
});

test("CLI reports v3 and package runs the full JavaScript test glob", () => {
  const result = runCli(["--version"]);

  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), "3.0.0");
  assert.equal(packageJson.version, "3.0.0");
  assert.equal(packageJson.scripts.test, "yarn build && node --test tests/*.test.js");
});

test("processes a PNG with automatic grid mode by default", () => {
  withFixture(({ dir, input }) => {
    const outputPath = path.join(dir, "sprite-fixed.png");
    const result = runCli([input, "--algo", "majority"]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), `Wrote ${outputPath}`);
    assert.equal(existsSync(outputPath), true);
    assert.deepEqual(readDimensions(outputPath), [6, 5]);
  });
});

test("supports explicit automatic grid mode and block-size hints", () => {
  withFixture(({ dir, input }) => {
    const outputPath = path.join(dir, "hinted.png");
    const result = runCli([
      input,
      "--algo", "average",
      "--grid", "auto",
      "--expected-width", "4",
      "--expected-height", "4",
      "--output", outputPath,
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readDimensions(outputPath), [6, 5]);
  });
});

test("supports regular manual grids with dimensions and offsets", () => {
  withFixture(({ dir, input }) => {
    const outputPath = path.join(dir, "manual.png");
    const result = runCli([
      input,
      "--algo", "majority",
      "--grid", "manual",
      "--block-width", "4",
      "--block-height", "4",
      "--offset-x", "2",
      "--offset-y", "-1",
      "--output", outputPath,
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readDimensions(outputPath), [7, 6]);
  });
});

test("supports exact manual boundary lists", () => {
  withFixture(({ dir, input }) => {
    const outputPath = path.join(dir, "boundaries.png");
    const result = runCli([
      input,
      "--algo", "geometric",
      "--grid", "manual",
      "--columns", "0,4,8,12,16,20,24",
      "--rows", "0,4,8,12,16,20",
      "--output", outputPath,
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readDimensions(outputPath), [6, 5]);
  });
});

test("supports a complete GridOptions JSON value", () => {
  withFixture(({ dir, input }) => {
    const outputPath = path.join(dir, "json-grid.png");
    const result = runCli([
      input,
      "--algo", "midrange",
      "--grid-options", JSON.stringify({
        mode: "manual",
        columns: [0, 8, 16, 24],
        rows: [0, 4, 12, 20],
      }),
      "--output", outputPath,
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readDimensions(outputPath), [3, 3]);
  });
});

test("scale replaces shrink and multiplies logical output dimensions", () => {
  withFixture(({ dir, input }) => {
    const outputPath = path.join(dir, "scaled.png");
    const result = runCli([
      input,
      "--algo", "alg50",
      "--grid", "manual",
      "--block-width", "4",
      "--block-height", "4",
      "--scale", "3",
      "--tolerance", "2",
      "--output", outputPath,
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readDimensions(outputPath), [18, 15]);
  });
});

for (const [name, args, message] of [
  ["a missing strategy", ["input.png"], /required option '-a, --algo <strategy>' not specified/i],
  ["an unknown strategy", ["input.png", "--algo", "unknown"], /unknown algorithm: unknown/i],
  ["an unknown grid mode", ["input.png", "--algo", "majority", "--grid", "guess"], /grid must be auto or manual/i],
  ["a nonpositive expected width", ["input.png", "--algo", "majority", "--expected-width", "0"], /expected width must be a positive integer/i],
  ["a fractional block height", ["input.png", "--algo", "majority", "--grid", "manual", "--block-height", "1.5"], /block height must be a positive integer/i],
  ["a fractional offset", ["input.png", "--algo", "majority", "--grid", "manual", "--offset-x", "1.5"], /offset x must be an integer/i],
  ["a nonpositive scale", ["input.png", "--algo", "majority", "--scale", "0"], /scale must be a positive integer/i],
  ["negative tolerance", ["input.png", "--algo", "majority", "--tolerance", "-1"], /tolerance must be a non-negative number/i],
  ["malformed boundaries", ["input.png", "--algo", "majority", "--grid", "manual", "--columns", "0,two,4", "--rows", "0,4"], /columns must be a comma-separated list of integers/i],
  ["empty boundary entries", ["input.png", "--algo", "majority", "--grid", "manual", "--columns", "0,,4", "--rows", "0,4"], /columns must be a comma-separated list of integers/i],
  ["malformed grid JSON", ["input.png", "--algo", "majority", "--grid-options", "{"], /grid options must be valid JSON/i],
  ["a non-object grid JSON value", ["input.png", "--algo", "majority", "--grid-options", "null"], /grid options must be a JSON object/i],
  ["legacy shrink", ["input.png", "--algo", "majority", "--shrink"], /unknown option '--shrink'/i],
  ["legacy pixel dimensions", ["input.png", "--algo", "majority", "-pw", "4", "-ph", "4"], /unknown option '-pw'/i],
]) {
  test(`rejects ${name} with a concise error`, () => {
    assertConciseError(runCli(args), message);
  });
}

for (const [name, args, message] of [
  ["manual mode without a grid definition", ["--grid", "manual"], /manual mode requires block dimensions or exact boundaries/i],
  ["auto hints in manual mode", ["--grid", "manual", "--expected-width", "4", "--block-width", "4", "--block-height", "4"], /automatic grid hints cannot be used with manual mode/i],
  ["manual dimensions in auto mode", ["--grid", "auto", "--block-width", "4", "--block-height", "4"], /manual grid options cannot be used with auto mode/i],
  ["an incomplete regular pair", ["--grid", "manual", "--block-width", "4"], /block width and block height must be provided together/i],
  ["an incomplete exact pair", ["--grid", "manual", "--columns", "0,24"], /columns and rows must be provided together/i],
  ["regular dimensions mixed with exact boundaries", ["--grid", "manual", "--block-width", "4", "--block-height", "4", "--columns", "0,24", "--rows", "0,20"], /regular dimensions and exact boundaries cannot be combined/i],
  ["offsets without regular dimensions", ["--grid", "manual", "--columns", "0,24", "--rows", "0,20", "--offset-x", "1"], /offsets require regular block dimensions/i],
  ["grid JSON mixed with individual grid flags", ["--grid-options", "{\"mode\":\"auto\"}", "--expected-width", "4"], /grid options JSON cannot be combined with other grid options/i],
  ["auto JSON mixed with manual fields", ["--grid-options", "{\"mode\":\"auto\",\"blockWidth\":4,\"blockHeight\":4}"], /manual grid options cannot be used with auto mode/i],
  ["manual JSON with auto hints", ["--grid-options", "{\"mode\":\"manual\",\"blockWidth\":4,\"blockHeight\":4,\"expectedBlockWidth\":4}"], /automatic grid hints cannot be used with manual mode/i],
  ["manual JSON with regular and exact definitions", ["--grid-options", "{\"mode\":\"manual\",\"blockWidth\":4,\"blockHeight\":4,\"columns\":[0,24],\"rows\":[0,20]}"], /regular dimensions and exact boundaries cannot be combined/i],
]) {
  test(`rejects ${name}`, () => {
    withFixture(({ input }) => {
      const result = runCli([input, "--algo", "majority", ...args]);
      assertConciseError(result, message);
    });
  });
}

test("rejects a missing input without a stack trace", () => {
  const missing = path.resolve("does-not-exist.png");
  assertConciseError(
    runCli([missing, "--algo", "majority"]),
    /input file does not exist/i,
  );
});

test("rejects a directory and a non-PNG input without stack traces", () => {
  const dir = makeTempDir();
  try {
    assertConciseError(
      runCli([dir, "--algo", "majority"]),
      /input path is not a file/i,
    );

    const input = path.join(dir, "sprite.jpg");
    writeFileSync(input, "not a PNG");
    assertConciseError(
      runCli([input, "--algo", "majority"]),
      /input must be a PNG file/i,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
