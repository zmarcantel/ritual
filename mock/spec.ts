import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Ajv, type ValidateFunction } from "ajv";
import formats from "ajv-formats";
import { parse } from "yaml";
import { correctRestSpec } from "../scripts/decaid/corrections.ts";
import type { AsyncApi } from "../scripts/decaid/generate.ts";
import type { Channel, Route } from "./service.ts";

const DECAID = join(import.meta.dirname, "../.decaid");

/** A path from a spec, such as `/api/v1/scales/{id}`, ready to compare with a real one. */
interface Path<Name> {
  readonly name: Name;
  readonly pattern: RegExp;
}
export interface Match<Name> {
  readonly name: Name;
  readonly params: Record<string, string>;
}

interface RestOperation {
  requestBody?: { required?: boolean; content: Record<string, object> };
  responses: Record<string, { content?: Record<string, object> }>;
}

/** Something was sent that the spec doesn't allow. */
export class SpecError extends Error {
  override name = "SpecError";
}

/** The pinned specs, for finding which route or channel a path is, and checking what's sent. */
export class Spec {
  // `strict: false` allows OpenAPI's extra keywords, but also NaN, which would be sent as null.
  readonly #ajv = new Ajv({ strict: false, strictNumbers: true, allErrors: true, validateSchema: false });
  readonly #operations = new Map<Route, RestOperation>();
  readonly #routes: Path<Route>[] = [];
  readonly #channels: (Path<Channel> & { readonly key: string })[] = [];
  readonly #websocket: AsyncApi;

  static async load(): Promise<Spec> {
    const read = async (name: string) => parse(await readFile(join(DECAID, name), "utf8"));
    return new Spec(correctRestSpec(await read("rest_v1.yml")), await read("websocket_v1.yml"));
  }

