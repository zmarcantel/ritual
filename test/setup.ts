// Runs before each test file. Setup shared by every component test goes here.

import { cleanup } from "@solidjs/testing-library";
import { OBSERVE } from "solid-js";
import { afterEach, beforeEach } from "vitest";
import { WebSocket } from "ws";

// The WebSocket of jsdom, the simulated browser, fails under Vitest as soon as it connects: they disagree about what an
// Event is. This one works the same way for whoever uses it.
if ("jsdom" in globalThis) globalThis.WebSocket = WebSocket as unknown as typeof globalThis.WebSocket;

// jsdom doesn't lay anything out, so nothing in it ever has a size to watch.
if ("jsdom" in globalThis) {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// The testing library only does this by itself when Vitest's test functions are globals, and we import them instead.
// Without it, what one test renders is still on the page, and still running, in the next.
afterEach(cleanup);

// In development, Solid warns about likely mistakes, such as a value on screen that will never update. That only shows in
// the console, so without this, the test would pass.
let warnings: { stop(): { severity: string; message: string }[] } | undefined;
beforeEach(() => {
  warnings = OBSERVE?.diagnostics.capture();
});
afterEach(() => {
  const found = warnings?.stop().filter(({ severity }) => severity !== "info") ?? [];
  if (found.length > 0) throw new Error(found.map(({ message }) => message).join("\n"));
});
