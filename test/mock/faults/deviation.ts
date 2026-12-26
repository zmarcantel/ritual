import { Ajv2019, type ValidateFunction } from "ajv/dist/2019.js";
import formats from "ajv-formats";
import type { Routes } from "../../../.decaid/routes.ts";
import type { Channels } from "../../../.decaid/websocket.ts";
import type { Recheck } from "./recheck.ts";
import type { Channel, Params, Route } from "../server/service.ts";

// Decaid doesn't always do what its specs say. The mock's services do, and each way that Decaid differs is a deviation.
// They're listed in deviations.ts, and they're on unless a test turns them off.

export type SpecDeviation = Reshaped | LocalTimes | Gap<Endpoint, never>;
type Endpoint = Route | Channel;

/** What we've told Decaid's developers about it. */
export type Report =
  | { readonly type: "unreported"; readonly summary: string }
  /** `issue` is its number in decentespresso/decaid. */
  | { readonly type: "reported"; readonly issue: number };
export const unreported = (summary: string): Report => ({ type: "unreported", summary });
export const reported = (issue: number): Report => ({ type: "reported", issue });

/** Decaid gives a message another shape than the spec does. */
interface Reshaped {
  readonly type: "reshaped";
  readonly report: Report;
  readonly recheck: Recheck;
  /** By route, and then by status. */
  readonly replies?: {
    readonly [R in Route]?: { readonly [S in StatusOf<R>]?: Shape<ReplyBody<R, S>, Params<R>> };
  };
  readonly pushes?: { readonly [C in Channel]?: Shape<Channels[C]["receive"], Params<C>> };
}
type StatusOf<R extends Route> = Routes[R]["reply"]["status"];
type ReplyBody<R extends Route, S> = Extract<Routes[R]["reply"], { status: S }>["body"];

interface Shape<Body, Names> {
  /** Turns what the spec says into what Decaid sends. `params` are the names in the path. */
  readonly change: (body: Body, params: Names) => unknown;
  /** The JSON Schema of what Decaid sends. Times in it are still as in the spec: `localTimes` comes after. */
  readonly schema: object;
}
export const reshaped = (deviation: Omit<Reshaped, "type">): Reshaped => ({ type: "reshaped", ...deviation });

/** Decaid gives `timestamp` as the tablet's local time, and doesn't say which time zone that is. */
interface LocalTimes {
  readonly type: "localTimes";
  readonly report: Report;
  readonly recheck: Recheck;
  readonly covers: readonly Endpoint[];
}
export const localTimes = (deviation: Omit<LocalTimes, "type">): LocalTimes => ({ type: "localTimes", ...deviation });

/**
 * Decaid sends something where the spec has nothing valid to say. A service sends it with `unspecified`. `Known` is what
 * only the service can tell, such as the message of an error.
 */
export interface Gap<E extends Endpoint, Known> {
  readonly type: "gap";
  readonly report: Report;
  readonly recheck: Recheck;
  readonly covers: readonly E[];
  readonly change: (known: Known) => unknown;
  readonly schema: object;
  /** For a request. */
  readonly status?: number;
  /** For a channel: whether Decaid closes it afterwards. */
  readonly thenClose?: boolean;
}
type Ending<E extends Endpoint> = [E] extends [Route]
  ? { readonly status: number; readonly thenClose?: never }
  : { readonly status?: never; readonly thenClose?: boolean };
export const gap = <const E extends Endpoint, Known = void>(
  deviation: Omit<Gap<E, Known>, "type" | "status" | "thenClose"> & Ending<E>,
): Gap<E, Known> => ({ type: "gap", ...deviation });

/**
 * What a service sends when the spec has nothing for it, much like an `Err` that says which error it is. It's a class so
 * that it can't be mistaken for a message: some channels can carry any object.
 */
export class Unspecified<E extends Endpoint = Endpoint> {
  readonly gap: Gap<Endpoint, never>;
  readonly known: unknown;
  /** Only there for the compiler, so that a gap can't be sent where it doesn't belong. Any will do as an `Unspecified<never>`. */
  declare readonly fits: (endpoint: E) => void;

  constructor(gap: Gap<Endpoint, never>, known: unknown) {
    this.gap = gap;
    this.known = known;
  }
}
export const unspecified = <E extends Endpoint, Known>(
  gap: Gap<E, Known>,
  ...[known]: [Known] extends [void] ? [] : [known: NoInfer<Known>]
): Unspecified<E> => new Unspecified(gap as unknown as Gap<Endpoint, never>, known);

/** A copy, so that whoever gets it can't change a service's state by accident. */
export function copyOf<Message extends { readonly unspecified?: Unspecified<never> | undefined }>(
  message: Message,
): Message {
  if (!message.unspecified) return structuredClone(message);
  // A gap has functions in it, which can't be copied, and needn't be.
  const { unspecified, ...rest } = message;
  const { gap, known } = unspecified;
  return { ...structuredClone(rest), unspecified: new Unspecified(gap, structuredClone(known)) } as unknown as Message;
}

