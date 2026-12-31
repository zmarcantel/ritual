import { join, relative } from "node:path";
import { normalizePath, type Plugin } from "vite";

const root = join(import.meta.dirname, "..");
/** Ritual, and what a phone opens. */
const PAGES = ["index.html", "phone.html"].map((page) => normalizePath(join(root, page)));
/** What Vite puts in the place of a part of Node that a package only uses outside of a browser. It's empty. */
const EMPTY = "__vite-browser-external";
/** The skin's own code, the types made from Decaid's API, and installed packages. */
const FOLDERS = ["src", ".decaid", "node_modules"].map((folder) => normalizePath(join(root, folder, "/")));

/**
 * Fails the build if the skin uses a file from anywhere else, such as the mock Decaid, even one that would have been left
 * out as unused. It lists what's allowed instead of what isn't, so that a folder that's moved or added is refused too.
 */
export function onlyTheSkin(): Plugin {
  return {
    name: "only-the-skin",
    apply: "build",
    buildEnd(error) {
      if (error) return;
      const foreign = [...this.getModuleIds()].filter((id) => !belongs(id));
      if (foreign.length === 0) return;
      const list = foreign.map((id) => {
        const importers = this.getModuleInfo(id)?.importers.map((importer) => relative(root, importer)) ?? [];
        return `  ${relative(root, id)}, imported by ${importers.join(", ")}`;
      });
      this.error(`These aren't part of the skin, and must never ship:\n${list.join("\n")}`);
    },
  };
}

function belongs(id: string): boolean {
  // Vite and its plugins start the names of what they add themselves with this. Those aren't files.
  if (id.startsWith("\0") || id === EMPTY) return true;
  return PAGES.includes(id) || FOLDERS.some((folder) => id.startsWith(folder));
}
