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
  assert.match(result.stdout, /--pixel-width/);
  assert.match(result.stdout, /--pixel-height/);
  assert.match(result.stdout, /--algo/);
});

test("CLI reports the package version", () => {
  const result = runCli(["--version"]);

  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), packageJson.version);
});

test("processes a PNG and uses the default output name", () => {
  const dir = makeTempDir();
  try {
    const input = path.join(dir, "sprite.png");
    const output = path.join(dir, "sprite-fixed.png");
    writeFixture(input);

    const result = runCli([
      input,
      "--pixel-width", "2",
      "--pixel-height", "2",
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
      "--pixel-width", "2",
      "--pixel-height", "2",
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