  private constructor(rest: object, websocket: AsyncApi) {
    formats.default(this.#ajv);
    this.#ajv.addSchema(toJsonSchema(rest) as object, "rest");
    this.#ajv.addSchema(toJsonSchema(websocket) as object, "websocket");
    this.#websocket = websocket;

    const { paths } = rest as { paths: Record<string, Record<string, RestOperation>> };
    for (const [path, operations] of Object.entries(paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        if (!("responses" in operation)) continue;
        // The generated Routes type is made from these same names.
        const name = `${method.toUpperCase()} ${path}` as Route;
        this.#operations.set(name, operation);
        this.#routes.push({ name, pattern: toPattern(name) });
      }
    }
    for (const [key, { address }] of Object.entries(websocket.channels)) {
      this.#channels.push({ name: address as Channel, key, pattern: toPattern(`/${address}`) });
    }
    // So that /shots/latest is preferred to /shots/{id}.
    const byParams = (a: Path<string>, b: Path<string>) => countParams(a.name) - countParams(b.name);
    this.#routes.sort(byParams);
    this.#channels.sort(byParams);
  }

  findRoute(method: string, path: string): Match<Route> | undefined {
    return find(this.#routes, `${method} ${path}`);
  }

  findChannel(path: string): Match<Channel> | undefined {
    return find(this.#channels, path);
  }

  checkRequest(route: Route, body: unknown): void {
    const specified = this.#operation(route).requestBody;
    if (body === undefined) {
      if (specified?.required) throw new SpecError(`${route} needs a body.`);
      return;
    }
    if (!specified?.content["application/json"]) throw new SpecError(`${route} doesn't take JSON.`);
    this.#check(`The body sent to ${route}`, body, "rest", [...pointerTo(route), "requestBody", ...JSON_SCHEMA]);
  }

  checkReply(route: Route, status: number, body: unknown): void {
    const { responses } = this.#operation(route);
    const documented = [String(status), "default"].find((key) => key in responses);
    if (!documented) throw new SpecError(`${route} never answers ${status}, according to the spec.`);

    const content = responses[documented]?.content;
    const what = `The ${status} answer to ${route}`;
    if (!content) {
      if (body !== undefined) throw new SpecError(`${what} has a body, but the spec has none.`);
      return;
    }
    if (!content["application/json"]) throw new SpecError(`${what} isn't JSON, which the mock can't send yet.`);
    this.#check(what, body, "rest", [...pointerTo(route), "responses", documented, ...JSON_SCHEMA]);
  }

  checkPush(channel: Channel, body: unknown): void {
    this.#checkMessage(channel, "receive", body);
  }

  checkCommand(channel: Channel, body: unknown): void {
    this.#checkMessage(channel, "send", body);
  }

  #checkMessage(channel: Channel, action: "send" | "receive", body: unknown): void {
    const key = this.#channels.find((each) => each.name === channel)?.key;
    const messages = Object.values(this.#websocket.operations)
      .filter((operation) => operation.action === action && lastPart(operation.channel.$ref) === key)
      .flatMap(
        (operation) =>
          operation.messages?.map((message) => lastPart(message.$ref)) ??
          Object.keys(this.#websocket.channels[key ?? ""]?.messages ?? {}),
      );
    if (!key || messages.length === 0) throw new SpecError(`Nothing can be sent to ${channel}.`);

    // A channel can carry several kinds of message. It's enough to be one of them.
    const problems: string[] = [];
    for (const message of messages) {
      const component = lastPart(this.#websocket.channels[key]?.messages[message]?.$ref ?? "");
      const check = this.#validator("websocket", ["components", "messages", component, "payload"]);
      if (check(body)) return;
      problems.push(`  as ${component}: ${this.#ajv.errorsText(check.errors, { dataVar: "" })}`);
    }
    throw new SpecError(
      `The message ${action === "send" ? "to" : "from"} ${channel} doesn't match the spec.\n${problems.join("\n")}`,
    );
  }

  #operation(route: Route): RestOperation {
    const operation = this.#operations.get(route);
    if (!operation) throw new SpecError(`The spec has no route ${route}.`);
    return operation;
  }

  #check(what: string, body: unknown, spec: string, pointer: string[]): void {
    const check = this.#validator(spec, pointer);
    if (check(body)) return;
    throw new SpecError(`${what} doesn't match the spec: ${this.#ajv.errorsText(check.errors, { dataVar: "" })}`);
  }

  /** ajv remembers what it has compiled, so asking again is cheap. */
  #validator(spec: string, pointer: string[]): ValidateFunction {
    const escaped = pointer.map((part) => encodeURIComponent(part.replaceAll("~", "~0").replaceAll("/", "~1")));
    const reference = `${spec}#/${escaped.join("/")}`;
    const validate = this.#ajv.getSchema(reference);
    if (!validate) throw new Error(`There's no schema at ${reference}.`);
    return validate;
  }
}

const JSON_SCHEMA = ["content", "application/json", "schema"];

function pointerTo(route: Route): string[] {
  const [method = "", path = ""] = route.split(" ");
  return ["paths", path, method.toLowerCase()];
}

function lastPart(reference: string): string {
  return reference.slice(reference.lastIndexOf("/") + 1);
}

function countParams(path: string): number {
  return path.split("{").length - 1;
}

function toPattern(path: string): RegExp {
  const escaped = path.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped.replace(/\{(\w+)\}/g, "(?<$1>[^/]+)")}$`);
}

function find<Name>(paths: readonly Path<Name>[], path: string): Match<Name> | undefined {
  for (const { name, pattern } of paths) {
    const match = pattern.exec(path);
    if (!match) continue;
    const params = Object.entries(match.groups ?? {}).map(([key, text]) => [key, decodeURIComponent(text)]);
    return { name, params: Object.fromEntries(params) };
  }
  return undefined;
}

/** The specs write some things in OpenAPI 3.0's way, which JSON Schema, and so ajv, doesn't know. */
function toJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toJsonSchema);
  if (typeof node !== "object" || node === null) return node;

  const converted = Object.fromEntries(Object.entries(node).map(([key, child]) => [key, toJsonSchema(child)]));
  for (const [limit, exclusive] of [
    ["minimum", "exclusiveMinimum"],
    ["maximum", "exclusiveMaximum"],
  ] as const) {
    if (typeof converted[exclusive] !== "boolean") continue;
    if (converted[exclusive]) {
      converted[exclusive] = converted[limit];
      delete converted[limit];
    } else delete converted[exclusive];
  }
  if (converted.nullable !== true) return converted;
  delete converted.nullable;
  return { anyOf: [converted, { type: "null" }] };
}
