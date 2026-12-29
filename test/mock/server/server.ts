import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { VirtualClock } from "./clock.ts";
import { Deviations, Unspecified, type Real, type SpecDeviation } from "../faults/deviation.ts";
import { DEVIATIONS } from "../faults/deviations.ts";
import { applyFaults, type Connection, type Fault } from "../faults/fault.ts";
import { answer, send, unreachable, type Broken, type Tampered } from "../faults/outcome.ts";
import type { Recording } from "../recording.ts";
import type { Channel, Publish, Push, Reply, Request, Route, Service } from "./service.ts";
import { Spec } from "./spec.ts";
import { toText } from "./text.ts";
import { millis, type Millis } from "./units.ts";

interface Options {
  /** The default, 0, picks a free one. */
  readonly port?: number;
  /** The ways in which Decaid differs from its specs. By default, all that we know of. */
  readonly deviations?: readonly SpecDeviation[];
  /** Those to leave out, to see how Ritual does with a Decaid that follows its specs. */
  readonly without?: readonly SpecDeviation[];
  /**
   * Whether to answer what no service covers with an example from the spec. Otherwise that's an error, so that Ritual can't
   * come to rely on something that isn't simulated.
   */
  readonly stubs?: boolean;
  /**
   * Where the skin that it serves is, such as `http://192.0.2.1:24800`. With this, it's as strict as Decaid about which
   * pages may use it. Without, any may, but a browser only lets a page from the same port read the answers.
   */
  readonly skinOrigin?: string;
}

/** A service in the mock, for giving it faults. */
export interface Added<S, R extends Route, C extends Channel> {
  readonly service: S;
  /**
   * Adds a fault, after any that are already there, and returns a function that removes it. Removing it doesn't repair
   * what it changed in the service's state.
   */
  use(makeFault: (service: S) => Fault<R, C>): () => void;
}

/** A service, whatever its routes and channels are, and its faults. */
interface Attached {
  readonly service: Service;
  readonly faults: Set<Fault>;
  readonly listeners: Set<Listener>;
}
/** A recording that's being replayed. */
interface Replay {
  readonly listeners: Set<Listener>;
  /** The last message on each channel that's in it, or `undefined` before the first. */
  readonly last: Map<Channel, string | undefined>;
}
/** How a message is sent: perhaps late, or more than once. */
interface Sending {
  readonly delay?: Millis | undefined;
  readonly copies?: number | undefined;
}
interface Listener {
  readonly socket: WebSocket;
  readonly channel: Channel;
  readonly params: Record<string, string>;
}

/**
 * A Decaid with no machine, for tests and for working without one.
 *
 * It starts empty: `add` gives it services, such as a machine. It checks everything it sends and receives against the
 * pinned specs. If a request is wrong, or the answer to it, it closes the connection rather than answer, because an
 * answer would look like Decaid's. The next `advance` or `close` then throws the error, which fails the test. What goes
 * wrong while `advance` moves the clock is thrown there and then.
 */
