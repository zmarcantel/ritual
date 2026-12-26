// What's different between two versions of Decaid's specs, for a person to read.

import type { AsyncApi } from "./generate.ts";

type Node = Readonly<Record<string, unknown>>;
export interface Specs {
  readonly rest: Node;
  readonly websocket: Node;
}

interface Change {
  readonly name: string;
  /** What exactly, for something that was there before too. */
  readonly details: readonly string[];
}
interface Changes {
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly changed: readonly Change[];
}

/** Markdown, with a section for each part of the API that changed. `isUsed` says whether Ritual uses a route or channel. */
export function describeApiChanges(before: Specs, after: Specs, isUsed: (name: string) => boolean): string {
  const sections = [
    section("Routes", compare(routesOf(before.rest), routesOf(after.rest)), isUsed),
    section("What requests send and get", compare(schemasOf(before.rest), schemasOf(after.rest))),
    section("Channels", compare(channelsOf(before.websocket), channelsOf(after.websocket)), isUsed),
    section("What channels carry", compare(schemasOf(before.websocket), schemasOf(after.websocket))),
  ].filter((text) => text !== "");
  return sections.join("\n\n") || "The API is the same, but perhaps for how it's described.";
}

/** So that a big release still fits in a pull request. */
const MOST = 60;

function section(
  title: string,
  { added, removed, changed }: Changes,
  isUsed: (name: string) => boolean = () => false,
): string {
  const line = (what: string, name: string, details: readonly string[] = []) =>
    `- ${what} \`${name}\`${details.length > 0 ? `: ${details.join(", ")}` : ""}${isUsed(name) ? " **(Ritual uses this)**" : ""}`;
  const lines = [
    ...removed.map((name) => line("Removed", name)),
    ...changed.map(({ name, details }) => line("Changed", name, details)),
    ...added.map((name) => line("Added", name)),
  ];
  if (lines.length === 0) return "";
  const rest = lines.length > MOST ? [`- And ${lines.length - MOST} more`] : [];
  return [`### ${title}`, "", ...lines.slice(0, MOST), ...rest].join("\n");
}

function compare(before: ReadonlyMap<string, Node>, after: ReadonlyMap<string, Node>): Changes {
  return {
    added: [...after.keys()].filter((name) => !before.has(name)),
    removed: [...before.keys()].filter((name) => !after.has(name)),
    changed: [...after].flatMap(([name, node]) => {
      const old = before.get(name);
      return old && !isSame(old, node) ? [{ name, details: detailsOf(old, node) }] : [];
    }),
  };
}

/** The fields of an object, or the parts of anything else. */
function detailsOf(before: Node, after: Node): string[] {
  const areFields = isNode(before.properties) && isNode(after.properties);
  const [old, now] = areFields ? [before.properties as Node, after.properties as Node] : [before, after];
  const names = [...new Set([...Object.keys(old), ...Object.keys(now)])].filter(
    (name) => (areFields || !WORDS.has(name)) && !isSame(old[name], now[name]),
  );
  const details = names.flatMap((name) => {
    const [values, newValues] = [old[name], now[name]];
    if (!areFields && name === "enum" && Array.isArray(values) && Array.isArray(newValues)) {
      const added = newValues.filter((value) => !values.includes(value)).map((value) => `added \`${value}\``);
      const removed = values.filter((value) => !newValues.includes(value)).map((value) => `removed \`${value}\``);
      return [...removed, ...added];
    }
    if (!(name in old)) return `added \`${name}\``;
    return name in now ? `changed \`${name}\`` : `removed \`${name}\``;
  });
  // Something else about the object, such as which fields it has to have.
  return details.length > 0 || !areFields
    ? details
    : detailsOf({ ...before, properties: 0 }, { ...after, properties: 0 });
}

const routesOf = ({ paths }: Node) =>
  new Map(
    Object.entries((paths ?? {}) as Record<string, Node>).flatMap(([path, operations]) =>
      Object.entries(operations)
        .filter((entry): entry is [string, Node] => isNode(entry[1]) && "responses" in entry[1])
        .map(([method, operation]): [string, Node] => [`${method.toUpperCase()} ${path}`, operation]),
    ),
  );
const schemasOf = ({ components }: Node) =>
  new Map(Object.entries(((components as Node | undefined)?.schemas ?? {}) as Record<string, Node>));
const channelsOf = ({ channels, operations }: Node) =>
  new Map(
    Object.entries((channels ?? {}) as AsyncApi["channels"]).map(([key, { address, messages }]): [string, Node] => {
      const actions = Object.values((operations ?? {}) as AsyncApi["operations"])
        .filter(({ channel }) => channel.$ref === `#/channels/${key}`)
        .map(({ action, messages: carried }) => ({ action, carried }));
      return [address, { messages, actions }];
    }),
  );

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether they mean the same: how something is described isn't a change to the API. */
const isSame = (a: unknown, b: unknown) => JSON.stringify(meaning(a)) === JSON.stringify(meaning(b));

const WORDS: ReadonlySet<string> = new Set(["description", "summary", "example", "examples", "tags"]);
function meaning(value: unknown, isMap = false): unknown {
  if (Array.isArray(value)) return value.map((each) => meaning(each));
  if (!isNode(value)) return value;
  return (
    Object.keys(value)
      // In `properties` the keys are names, and a field can be called `description`.
      .filter((key) => isMap || !WORDS.has(key))
      .toSorted()
      .map((key) => [key, meaning(value[key], !isMap && key === "properties")])
  );
}
