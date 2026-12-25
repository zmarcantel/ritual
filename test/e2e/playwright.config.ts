import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const root = join(import.meta.dirname, "../..");

// Where the skin is already being served, such as by a Decaid it's installed in. Without one, the tests build the skin
// and serve it themselves.
const skinUrl = process.env.SKIN_URL;
const LOCAL_URL = "http://localhost:4173";

const touch = { isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: ".",
  outputDir: join(root, "build/test-results"),
  // On CI, a test.only left in by mistake fails the run instead of skipping everything else.
  forbidOnly: !!process.env.CI,
  // Only here to stop a test that hangs. How long a test takes depends on the computer, so it's never a reason to fail.
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: join(root, "build/playwright-report") }]],
  use: {
    baseURL: skinUrl ?? LOCAL_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // The smallest and largest of the Decent tablets Ritual is designed for, and an iPad. The guide's page on screens lists
  // the rest, and where the sizes come from.
  projects: [
    { name: "teclast-m50-mini", use: { ...touch, browserName: "chromium", viewport: { width: 1007, height: 602 } } },
    { name: "galaxy-tab-a9-plus", use: { ...touch, browserName: "chromium", viewport: { width: 1280, height: 800 } } },
    // Skins on an iPad run in Safari's engine.
    { name: "ipad-mini", use: { ...touch, browserName: "webkit", viewport: { width: 1133, height: 744 } } },
  ],
  webServer: skinUrl
    ? undefined
    : {
        command: "npx vite build && npx vite preview",
        cwd: root,
        url: LOCAL_URL,
        // A server that's already there could be serving an older build.
        reuseExistingServer: false,
        timeout: 5 * 60_000,
      },
});
