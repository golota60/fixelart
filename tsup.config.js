import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/cli.ts"],
  sourcemap: true,
  clean: true,
  format: ["cjs", "esm"],
  dts: true,
  treeshake: true,
});
