import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Ajv2019, type ErrorObject, type ValidateFunction } from "ajv/dist/2019.js";
import formats from "ajv-formats";
import { parse } from "yaml";
import { correctRestSpec } from "../../../scripts/decaid/corrections.ts";
import type { AsyncApi } from "../../../scripts/decaid/generate.ts";
import { sample, type Schema } from "./sample.ts";
import type { Channel, Route } from "./service.ts";

const DECAID = join(import.meta.dirname, "../../../.decaid");

/** A path from a spec, such as `/api/v1/scales/{id}`, ready to compare with a real one. */
interface Path<Name> {
  readonly name: Name;
  readonly pattern: RegExp;
}
export interface Match<Name> {
  readonly name: Name;
  readonly params: Record<string, string>;
}

interface Parameter {
  in: "path" | "query" | "header" | "cookie";
  name: string;
  required?: boolean;
  schema: Schema;
}
/** What a body is, by its type, such as `application/json`. */
type Content = Record<string, { schema: Schema }>;
interface RestOperation {
  parameters?: Parameter[];
  requestBody?: { required?: boolean; content: Content };
  responses: Record<string, { content?: Content }>;
}

/** A body made from the spec. `body` is undefined when there's none, and only JSON is an object. */
interface Sample {
  readonly type: string | undefined;
  readonly body: unknown;
}

/** Something was sent that the spec doesn't allow. */
export class SpecError extends Error {
  override name = "SpecError";
}

/** The pinned specs, for finding which route or channel a path is, and checking what's sent. */
export class Spec {
  // `strict: false` allows OpenAPI's extra keywords, but also NaN, which would be sent as null.
  readonly #ajv = new Ajv2019({ strict: false, strictNumbers: true, allErrors: true, validateSchema: false });
  /** For what's in an address, which is all text: this turns "20" into 20 where the spec wants a number. */
  readonly #textAjv = new Ajv2019({ strict: false, allErrors: true, validateSchema: false, coerceTypes: true });
  readonly #textChecks = new Map<string, ValidateFunction>();
  readonly #operations = new Map<Route, RestOperation>();
  readonly #routes: Path<Route>[] = [];
  readonly #channels: (Path<Channel> & { readonly key: string })[] = [];
  readonly #websocket: AsyncApi;
  readonly #documents: { readonly rest: object; readonly websocket: object };

  static async load(): Promise<Spec> {
    const read = async (name: string) => parse(await readFile(join(DECAID, name), "utf8"));
    return new Spec(correctRestSpec(await read("rest_v1.yml")), await read("websocket_v1.yml"));
  }

