import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import { executableOf, oldBrowser } from "../../scripts/old-browser.ts";
import { BUILT_SHOWCASE, BUILT_SKIN, OLD_BROWSER_DIRECTORY, SKIN_ORIGIN } from "./addresses.ts";

import type { TabletOptions } from "./fixtures.ts";

// For the tests and their browsers, or it would be night in some places and day in others. Ritual's clock starts at 0 here,
// which is 7 in the evening. On a Mac, WebKit only listens when it's told for each page, below.
const TIME_ZONE = "America/New_York";
process.env.TZ = TIME_ZONE;

const root = join(import.meta.dirname, "../..");

// Without one, the tests build the skin and serve it themselves.
const skinUrl = process.env.SKIN_URL;

const old = oldBrowser();

const server = {
  cwd: root,
  // A server that's already there could be serving an older build.
  reuseExistingServer: false,
  timeout: 5 * 60_000,
};

const touch = { isMobile: true, hasTouch: true };

/** Without the film of each test on a Mac, which could log out whoever uses it. `window-server.ts` says why. */
const traceOfWebkit =
  process.platform === "darwin"
    ? ({ mode: "retain-on-failure", screenshots: false } as const)
    : ("retain-on-failure" as const);

export default defineConfig<TabletOptions>({
  testDir: ".",
  // A `.test.ts` is for Vitest.
  testMatch: "*.spec.ts",
  // It has a project of its own.
  testIgnore: "showcase.spec.ts",
  outputDir: join(root, "build/test-results"),
  globalSetup: "./install-old-browser.ts",
  // On CI, a test.only left in by mistake fails the run instead of skipping everything else.
  forbidOnly: !!process.env.CI,
  // Only here to stop a test that hangs. How long a test takes depends on the computer, so it's never a reason to fail.
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: join(root, "build/playwright-report") }]],
  use: {
    baseURL: SKIN_ORIGIN,
    timezoneId: TIME_ZONE,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Or a picture could be of something on its way.
    contextOptions: { reducedMotion: "reduce" },
  },
  // The smallest and largest of the Decent tablets Ritual is designed for, and an iPad. The guide's page on screens lists
  // the rest, and where the sizes come from.
  projects: [
    // By itself: it's the components without Ritual, at sizes of its own.
    ...(skinUrl ? [] : [{ name: "showcase", testIgnore: [], testMatch: "showcase.spec.ts", use: { hasTouch: true } }]),
    { name: "teclast-m50-mini", use: { ...touch, browserName: "chromium", viewport: { width: 1007, height: 602 } } },
    {
      name: "galaxy-tab-a9-plus",
      use: { ...touch, browserName: "chromium", viewport: { width: 1280, height: 800 } },
    },
    // Skins on an iPad run in Safari's engine.
    {
      name: "ipad-mini",
      use: { ...touch, browserName: "webkit", viewport: { width: 1133, height: 744 }, trace: traceOfWebkit },
    },
    // The same tablet as the first, with a browser as old as the one it can have. The guide's page on testing says more.
    ...(old
      ? [
          {
            name: "old-tablet",
            use: {
              ...touch,
              isOld: true,
              browserName: "chromium" as const,
              viewport: { width: 1007, height: 602 },
              launchOptions: { executablePath: executableOf(old, OLD_BROWSER_DIRECTORY) },
            },
          },
        ]
      : []),
  ],
  webServer: skinUrl
    ? undefined
    : [
        { ...server, command: "npx vite build && npx vite preview", url: BUILT_SKIN },
        {
          ...server,
          command:
            "npx vite build --config showcase/vite.config.ts && npx vite preview --config showcase/vite.config.ts",
          url: BUILT_SHOWCASE,
        },
      ],
});
