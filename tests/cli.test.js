const assert = require("node:assert/strict");
const {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { PNG } = require("pngjs");
const packageJson = require("../package.json");

const cliPath = path.resolve(__dirname, "../dist/cli.js");

const runCli = (args) =>
  spawnSync(process.execPath, [cliPath, ...args], {
    encoding: "utf8",
  });

const makeTempDir = () => mkdtempSync(path.join(tmpdir(), "fixelart-cli-"));

const writeFixture = (filePath) => {
  const png = new PNG({ width: 4, height: 4 });

  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const offset = (png.width * y + x) << 2;
      const light = x < 2 ? 32 : 224;
      png.data[offset] = light;
      png.data[offset + 1] = light;
      png.data[offset + 2] = light;
      png.data[offset + 3] = 255;
    }
  }

  writeFileSync(filePath, PNG.sync.write(png));
};

test("built CLI has a Node shebang and exposes help", () => {
  const result = runCli(["--help"]);

  assert.equal(result.status, 0);
  assert.match(readFileSync(cliPath, "utf8"), /^#!\/usr\/bin\/env node/);
  assert.match(result.stdout, /Usage: fixelart/);
  assert.match(result.stdout, /-pw, --pixel-width/);
  assert.match(result.stdout, /-ph, --pixel-height/);
  assert.match(result.stdout, /--algo/);
});

test("rejects the replaced -w shortcut", () => {
  const result = runCli(["input.png", "-w", "2", "-ph", "2", "-a", "majority"]);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /required option '-pw, --pixel-width <number>' not specified/i);
});

test("CLI reports the package version", () => {
  const result = runCli(["--version"]);

  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), packageJson.version);
});

for (const release of ["patch", "minor", "major"]) {
  test(`release:${release} bumps the version before building and publishing`, () => {
    assert.equal(
      packageJson.scripts[`release:${release}`],
      `standard-version --release-as ${release} && yarn build && yarn publish`,
    );
  });
}

test("processes a PNG and uses the default output name", () => {
  const dir = makeTempDir();
  try {
    const input = path.join(dir, "sprite.png");
    const output = path.join(dir, "sprite-fixed.png");
    writeFixture(input);

    const result = runCli([
      input,
      "-pw", "2",
      "-ph", "2",
      "--algo", "MAJORITY",
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), `Wrote ${output}`);
    assert.equal(existsSync(output), true);
    const processed = PNG.sync.read(readFileSync(output));
    assert.equal(processed.width, 4);
    assert.equal(processed.height, 4);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("supports explicit output, algXX, tolerance, and shrink", () => {
  const dir = makeTempDir();
  try {
    const input = path.join(dir, "sprite.png");
    const output = path.join(dir, "small.png");
    writeFixture(input);

    const result = runCli([
      input,
      "-pw", "2",
      "-ph", "2",
      "--algo", "alg50",
      "--tolerance", "2",
      "--shrink",
      "--output", output,
    ]);

    assert.equal(result.status, 0, result.stderr);
    const processed = PNG.sync.read(readFileSync(output));
    assert.equal(processed.width, 2);
    assert.equal(processed.height, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const [name, args, message] of [
  ["zero pixel width", ["input.png", "-pw", "0", "-ph", "2", "-a", "majority"], /pixel width must be a positive integer/i],
  ["fractional pixel height", ["input.png", "-pw", "2", "-ph", "1.5", "-a", "majority"], /pixel height must be a positive integer/i],
  ["negative tolerance", ["input.png", "-pw", "2", "-ph", "2", "-a", "majority", "-t", "-1"], /tolerance must be a non-negative number/i],
  ["unknown algorithm", ["input.png", "-pw", "2", "-ph", "2", "-a", "unknown"], /unknown algorithm/i],
]) {
  test(`rejects ${name}`, () => {
    const result = runCli(args);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /\n\s+at\s/);
  });
}

test("rejects a missing input without a stack trace", () => {
  const missing = path.resolve("does-not-exist.png");
  const result = runCli([missing, "-pw", "2", "-ph", "2", "-a", "majority"]);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /input file does not exist/i);
  assert.doesNotMatch(result.stderr, /\n\s+at\s/);
});

test("rejects a directory input without a stack trace", () => {
  const dir = makeTempDir();
  try {
    const result = runCli([dir, "-pw", "2", "-ph", "2", "-a", "majority"]);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /input path is not a file/i);
    assert.doesNotMatch(result.stderr, /\n\s+at\s/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rejects non-PNG input", () => {
  const dir = makeTempDir();
  try {
    const input = path.join(dir, "sprite.jpg");
    writeFileSync(input, "not a PNG");
    const result = runCli([input, "-pw", "2", "-ph", "2", "-a", "majority"]);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /input must be a PNG file/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