export class MockDecaid {
  readonly clock = new VirtualClock((now) => this.#tick(now));
  /** What has gone wrong outside `advance`, and hasn't been thrown yet. */
  readonly failures: unknown[] = [];
  readonly #spec: Spec;
  readonly #deviations: Deviations;
  readonly #skinOrigin: string | undefined;
  #replay: Replay | undefined;
  readonly #server: Server;
  readonly #sockets = new WebSocketServer({ noServer: true });
  readonly #attached: Attached[] = [];
  /** Covers every channel, for those that no service does. */
  readonly #stubs: Attached | undefined;
  #stopRunning = () => {};

  /** Starts listening, on this computer only. */
  static async start({
    port = 0,
    deviations = DEVIATIONS,
    without = [],
    stubs = false,
    skinOrigin,
  }: Options = {}): Promise<MockDecaid> {
    const mock = new MockDecaid(await Spec.load(), new Deviations(deviations, without), stubs, skinOrigin);
    await new Promise<void>((resolve, reject) => {
      mock.#server.once("error", reject).listen(port, "127.0.0.1", resolve);
    });
    return mock;
  }

  private constructor(spec: Spec, deviations: Deviations, stubs: boolean, skinOrigin: string | undefined) {
    this.#spec = spec;
    this.#deviations = deviations;
    this.#skinOrigin = skinOrigin;
    if (stubs) this.#stubs = { service: stubChannels(spec), faults: new Set(), listeners: new Set() };
    this.#server = createServer((request, response) => {
      if (this.#isForeign(request)) return void response.writeHead(403, JSON_TYPE).end(FOREIGN);
      if (skinOrigin && request.headers.origin) {
        for (const [name, value] of Object.entries(corsFor(skinOrigin))) response.setHeader(name, value);
        // The browser asks first whether it may send the real request.
        if (request.method === "OPTIONS") return void response.end();
      }
      this.#answer(request, response).catch((error: unknown) => this.#fail(error, response));
    });
    // Otherwise Node hangs up after 5 seconds without a request. On a slow computer that could be just as a test sends one.
    this.#server.keepAliveTimeout = 0;
    // Not even HTTP.
    this.#server.on("clientError", (error, socket) => this.#fail(error, socket));
    // Without this, ws would answer a bad request to connect by itself.
    this.#sockets.on("wsClientError", (error, socket) => this.#fail(error, socket));
    this.#server.on("upgrade", (request, socket, head) => {
      if (this.#isForeign(request)) return void socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      try {
        this.#connect(request, socket, head);
      } catch (error) {
        this.#fail(error, socket);
      }
    });
  }

  /** Where it's listening, such as `127.0.0.1:52345`. */
  get host(): string {
    const { address, port } = this.#server.address() as AddressInfo;
    return `${address}:${port}`;
  }

  add<S extends object, R extends Route, C extends Channel>(service: S & Service<R, C>): Added<S, R, C> {
    for (const name of [...Object.keys(service.routes), ...Object.keys(service.channels)]) {
      if (this.#attached.some((other) => name in other.service.routes || name in other.service.channels)) {
        throw new Error(`Two services both cover ${name}.`);
      }
    }
    // From here on, which routes and channels it has is only known at runtime. They're looked up by name.
    const faults = new Set<Fault>();
    this.#attached.push({ service: service as unknown as Service, faults, listeners: new Set() });
    return {
      service,
      use(makeFault) {
        const fault = makeFault(service) as unknown as Fault;
        faults.add(fault);
        return () => faults.delete(fault);
      },
    };
  }

  /**
   * Sends what was recorded, each message when it came. Those channels no longer have anything from the services, which
   * still answer requests, and nothing that they're told changes the recording. After its end, there's only silence.
   */
  replay({ messages }: Recording): void {
    if (this.#attached.some(({ listeners }) => listeners.size > 0)) {
      throw new Error("Start the replay before anything is listening.");
    }
    const replay: Replay = { listeners: new Set(), last: new Map(messages.map(({ channel }) => [channel, undefined])) };
    for (const { at, channel, message } of messages) {
      this.#deviations.checkReal(channel, message, (body) => this.#spec.checkPush(channel, body));
      this.clock.after(millis(at), () => {
        const text = toJson(message);
        replay.last.set(channel, text);
        const listeners = [...replay.listeners].filter((listener) => listener.channel === channel);
        this.#sendText(text, listeners, {});
      });
    }
    this.#replay = replay;
  }

  /** Moves time forward. Throws if anything goes wrong on the way, or already had. */
  advance(duration: Millis): void {
    this.#throwFailures();
    this.clock.advance(duration);
  }

  /**
   * Waits until every listener has heard all that was sent so far. They answer a ping in the order that everything came in, so an
   * answer says that what was before it has arrived.
   */
  async heard(): Promise<void> {
    const open = [...this.#sockets.clients].filter((socket) => socket.readyState === socket.OPEN);
    await Promise.all(
      open.map(
        (socket) =>
          new Promise<void>((resolve) => {
            const done = () => {
              socket.off("pong", done).off("close", done);
              resolve();
            };
            socket.on("pong", done).on("close", done);
            socket.ping();
          }),
      ),
    );
  }

  /** Lets time pass by itself, `speed` times as fast as real time, until the returned function is called. */
  run(speed = 1): () => void {
    this.#stopRunning();
    this.#stopRunning = this.clock.run(speed, (error) => this.failures.push(error));
    return this.#stopRunning;
  }

  /** Stops, and throws whatever went wrong while it was running. That includes anything a channel's listener sent just before, but not a request that nobody waited for. */
  async close(): Promise<void> {
    this.#stopRunning();
    const attached = this.#stubs ? [...this.#attached, this.#stubs] : this.#attached;
    const listeners = [...attached, ...(this.#replay ? [this.#replay] : [])].flatMap((each) => [...each.listeners]);
    const sockets = listeners.map(({ socket }) => socket);
    await Promise.all(sockets.map((socket) => this.#hearOut(socket)));
    for (const socket of sockets) socket.terminate();
    const closed = new Promise((resolve) => this.#server.close(resolve));
    this.#server.closeAllConnections();
    await closed;
    this.#throwFailures();
  }

  /** Waits until everything the other end has sent is handled. Messages arrive in order, so the answer to a ping comes after them. It has no time limit, because how long that takes depends on the computer: a test that hangs is for the test runner to stop. */
  async #hearOut(socket: WebSocket): Promise<void> {
    if (socket.readyState === socket.CLOSED) return;
    await new Promise<unknown>((resolve) => {
      socket.once("pong", resolve).once("close", resolve);
      socket.ping();
    });
  }

  #throwFailures(): void {
    const failures = this.failures.splice(0);
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, `${failures.length} things went wrong in the mock.`);
  }

  /** Drops the connection, and keeps the error to throw later. Someone hanging up isn't a mistake, though. */
  #fail(error: unknown, connection: { destroy(): void }): void {
    if (!isHangUp(error)) this.failures.push(error);
    connection.destroy();
  }

  #tick(now: Millis): void {
    for (const { service } of this.#attached) service.tick?.(now);
    for (const attached of this.#attached) {
      for (const fault of attached.faults) {
        const outcome = fault.onTick?.(now);
        // What it asks for goes to everyone who's listening to the service, unless it's a message for someone.
        if (outcome?.type === "send") this.#send(attached, outcome.message, outcome);
        else if (outcome) this.#break(outcome, [...attached.listeners]);
      }
    }
    for (const attached of this.#attached) attached.service.emit?.(now, this.#publisher(attached));
  }

  /** Whether it's from a page that Decaid doesn't serve. Something that isn't a browser doesn't say where it's from. */
  #isForeign({ headers: { origin } }: IncomingMessage): boolean {
    return this.#skinOrigin !== undefined && origin !== undefined && origin !== this.#skinOrigin;
  }

  // Requests

  async #answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", "http://mock");
    const match = this.#spec.findRoute(request.method ?? "GET", url.pathname);
    if (!match) throw new Error(`Decaid has no route ${request.method} ${url.pathname}.`);
    const route = match.name;
    const attached = this.#attached.find(({ service }) => route in service.routes);
    if (!attached && !this.#stubs) throw new Error(`Nothing in this mock answers ${route}.`);

    const [type] = (request.headers["content-type"] ?? "").split(";");
    if (!attached && this.#spec.takesFile(route, type)) {
      request.resume();
      return this.#respondWithStub(response, route);
    }
    const body = await readJson(request);
    this.#spec.checkParams(route, match.params);
    const query = this.#spec.readQuery(route, url.searchParams);
    this.#spec.checkRequest(route, body);
    if (!attached) return this.#respondWithStub(response, route);

    // The spec found the route and checked the rest, so they belong together, which the compiler can't see.
    const handle = attached.service.routes[route] as (
      request: Request<Route>,
      publish: Publish<Channel>,
    ) => { status: number; body?: unknown } | Unspecified;
    const reply = handle({ params: match.params, query, body } as Request<Route>, this.#publisher(attached));
    const content = reply instanceof Unspecified ? { unspecified: reply } : reply;
    this.#respond(response, attached.faults, { route, ...content } as Reply, match.params);
  }

  /** With what the spec says. Deviations are for what's simulated. */
  #respondWithStub(response: ServerResponse, route: Route): void {
    const { status, type, body } = this.#spec.sampleReply(route);
    const isJson = type === undefined || type === JSON_TYPE["Content-Type"];
    // Anything else can't be checked.
    if (isJson) this.#spec.checkReply(route, status, body);
    response.writeHead(status, type === undefined ? {} : { "Content-Type": type }).end(isJson ? toJson(body) : body);
  }

  #respond(response: ServerResponse, faults: Set<Fault>, original: Reply, params: object): void {
    const check = (reply: Reply) => {
      if (reply.route !== original.route) {
        throw new Error(`A fault answered ${reply.route}, but the request was ${original.route}.`);
      }
      if (!reply.unspecified) this.#spec.checkReply(reply.route, reply.status, reply.body);
    };
    check(original);
    const { message, instead, delay } = applyFaults(
      original,
      [...faults].map((fault) => (reply: Reply) => fault.onReply?.(reply) ?? answer(reply)),
      check,
    );
    const { route, status = message.unspecified?.gap.status ?? 200 } = message;
    const real = () => this.#deviations.toReal(route, message, params).body;

    if (!instead) return this.#later(delay, writer(response, status, toJson(real())));
    switch (instead.type) {
      case "tampered":
        return this.#later(delay, writer(response, status, toJson(instead.damage(structuredClone(real())))));
      case "status":
        return this.#later(delay, writer(response, instead.status, toJson(instead.body)));
      case "raw":
        return this.#later(delay, writer(response, status, instead.text));
      case "disconnect":
        return this.#later(delay, () => void response.destroy());
      case "silence":
        return;
      default:
        return unreachable(instead);
    }
  }

  // Channels

  #connect(request: IncomingMessage, stream: Duplex, head: Buffer): void {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://mock");
    const match = this.#spec.findChannel(pathname);
    if (!match) throw new Error(`Decaid has no channel ${pathname}.`);
    const { name: channel } = match;
    if (this.#replay?.last.has(channel)) return this.#joinReplay(this.#replay, channel, request, stream, head);
    const attached = this.#attached.find(({ service }) => match.name in service.channels) ?? this.#stubs;
    if (!attached) throw new Error(`Nothing in this mock covers ${match.name}.`);
    this.#spec.checkChannelQuery(match.name, searchParams);

    const connection = { channel: match.name, params: match.params } as Connection;
    if ([...attached.faults].some((fault) => fault.onConnect?.(connection))) {
      stream.destroy();
      return;
    }

    this.#sockets.handleUpgrade(request, stream, head, (socket) => {
      const listener: Listener = { socket, channel: match.name, params: match.params };
      attached.listeners.add(listener);
      socket.on("close", () => attached.listeners.delete(listener));
      socket.on("error", (error) => this.#fail(error, { destroy: () => socket.terminate() }));
      socket.on("message", (data) => this.#guard(socket, () => this.#receive(attached, listener, toText(data))));
      this.#guard(socket, () => {
        const { greet } = attached.service.channels[match.name] as { greet?: (params: object) => unknown };
        const greeting = greet?.(match.params);
        if (greeting !== undefined) {
          this.#push(attached, toPush(match.name, greeting, match.params), listener);
        }
      });
    });
  }

  /** A new listener first gets the last message, as from Decaid. */
  #joinReplay({ listeners, last }: Replay, channel: Channel, ...connection: [IncomingMessage, Duplex, Buffer]): void {
    this.#sockets.handleUpgrade(...connection, (socket) => {
      const listener: Listener = { socket, channel, params: {} };
      listeners.add(listener);
      socket.on("close", () => listeners.delete(listener));
      socket.on("error", (error) => this.#fail(error, { destroy: () => socket.terminate() }));
      const text = last.get(channel);
      if (text !== undefined) socket.send(text);
    });
  }

  #receive(attached: Attached, { channel }: Listener, text: string): void {
    const message: unknown = JSON.parse(text);
    this.#spec.checkCommand(channel, message);
    const { receive } = attached.service.channels[channel] as {
      receive?: (message: unknown, publish: Publish<Channel>) => void;
    };
    if (!receive) throw new Error(`This mock doesn't handle what's sent to ${channel}.`);
    receive(message, this.#publisher(attached));
  }

  #guard(socket: WebSocket, run: () => void): void {
    try {
      run();
    } catch (error) {
      this.#fail(error, { destroy: () => socket.terminate() });
    }
  }

  #publisher(attached: Attached): Publish<Channel> {
    return (channel, body, ...[params]) => this.#push(attached, toPush(channel, body, params));
  }

  /** The faults run even when nobody is listening, so that what they do never depends on who connected when. */
  #push(attached: Attached, original: Push, only?: Listener): void {
    this.#checkPush(original);
    if (attached === this.#stubs) return this.#sendText(toJson(original.body), only ? [only] : [], {});
    const { message, instead, ...options } = applyFaults(
      original,
      [...attached.faults].map((fault) => (push: Push) => fault.onPush?.(push) ?? send(push)),
      (push) => this.#checkPush(push),
    );
    if (!instead) return this.#send(attached, message, options, only);
    const listeners = only ? [only] : listenersTo(attached, message);
    if (instead.type !== "tampered") return this.#break(instead, listeners, options);
    const { body, thenClose } = this.#toReal(message);
    this.#sendText(toJson(instead.damage(structuredClone(body))), listeners, options, thenClose);
  }

  /** Sends a message to whoever it's for. */
  #send(attached: Attached, push: Push, options: Sending, only?: Listener): void {
    this.#checkPush(push);
    const { body, thenClose } = this.#toReal(push);
    this.#sendText(toJson(body), only ? [only] : listenersTo(attached, push), options, thenClose);
  }

  #checkPush({ channel, body, unspecified }: Push): void {
    if (!unspecified) this.#spec.checkPush(channel, body);
  }

  #toReal(push: Push): Real {
    return this.#deviations.toReal(push.channel, push, "params" in push ? push.params : {});
  }

  /** Does something that has nothing to do with the message, if there was one. */
  #break(instead: Exclude<Broken, Tampered>, listeners: Listener[], options: Sending = {}): void {
    switch (instead.type) {
      case "raw":
        return this.#sendText(instead.text, listeners, options);
      case "disconnect":
        return this.#later(options.delay, () => {
          for (const { socket } of listeners) socket.terminate();
        });
      case "silence":
        return;
      default:
        return unreachable(instead);
    }
  }

  #sendText(text: string, listeners: Listener[], { delay, copies = 1 }: Sending, thenClose = false): void {
    this.#later(delay, () => {
      for (const { socket } of listeners) {
        for (let copy = 0; copy < copies; copy++) if (socket.readyState === socket.OPEN) socket.send(text);
        // Unlike a dropped connection, this lets the other end know that it's on purpose.
        if (thenClose) socket.close();
      }
    });
  }

  #later(delay: Millis | undefined = millis(0), run: () => void): void {
    if (delay > 0) this.clock.after(delay, run);
    else run();
  }
}

