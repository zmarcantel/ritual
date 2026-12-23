// Runs before each test file. Setup shared by every component test goes here.

import { cleanup } from "@solidjs/testing-library";
import { afterEach } from "vitest";

// The testing library only does this by itself when Vitest's test functions are globals, and we import them instead.
// Without it, what one test renders is still on the page, and still running, in the next.
afterEach(cleanup);
