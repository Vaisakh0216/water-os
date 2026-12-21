import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// SWC is needed because Nest's dependency injection relies on decorator metadata,
// which esbuild (Vitest's default transformer) does not emit.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 20000,
  },
  plugins: [swc.vite({ module: { type: "es6" } })],
});
