import { join } from "node:path";
import { defineConfig } from "vitest/config";

const root = join(import.meta.dirname, "../..");

// The recipes that skins share, on a real Decaid with DYE2, and without a browser: `npm run recipes`.
export default defineConfig({
  root,
  test: {
    include: ["test/recipes/*.real.ts"],
    globalSetup: "test/recipes/start.ts",
    // There's one Decaid.
    fileParallelism: false,
    // Only here to stop a test that hangs.
    testTimeout: 60_000,
  },
});
