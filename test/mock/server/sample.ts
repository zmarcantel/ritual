/** A JSON Schema, as far as Decaid's specs go. */
export interface Schema {
  readonly $ref?: string;
  readonly example?: unknown;
  readonly default?: unknown;
  readonly enum?: readonly unknown[];
  readonly allOf?: readonly Schema[];
  readonly anyOf?: readonly Schema[];
  readonly oneOf?: readonly Schema[];
  readonly type?: string | readonly string[];
  readonly format?: string;
  readonly pattern?: string;
  readonly maxProperties?: number;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly items?: Schema;
  readonly minimum?: number;
  readonly exclusiveMinimum?: number;
}

const TEXTS: Readonly<Record<string, string>> = {
  "date-time": "2026-01-01T08:00:00.000Z",
  date: "2026-01-01",
  uuid: "00000000-0000-4000-8000-000000000000",
  uri: "http://example.com/",
  email: "someone@example.com",
};

/** For a pattern: Decaid has them for a Bluetooth service and for a sha256. */
const PATTERNED = ["text", "0000", "0".repeat(64)];

function textFor({ format = "", pattern }: Schema): string {
  if (pattern === undefined) return TEXTS[format] ?? "text";
  const found = PATTERNED.find((text) => new RegExp(pattern).test(text));
  if (found === undefined) throw new Error(`Nothing in PATTERNED fits ${pattern}. Add something that does.`);
  return found;
}

/**
 * Makes something that fits a schema: the spec's own example where there is one, and otherwise the simplest thing. It's
 * the same each time. Every field is there, except where that would never end, because an object contains its own kind.
 */
export function sample(schema: Schema, resolve: (reference: string) => Schema): unknown {
  return make(schema, []);

  /** `inside` is what we're in the middle of making. */
  function make(part: Schema, inside: readonly string[]): unknown {
    const { $ref } = part;
    if ($ref !== undefined) return inside.includes($ref) ? undefined : make(resolve($ref), [...inside, $ref]);
    const given = [part.example, part.default, part.enum?.[0]].find((value) => value !== undefined);
    if (given !== undefined) return structuredClone(given);

    if (part.allOf) return Object.assign({}, ...part.allOf.map((each) => make(each, inside)));
    const [first] = part.oneOf ?? part.anyOf ?? [];
    if (first) return make(first, inside);

    const type = Array.isArray(part.type) ? (part.type[0] as string) : part.type;
    switch (type) {
      case "string":
        return textFor(part);
      case "integer":
      case "number":
        return part.minimum ?? (part.exclusiveMinimum ?? -1) + 1;
      case "boolean":
        return false;
      case "null":
        return null;
      case "array": {
        const item = part.items && make(part.items, inside);
        return item === undefined ? [] : [item];
      }
      default: {
        const fields = Object.entries(part.properties ?? {}).map(([name, field]) => [name, make(field, inside)]);
        return Object.fromEntries(fields.filter(([, value]) => value !== undefined).slice(0, part.maxProperties));
      }
    }
  }
}
