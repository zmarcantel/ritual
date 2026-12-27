// The classes of test there are, so that a misspelled one doesn't compile. `vite.config.ts` says what each is for.

import "vitest";

declare module "vitest" {
  interface TestTags {
    tag: "long";
  }
}
