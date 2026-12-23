import solid from "@solidjs/vite-plugin";
import { loadEnv, type ProxyOptions } from "vite";
import { defineConfig } from "vitest/config";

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
    plugins: [solid()],
    // Relative asset paths, so the build doesn't depend on where it's served from.
    base: "./",
    build: {
      // Tablets can have an old Android WebView (Decaid's docs mention version 91). This converts newer syntax for it,
      // but doesn't add missing browser APIs.
      target: "chrome91",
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
    test: {
      environment: "jsdom",
      setupFiles: ["src/test-setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
    },
  };
});
