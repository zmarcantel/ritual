import solid from "eslint-plugin-solid/configs/v2";
import { defineConfig } from "oxlint";

const TOO_NEW = "The oldest tablets don't have it. Use an AbortController and setTimeout.";
const REAL_TIME = "Tests don't rely on real time. Wait for the event itself, or use a clock that the test moves.";

export default defineConfig({
  jsPlugins: ["eslint-plugin-solid"],
  plugins: ["typescript", "oxc", "unicorn", "vitest"],
  categories: { correctness: "error" },
  // Some rules need to know types, such as which calls return a promise. oxlint-tsgolint works those out.
  options: { typeAware: true },
  ignorePatterns: ["build", "guide/dist"],
  settings: solid.settings,
  rules: {
    // Solid's own rules for version 2. They catch React habits, such as destructuring props.
    ...solid.rules,
    "typescript/no-explicit-any": "error",
    "typescript/ban-ts-comment": "error",
    // With no-floating-promises, which is on by default: a command that fails must not go unnoticed.
    "typescript/no-misused-promises": "error",
  },
  overrides: [
    {
      // The build checks this too, for whatever gets past it.
      files: ["src/**"],
      excludeFiles: ["**/*.test.{ts,tsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["**/test/**", "**/scripts/**"], message: "This isn't part of the skin, and must never ship." },
            ],
          },
        ],
        // Playwright's clock has these even in a browser that doesn't, so no test would notice.
        "no-restricted-properties": [
          "error",
          { object: "AbortSignal", property: "timeout", message: TOO_NEW },
          { object: "AbortSignal", property: "any", message: TOO_NEW },
        ],
      },
    },
    {
      files: ["**/*.test.{ts,tsx}", "test/e2e/**"],
      rules: {
        "typescript/no-explicit-any": "off",
        "typescript/ban-ts-comment": "off",
        // How fast a computer is must never decide whether a test passes.
        "no-restricted-globals": ["error", { name: "setTimeout", message: REAL_TIME }],
        "no-restricted-properties": [
          "error",
          { object: "AbortSignal", property: "timeout", message: REAL_TIME },
          { object: "performance", property: "now", message: REAL_TIME },
          { object: "Date", property: "now", message: REAL_TIME },
          { object: "vi", property: "waitFor", message: REAL_TIME },
          { object: "vi", property: "waitUntil", message: REAL_TIME },
          { object: "expect", property: "poll", message: REAL_TIME },
          { property: "waitForTimeout", message: REAL_TIME },
        ],
      },
    },
  ],
});
