import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const root = join(import.meta.dirname, "../..");

// The tests against a real Decaid, with its simulated devices: `npm run real`. They run in real time.
export default defineConfig({
  testDir: ".",
  // A `.test.ts` is for Vitest.
  testMatch: "*.spec.ts",
  outputDir: join(root, "build/real-results"),
  globalSetup: "./start.ts",
  // There's one Decaid, with one machine.
  workers: 1,
  forbidOnly: !!process.env.CI,
  // Only here to stop a test that hangs.
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: join(root, "build/real-report") }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    browserName: "chromium",
    viewport: { width: 1133, height: 744 },
  },
  projects: [
    // Once connected, simulated devices stay, so what Decaid does without any comes first.
    { name: "without devices", testMatch: "without-devices.spec.ts" },
    { name: "with devices", testIgnore: "without-devices.spec.ts", dependencies: ["without devices"] },
  ],
});
