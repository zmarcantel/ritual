import { join } from "node:path";
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";
import { OLDEST_BROWSERS } from "../scripts/oldest-browsers.ts";

/** Every component on one page. It has a build of its own, so that nothing of it can end up in the skin. */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [solid()],
  publicDir: false,
  build: {
    outDir: join(import.meta.dirname, "../build/showcase"),
    emptyOutDir: true,
    target: OLDEST_BROWSERS,
  },
  server: { port: 5175, strictPort: true },
  preview: { port: 4174, strictPort: true },
});
