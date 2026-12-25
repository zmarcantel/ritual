import { join } from "node:path";
import solid from "@solidjs/vite-plugin";
import { loadEnv, type ProxyOptions } from "vite";
import { defineConfig } from "vitest/config";
import { onlyTheSkin } from "./scripts/only-the-skin.ts";

const DEV_PORT = 5173;
const DEV_ORIGINS = new Set([`http://localhost:${DEV_PORT}`, `http://127.0.0.1:${DEV_PORT}`]);

/**
 * Passes the dev page's requests on to Decaid, and nobody else's.
 *
 * Decaid refuses requests from origins it doesn't serve, so the dev page's `Origin` is removed. Doing that for any
 * origin would let every website open in the same browser control the machine through this proxy, so others are
 * dropped. `Referer` and `Sec-Fetch-*` must go through unchanged: Decaid uses them to refuse cross-site requests that
 * carry no `Origin`.
 */
const forwardDevPageOnly: ProxyOptions["configure"] = (proxy) => {
  proxy.on("proxyReq", (proxyRequest, request) => {
    if (isForeign(request.headers.origin)) proxyRequest.destroy();
    else proxyRequest.removeHeader("origin");
  });
  proxy.on("proxyReqWs", (proxyRequest, request) => {
    if (isForeign(request.headers.origin)) proxyRequest.destroy();
    else proxyRequest.removeHeader("origin");
  });
};

function isForeign(origin: string | undefined): boolean {
  return origin !== undefined && !DEV_ORIGINS.has(origin);
}

export default defineConfig(({ mode }) => {
  // From the shell, or from .env.local.
  const decaid = loadEnv(mode, import.meta.dirname, "DECAID_").DECAID_URL ?? "http://localhost:8080";
  const proxy: ProxyOptions = { target: decaid, changeOrigin: true, configure: forwardDevPageOnly };

  return {
    plugins: [solid(), onlyTheSkin()],
    // Relative asset paths, so the build doesn't depend on where it's served from.
    base: "./",
    publicDir: "src/public",
    build: {
      outDir: "build/skin",
      // The oldest browsers Ritual has to run in: a Teclast tablet with WebView 91, which Decaid's docs mention, and the
      // oldest iPadOS that Decaid supports. This converts newer syntax for them, but doesn't add missing browser APIs.
      target: ["chrome91", "ios16.7"],
    },
    server: {
      port: DEV_PORT,
      // On another port the page would no longer be one of DEV_ORIGINS, so fail instead of moving.
      strictPort: true,
      proxy: {
        "/api": proxy,
        "/ws": { ...proxy, ws: true },
      },
    },
    // Serves the built skin for the end-to-end tests.
    preview: { port: 4173, strictPort: true },
    test: {
      environment: "jsdom",
      // Decaid sends local times, and with the computer in UTC, as it is on CI, a mistake with those wouldn't show.
      env: { TZ: "Australia/Adelaide" },
      // Only here to stop a test that hangs. How long a test takes depends on the computer, so it's never a reason to fail.
      testTimeout: 5 * 60_000,
      hookTimeout: 5 * 60_000,
      // The mock needs the real one. In a simulated browser, ws would load as a stub with no server.
      alias: { ws: join(import.meta.dirname, "node_modules/ws/wrapper.mjs") },
      setupFiles: ["test/setup.ts"],
      include: ["{src,scripts,test}/**/*.test.{ts,tsx}"],
      // Only shows what a test printed if it failed, such as a random fault's seed.
      silent: "passed-only",
      tags: [
        {
          name: "long",
          description: "Takes too long to run each time. `npm run test:long` runs these.",
          timeout: 10 * 60_000,
        },
      ],
    },
  };
});