  private constructor(rest: object, websocket: AsyncApi) {
    formats.default(this.#ajv);
    formats.default(this.#textAjv);
    this.#documents = {
      rest: refuseUnlisted(toJsonSchema(rest) as object),
      websocket: refuseUnlisted(toJsonSchema(websocket) as object),
    };
    this.#ajv.addSchema(this.#documents.rest, "rest");
    this.#ajv.addSchema(this.#documents.websocket, "websocket");
    this.#textAjv.addSchema(toJsonSchema(rest) as object, "rest");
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

  /** Every one that there is. */
  get routes(): Route[] {
    return this.#routes.map(({ name }) => name);
  }
  get channels(): Channel[] {
    return this.#channels.map(({ name }) => name);
  }

  findRoute(method: string, path: string): Match<Route> | undefined {
    return find(this.#routes, `${method} ${path}`);
  }

  findChannel(path: string): Match<Channel> | undefined {
    return find(this.#channels, path);
  }

  /** Checks the names in the path, such as the state in `/machine/state/{newState}`. */
  checkParams(route: Route, params: Record<string, string>): void {
    this.#checkText(`The path of ${route}`, route, "path", { ...params });
  }

  /** Checks the query, and returns it with each value as the type the spec gives it. */
  readQuery(route: Route, search: URLSearchParams): object | undefined {
    const parameters = this.#operation(route).parameters?.filter((parameter) => parameter.in === "query") ?? [];
    const query: Record<string, unknown> = {};
    for (const name of new Set(search.keys())) {
      const values = search.getAll(name);
      const isList = parameters.find((parameter) => parameter.name === name)?.schema.type === "array";
      query[name] = isList || values.length > 1 ? values : values[0];
    }
    this.#checkText(`The query of ${route}`, route, "query", query);
    return parameters.length > 0 ? query : undefined;
  }

  /** Whether the route takes something that isn't JSON, such as a file. There's no checking that. */
  takesFile(route: Route, type: string | undefined): boolean {
    const { content = {} } = this.#operation(route).requestBody ?? {};
    return type !== undefined && type !== JSON_TYPE && type in content;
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
      // Only a plugin's own answers are a `default` without a shape, because each plugin defines them.
      if (body !== undefined && documented !== "default") {
        throw new SpecError(`${what} has a body, but the spec has none.`);
      }
      return;
    }
    if (!content["application/json"]) throw new SpecError(`${what} isn't JSON, which the mock can't send yet.`);
    this.#check(what, body, "rest", [...pointerTo(route), "responses", documented, ...JSON_SCHEMA]);
  }

  /** No channel in the spec takes a query. */
  checkChannelQuery(channel: Channel, search: URLSearchParams): void {
    const names = [...new Set(search.keys())];
    if (names.length === 0) return;
    throw new SpecError(`The query of ${channel} has ${names.join(" and ")}, which isn't in the spec.`);
  }

  checkPush(channel: Channel, body: unknown): void {
    this.#checkMessage(channel, "receive", body);
  }

  checkCommand(channel: Channel, body: unknown): void {
    this.#checkMessage(channel, "send", body);
  }

  /** A request that the spec allows, to try the route with. */
  sampleRequest(route: Route): Sample & { readonly path: string } {
    const { parameters = [], requestBody } = this.#operation(route);
    const path = parameters
      .filter((parameter) => parameter.in === "path")
      .reduce(
        (filled, { name, schema }) =>
          filled.replace(`{${name}}`, encodeURIComponent(String(this.#sample("rest", schema)))),
        route.slice(route.indexOf(" ") + 1),
      );
    return { path, ...this.#sampleContent(requestBody?.content, [...pointerTo(route), "requestBody"]) };
  }

  /** An answer that the spec allows. It's a success, if the route has one. */
  sampleReply(route: Route): Sample & { readonly status: number } {
    const statuses = Object.keys(this.#operation(route).responses);
    // Decaid lists what's wrong with a request before what's wrong with itself, so the last one always applies.
    const documented =
      statuses.find((status) => status.startsWith("2")) ?? statuses.find((s) => s === "default") ?? statuses.at(-1);
    if (!documented) throw new SpecError(`${route} has no answers.`);
    const { content } = this.#operation(route).responses[documented] ?? {};
    return {
      status: documented === "default" ? 200 : Number(documented),
      ...this.#sampleContent(content, [...pointerTo(route), "responses", documented]),
    };
  }

  /** A message that the channel can carry. */
  samplePush(channel: Channel): unknown {
    const [first] = this.#componentsOf(channel, "receive");
    if (!first) throw new SpecError(`Nothing comes from ${channel}.`);
    return this.#sample("websocket", { $ref: `#/components/messages/${first}/payload` });
  }

  #sampleContent(content: Content | undefined, pointer: string[]): Sample {
    const types = Object.keys(content ?? {});
    const type = types.find((each) => each === JSON_TYPE) ?? types[0];
    if (type === undefined) return { type, body: undefined };
    // Looked up in the converted document, which is what it's checked against.
    const body = this.#sample("rest", {
      $ref: `#/${[...pointer, "content", type, "schema"].map(escapePart).join("/")}`,
    });
    if (type === JSON_TYPE) return { type, body };
    if (type === LINES_TYPE) {
      this.#check(`A line of ${type}`, body, "rest", [...pointer, "content", type, "schema"]);
      return { type, body: `${JSON.stringify(body)}\n` };
    }
    // A file. The spec doesn't say more about those, so it's an empty one.
    return { type, body: type === "application/zip" ? EMPTY_ZIP : "" };
  }

  #sample(document: "rest" | "websocket", schema: Schema): unknown {
    return sample(schema, (reference) => lookUp(this.#documents[document], reference));
  }

  /** The kinds of message that a channel can carry. */
  #componentsOf(channel: Channel, action: "send" | "receive"): string[] {
    const key = this.#channels.find((each) => each.name === channel)?.key ?? "";
    const { messages = {} } = this.#websocket.channels[key] ?? {};
    return Object.values(this.#websocket.operations)
      .filter((operation) => operation.action === action && lastPart(operation.channel.$ref) === key)
      .flatMap((operation) => operation.messages?.map((message) => lastPart(message.$ref)) ?? Object.keys(messages))
      .map((message) => lastPart(messages[message]?.$ref ?? ""));
  }

  #checkMessage(channel: Channel, action: "send" | "receive", body: unknown): void {
    const components = this.#componentsOf(channel, action);
    if (components.length === 0) throw new SpecError(`Nothing can be sent to ${channel}.`);

    // A channel can carry several kinds of message. It's enough to be one of them.
    const problems: string[] = [];
    for (const component of components) {
      const check = this.#validator("websocket", ["components", "messages", component, "payload"]);
      if (check(body)) return;
      problems.push(`  as ${component}: ${describe(check.errors)}`);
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
    throw new SpecError(`${what} doesn't match the spec: ${describe(check.errors)}`);
  }

  /** Checks `values`, which it changes from text to the types in the spec. */
  #checkText(what: string, route: Route, where: Parameter["in"], values: Record<string, unknown>): void {
    const key = `${where} ${route}`;
    let check = this.#textChecks.get(key);
    if (!check) {
      const parameters = (this.#operation(route).parameters ?? [])
        .map(({ in: place, name, required = false }, index) => {
          const $ref = referTo("rest", [...pointerTo(route), "parameters", String(index), "schema"]);
          return { place, name, required, schema: { $ref } };
        })
        .filter(({ place }) => place === where);
      check = this.#textAjv.compile({
        type: "object",
        properties: Object.fromEntries(parameters.map(({ name, schema }) => [name, schema])),
        required: parameters.filter(({ required }) => required).map(({ name }) => name),
        additionalProperties: false,
      });
      this.#textChecks.set(key, check);
    }
    if (!check(values)) throw new SpecError(`${what} doesn't match the spec: ${describe(check.errors)}`);
  }

  /** ajv remembers what it has compiled, so asking again is cheap. */
  #validator(spec: string, pointer: string[]): ValidateFunction {
    const reference = referTo(spec, pointer);
    const validate = this.#ajv.getSchema(reference);
    if (!validate) throw new Error(`There's no schema at ${reference}.`);
    return validate;
  }
}

const JSON_TYPE = "application/json";
const JSON_SCHEMA = ["content", JSON_TYPE, "schema"];
/** JSON with an object on each line, which Decaid sends one at a time. */
const LINES_TYPE = "application/x-ndjson";
/** A zip file with nothing in it is only the end of one. */
const EMPTY_ZIP = Buffer.from([0x50, 0x4b, 5, 6, ...Array<number>(18).fill(0)]);

function referTo(spec: string, pointer: string[]): string {
  return `${spec}#/${pointer.map((part) => encodeURIComponent(escapePart(part))).join("/")}`;
}

const escapePart = (part: string): string => part.replaceAll("~", "~0").replaceAll("/", "~1");

/** What a reference such as `#/components/schemas/Bean` is to. */
function lookUp(document: object, reference: string): Schema {
  const parts = reference.replace(/^#\//, "").split("/");
  const found = parts.reduce<unknown>(
    (node, part) => (node as Record<string, unknown> | undefined)?.[part.replaceAll("~1", "/").replaceAll("~0", "~")],
    document,
  );
  if (!isObject(found)) throw new Error(`There's no schema at ${reference}.`);
  return found;
}

/** ajv's own text says that there's an unknown field, but not which. */
function describe(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? [])
    .map(({ instancePath, message, params }) => {
      const unlisted = (params.unevaluatedProperty ?? params.additionalProperty) as string | undefined;
      return `${instancePath} ${unlisted === undefined ? message : `has ${unlisted}, which isn't in the spec`}`.trim();
    })
    .join(", ");
}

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

type Node = Record<string, unknown>;

/**
 * Makes every object that lists its fields refuse any others, so that a misspelled field is noticed. The specs hardly ever
 * say this themselves. An object that lists none, such as a plugin's own settings, can still hold anything.
 *
 * It changes the document it's given. Where a schema is made of several others, only the whole refuses fields: each part
 * would refuse the other parts' fields.
 */
function refuseUnlisted(document: object): object {
  const partsOf = (schema: Node): Node[] => [
    ...(typeof schema.$ref === "string" ? [lookUp(document, schema.$ref) as Node] : []),
    ...["allOf", "anyOf", "oneOf"].flatMap((key) => (Array.isArray(schema[key]) ? schema[key].filter(isObject) : [])),
  ];
  const listsFields = (schema: Node): boolean => isObject(schema.properties) || partsOf(schema).some(listsFields);
  const close = (schema: unknown) => {
    if (isObject(schema) && listsFields(schema)) schema.unevaluatedProperties = false;
  };

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!isObject(node)) return;
    // Everywhere a whole schema is used, in either kind of spec.
    if (isObject(node.properties)) Object.values(node.properties).forEach(close);
    for (const key of ["items", "additionalProperties", "schema", "payload"]) close(node[key]);
    Object.values(node).forEach(visit);
  };
  visit(document);
  return document;
}

function isObject(node: unknown): node is Node {
  return typeof node === "object" && node !== null && !Array.isArray(node);
}
