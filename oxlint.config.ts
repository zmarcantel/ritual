import solid from "eslint-plugin-solid/configs/v2";
import { defineConfig } from "oxlint";

export default defineConfig({
  jsPlugins: ["eslint-plugin-solid"],
  plugins: ["typescript", "oxc", "unicorn", "vitest"],
  categories: { correctness: "error" },
  ignorePatterns: ["dist", "release", "guide/dist"],
  settings: solid.settings,
  rules: {
    // Solid's own rules for version 2. They catch React habits, such as destructuring props.
    ...solid.rules,
    "typescript/no-explicit-any": "error",
    "typescript/ban-ts-comment": "error",
  },
  overrides: [
    {
      // The build checks this too, for whatever gets past it.
      files: ["src/**"],
      excludeFiles: ["**/*.test.{ts,tsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          { patterns: [{ group: ["**/mock/**"], message: "The mock is only for tests, and must never ship." }] },
        ],
      },
    },
    {
      files: ["**/*.test.{ts,tsx}", "e2e/**"],
      rules: {
        "typescript/no-explicit-any": "off",
        "typescript/ban-ts-comment": "off",
      },
    },
  ],
});