/** What a service, or a fault, wants to send. */
interface Valid {
  readonly status?: number | undefined;
  readonly body?: unknown;
  readonly unspecified?: Unspecified<never> | undefined;
}
/** What Decaid sends for it. */
export interface Real {
  readonly status?: number | undefined;
  readonly body: unknown;
  readonly thenClose: boolean;
}

/** The deviations that are on. */
export class Deviations {
  readonly #active: ReadonlySet<SpecDeviation>;
  /** By channel, or by route and status. */
  readonly #shapes = new Map<string, Shape<never, never>>();
  readonly #localTimes = new Set<Endpoint>();
  /** Strict, so that a format or a keyword it doesn't know is an error, instead of never being checked. */
  readonly #ajv = new Ajv2019({ strict: true, strictNumbers: true, allErrors: true, allowUnionTypes: true });

  constructor(all: readonly SpecDeviation[], without: readonly SpecDeviation[]) {
    for (const deviation of without) if (!all.includes(deviation)) throw new Error("Can't turn off what isn't on.");
    this.#active = new Set(all.filter((deviation) => !without.includes(deviation)));
    formats.default(this.#ajv);

    for (const deviation of this.#active) {
      if (deviation.type === "gap") this.#validator(deviation.schema);
      else if (deviation.type === "localTimes") for (const each of deviation.covers) this.#localTimes.add(each);
      else {
        for (const [channel, shape] of Object.entries(deviation.pushes ?? {})) this.#reshape(channel, shape);
        for (const [route, statuses] of Object.entries(deviation.replies ?? {})) {
          for (const [status, shape] of Object.entries(statuses)) this.#reshape(`${route} ${status}`, shape);
        }
      }
    }
  }

  /** What Decaid sends when the spec says this. */
  toReal(endpoint: Endpoint, { status, body, unspecified }: Valid, params: object): Real {
    if (unspecified) {
      const { gap, known } = unspecified;
      if (!this.#active.has(gap)) throw new Error(`The spec has nothing for what ${endpoint} has to send here.`);
      const real = this.#checked(endpoint, gap.schema, gap.change(structuredClone(known) as never));
      return { status: gap.status, body: this.#withLocalTime(endpoint, real), thenClose: gap.thenClose ?? false };
    }
    const shape = this.#shapes.get(status === undefined ? endpoint : `${endpoint} ${status}`);
    const real = shape
      ? this.#checked(endpoint, shape.schema, shape.change(structuredClone(body) as never, params as never))
      : body;
    return { status, body: this.#withLocalTime(endpoint, real), thenClose: false };
  }

  /** Checks what a real Decaid sent: it's either as in the spec, which `checkSpec` checks, or one of the deviations. */
  checkReal(channel: Channel, body: unknown, checkSpec: (body: unknown) => void): void {
    const zoned = this.#localTimes.has(channel) ? withZone(body) : body;
    const schemas = [...this.#active].flatMap((deviation) =>
      deviation.type === "gap" && deviation.covers.includes(channel) ? [deviation.schema] : [],
    );
    const shape = this.#shapes.get(channel);
    if (shape) schemas.push(shape.schema);
    if (!schemas.some((schema) => this.#validator(schema)(zoned))) checkSpec(zoned);
  }

  #reshape(message: string, shape: Shape<never, never>): void {
    if (this.#shapes.has(message)) throw new Error(`Two deviations both reshape ${message}.`);
    this.#shapes.set(message, shape);
    this.#validator(shape.schema);
  }

  #checked(endpoint: Endpoint, schema: object, body: unknown): unknown {
    const check = this.#validator(schema);
    if (check(body)) return body;
    const problems = this.#ajv.errorsText(check.errors, { dataVar: "" });
    throw new Error(`What a deviation made for ${endpoint} doesn't match its own schema: ${problems}`);
  }

  /** ajv remembers what it has compiled, so asking again is cheap. */
  #validator(schema: object): ValidateFunction {
    return this.#ajv.compile(schema);
  }

  #withLocalTime(endpoint: Endpoint, body: unknown): unknown {
    if (!this.#localTimes.has(endpoint)) return body;
    if (typeof body !== "object" || body === null || !("timestamp" in body)) return body;
    return { ...body, timestamp: toLocal(String(body.timestamp)) };
  }
}

/** The opposite, but for the time itself: that it's written as a time is all that matters here. */
function withZone(body: unknown): unknown {
  if (typeof body !== "object" || body === null || !("timestamp" in body)) return body;
  const time = String(body.timestamp);
  return { ...body, timestamp: time.endsWith("Z") ? time : `${time}Z` };
}

/** The way Dart writes a local time: the same as in UTC, but without the Z. */
export function toLocal(time: string): string {
  const date = new Date(time);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, -1);
}
