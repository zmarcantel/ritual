import { join, relative } from "node:path";
import type { Plugin } from "vite";

const root = join(import.meta.dirname, "..");
const MOCK = join(root, "mock/");

/** Fails the build if the skin uses anything from `mock/`, even something that would have been left out as unused. */
export function neverShipMock(): Plugin {
  return {
    name: "never-ship-mock",
    apply: "build",
    buildEnd(error) {
      if (error) return;
      const shipped = [...this.getModuleIds()].filter((id) => id.startsWith(MOCK));
      if (shipped.length === 0) return;
      const list = shipped.map((id) => {
        const importers = this.getModuleInfo(id)?.importers.map((importer) => relative(root, importer)) ?? [];
        return `  ${relative(root, id)}, imported by ${importers.join(", ")}`;
      });
      this.error(`The mock must never ship, but the skin uses:\n${list.join("\n")}`);
    },
  };
}
