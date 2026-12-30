import type { Config } from "stylelint";

/**
 * Fails for CSS that the oldest tablets don't have. An old browser skips what it doesn't know without a word, so nobody
 * would notice. What's inside `@supports` is always fine, because that's for the browsers that do have it.
 *
 * The linter knows since when a feature is in every browser. `OLDEST_BROWSERS` are from 2021 and 2023, so that's the year.
 */
const AVAILABLE_SINCE = 2021;

/** Not in every browser since then, but in both of ours. */
const WORKS_IN_OURS = {
  ignoreSelectors: [
    "focus-visible", // Safari was last, in 15.4.
  ],
  ignoreProperties: {
    outline: ["/^.+$/"], // Safari was last with one that follows round corners, in 16.4. Chrome 91's doesn't, but it's there.
    "paint-order": ["/^.+$/"], // The rule goes by HTML, where it's newer. On SVG text, every browser has had it since 2015.
    "color-scheme": ["/^.+$/"], // Firefox was last. This is for its values too.
    "scroll-snap-type": ["/^.+$/"], // Safari was last, in 15.
    "overscroll-behavior": ["/^.+$/"], // Safari was last, in 16. Without it, only the page behind would scroll too.
    resize: ["/^.+$/"], // A tablet's Safari has no handle to hide.
    "user-select": ["/^.+$/"], // The build adds the name that Safari knows it by.
    "mask-image": ["/^.+$/"], // The same, for the name that Chrome knew it by until 120.
  },
};

/** What we write, and the build turns into something older. `test/e2e/translations.spec.ts` shows that each comes out right. */
const BUILD_TRANSLATES = {
  selectors: ["nesting"],
  functions: ["color-mix", "oklch"],
};

/** The build writes an older color before each of these. */
const FALLBACK_COMES_FIRST = ["lab"];

export default {
  plugins: ["stylelint-plugin-use-baseline"],
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  rules: {
    // Solid writes `data-long={true}` as an empty `data-long`, and leaves it out for `false`. So these never match.
    "selector-disallowed-list": [
      ["/\\[data-[^\\]]*=[\"']?(true|false)/"],
      { message: 'Solid never writes "true" or "false" here. Use `[data-name]`, or `:not([data-name])`.' },
    ],
    // The guide's page on foundations says what may move, and for how long.
    "declaration-property-value-allowed-list": [
      {
        "/^(transition|animation)/": [
          "/^[\\w-]+ var\\(--(quick|slow)\\) var\\(--ease\\)$/",
          // What follows the scale goes evenly from one reading to the next.
          "transform var(--follow) linear",
          "/^(?=.*\\bvar\\(--turn\\))(?=.*\\blinear\\b)(?=.*\\binfinite\\b)/",
        ],
      },
      { message: "Use `var(--quick)` or `var(--slow)`, and then `var(--ease)`." },
    ],
    "plugin/use-baseline": [
      true,
      {
        available: AVAILABLE_SINCE,
        ...WORKS_IN_OURS,
        ignoreSelectors: [...WORKS_IN_OURS.ignoreSelectors, ...BUILD_TRANSLATES.selectors],
        ignoreFunctions: BUILD_TRANSLATES.functions,
      },
    ],
  },
  overrides: [
    {
      // What the build made. By now everything has to be translated: a `color-mix()` with a variable in it, for example, isn't.
      files: ["build/skin/**/*.css"],
      rules: {
        "plugin/use-baseline": [
          true,
          { available: AVAILABLE_SINCE, ...WORKS_IN_OURS, ignoreFunctions: FALLBACK_COMES_FIRST },
        ],
      },
    },
  ],
} satisfies Config;
