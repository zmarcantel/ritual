import { join } from "node:path";
import solid from "@solidjs/vite-plugin";
import { loadEnv, type ProxyOptions } from "vite";
import { defineConfig } from "vitest/config";
import { OLDEST_BROWSERS } from "./scripts/oldest-browsers.ts";
import { onlyTheSkin } from "./scripts/only-the-skin.ts";

const DEV_PORT = 5173;

/**
 * Passes the dev page's requests on to Decaid, and nobody else's.
 *
 * Decaid refuses requests from origins it doesn't serve, so the dev page's `Origin` is removed. Doing that for any
 * origin would let every website open in the same browser control the machine through this proxy, so others are
 * dropped. `Referer` and `Sec-Fetch-*` must go through unchanged: Decaid uses them to refuse cross-site requests that
 * carry no `Origin`.
 */
function forwardOnlyFrom(devOrigins: ReadonlySet<string>): ProxyOptions["configure"] {
  const isForeign = (origin: string | undefined) => origin !== undefined && !devOrigins.has(origin);
  return (proxy) => {
    proxy.on("proxyReq", (proxyRequest, request) => {
      if (isForeign(request.headers.origin)) proxyRequest.destroy();
      else proxyRequest.removeHeader("origin");
    });
    proxy.on("proxyReqWs", (proxyRequest, request) => {
      if (isForeign(request.headers.origin)) proxyRequest.destroy();
      else proxyRequest.removeHeader("origin");
    });
  };
}

export default defineConfig(({ mode }) => {
  // From the shell, or from .env.local.
  const env = loadEnv(mode, import.meta.dirname, ["DECAID_", "DEV_"]);
  const decaid = env.DECAID_URL ?? "http://localhost:8080";
  // Another address that the dev page is opened at, such as through Tailscale on a phone.
  const devOrigin = env.DEV_ORIGIN ? new URL(env.DEV_ORIGIN) : undefined;
  const devOrigins = new Set([`http://localhost:${DEV_PORT}`, `http://127.0.0.1:${DEV_PORT}`]);
  if (devOrigin) devOrigins.add(devOrigin.origin);
  const proxy: ProxyOptions = { target: decaid, changeOrigin: true, configure: forwardOnlyFrom(devOrigins) };

  return {
    plugins: [solid(), onlyTheSkin()],
    // Relative asset paths, so the build doesn't depend on where it's served from.
    base: "./",
    publicDir: "src/public",
    build: {
      outDir: "build/skin",
      target: OLDEST_BROWSERS,
      // Those of the packages that are in the skin, which they ask for.
      license: { fileName: "packages-LICENSE.md" },
      rolldownOptions: { input: ["index.html", "phone.html"].map((page) => join(import.meta.dirname, page)) },
    },
    server: {
      port: DEV_PORT,
      // On another port the page would no longer be one of `devOrigins`, so fail instead of moving.
      strictPort: true,
      allowedHosts: devOrigin ? [devOrigin.hostname] : [],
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
      include: ["{src,scripts,test,showcase}/**/*.test.{ts,tsx}"],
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