/** Sends each new listener an example, and does nothing with what it's sent. */
function stubChannels(spec: Spec): Service {
  const channels = spec.channels.map((name) => [name, { greet: () => spec.samplePush(name), receive: () => {} }]);
  return { state: {}, routes: {}, channels: Object.fromEntries(channels) } as unknown as Service;
}

const JSON_TYPE = { "Content-Type": "application/json" };

// Which pages may use it: lib/src/services/webserver/browser_admission.dart
const FOREIGN = JSON.stringify({ error: "This API does not accept requests from this browser origin" });
const corsFor = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Allow-Methods": "DELETE, GET, OPTIONS, PATCH, POST, PUT",
  "Access-Control-Allow-Headers":
    "Accept, Accept-Encoding, Authorization, Content-Type, DNT, Origin, User-Agent, If-None-Match",
  "Access-Control-Expose-Headers": "ETag, Location, Content-Disposition, Retry-After, X-Request-Id",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

/** The channel, its message and its names belong together, which the compiler can't see once they're apart. */
function toPush(channel: Channel, message: unknown, params?: unknown): Push {
  const content = message instanceof Unspecified ? { unspecified: message } : { body: message };
  return { channel, ...content, ...(params ? { params } : {}) } as Push;
}

function listenersTo({ listeners }: Attached, push: Push): Listener[] {
  const wanted: [string, string][] = "params" in push ? Object.entries(push.params) : [];
  return [...listeners].filter(
    ({ channel, params }) => channel === push.channel && wanted.every(([name, text]) => params[name] === text),
  );
}

/** Whether the other end closed the connection, even if that was halfway through a request. */
function isHangUp(error: unknown): boolean {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  return code === "ECONNRESET" || code === "HPE_INVALID_EOF_STATE";
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  return text === "" ? undefined : JSON.parse(text);
}

/** Turned into text at once, so that a later change to the service's state doesn't change what was sent. */
function toJson(body: unknown): string {
  return body === undefined ? "" : JSON.stringify(body);
}

function writer(response: ServerResponse, status: number, text: string): () => void {
  return () => {
    if (response.destroyed) return;
    response.writeHead(status, text === "" ? {} : JSON_TYPE).end(text);
  };
}
