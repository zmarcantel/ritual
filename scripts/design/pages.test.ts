import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { screens, type Screen } from "./screens.ts";

const GUIDE = join(import.meta.dirname, "../../guide");
const ROUTES = join(GUIDE, "src/routes");

const pages = readdirSync(ROUTES, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => ({
    file,
    text: readFileSync(join(ROUTES, file), "utf8").replaceAll(/```[\s\S]*?```|`[^`\n]*`/g, ""),
  }));

interface Shown {
  file: string;
  name: string;
  marks: string[];
  alt: string;
}

const shown: Shown[] = pages.flatMap(({ file, text }) =>
  [...text.matchAll(/<Screen\s([^>]*?)(?:\/>|>([\s\S]*?)<\/Screen>)/g)].map(([, attributes = "", inside = ""]) => ({
    file,
    name: /name="([^"]*)"/.exec(attributes)?.[1] ?? "",
    alt: /alt="([^"]*)"/.exec(attributes)?.[1] ?? "",
    marks: [...inside.matchAll(/<Mark at="([^"]*)"/g)].map(([, mark = ""]) => mark),
  })),
);

const all: Record<string, Screen> = screens;

// The guide builds without a word when a page can't be made, so this is what notices.
describe("the design guide", () => {
  it.each(shown)("$file shows $name, and explains its marks in order", ({ name, marks, alt }) => {
    expect(Object.keys(all)).toContain(name);
    // For who can't see the picture.
    expect(alt).not.toBe("");
    // One that's shown again on another page can go without its marks.
    const wanted = marks.length > 0 ? Object.keys(all[name]?.marks ?? {}) : [];
    expect(marks).toEqual(wanted);
  });

  it("shows every picture, and explains every mark", () => {
    const missing = Object.entries(all).filter(
      ([name, screen]) => !shown.some((one) => one.name === name && (!screen.marks || one.marks.length > 0)),
    );
    expect(missing.map(([name]) => name)).toEqual([]);
  });

  it("has a picture of every screen, in dark and in light, and none that's left over", () => {
    const files = readdirSync(join(GUIDE, "public/pictures")).toSorted();
    const wanted = Object.keys(all).flatMap((name) => [`${name}-dark.webp`, `${name}-light.webp`]);
    expect(files).toEqual(wanted.toSorted());
  });

  it("only links to pages and headings that exist", () => {
    const broken = pages.flatMap(({ file, text }) =>
      [...text.matchAll(/\]\((\/[^)\s#]*)(?:#([^)\s]+))?\)/g)]
        .filter(([, page = "", heading]) => !leadsSomewhere(page, heading))
        .map(([link]) => `${file}: ${link}`),
    );
    expect(broken).toEqual([]);
  });
});

function leadsSomewhere(page: string, heading: string | undefined): boolean {
  const path = page === "/" ? "index" : page.slice(1);
  const file = [join(ROUTES, `${path}.mdx`), join(ROUTES, path, "index.mdx")].find((candidate) =>
    existsSync(candidate),
  );
  if (file === undefined) return false;
  if (heading === undefined) return true;
  const headings = [...readFileSync(file, "utf8").matchAll(/^#+ (.+)$/gm)].map(([, title = ""]) => slug(title));
  return headings.includes(heading);
}

/** A heading's address, as the guide makes it. */
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/^\d+\.\s*/, "")
    .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replaceAll(/\s/g, "-");
