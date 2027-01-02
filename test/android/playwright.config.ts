import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const root = join(import.meta.dirname, "../..");

// Ritual inside Decaid's own window, on an Android emulator: `npm run android`. It runs in real time.
export default defineConfig({
  testDir: ".",
  // A `.test.ts` is for Vitest.
  testMatch: "*.spec.ts",
  outputDir: join(root, "build/android-results"),
  globalSetup: "./start.ts",
  // There's one tablet.
  workers: 1,
  forbidOnly: !!process.env.CI,
  // Only here to stop a test that hangs.
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: join(root, "build/android-report") }]],
});
