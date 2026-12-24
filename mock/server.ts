import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { VirtualClock } from "./clock.ts";
import { answer, send, unreachable, type Broken, type PushOutcome, type Send } from "./outcome.ts";
import type { Channel, Hooks, Publish, Push, Reply, Request, Route, Service } from "./service.ts";
import { Spec } from "./spec.ts";
import { toText } from "./text.ts";
import { millis, type Millis } from "./units.ts";

/** A service, whatever its routes and channels are, and the hooks into it. */
interface Attached {
  readonly service: Service;
  readonly hooks: Hooks;
  readonly listeners: Set<Listener>;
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
  readonly #server: Server;
  readonly #sockets = new WebSocketServer({ noServer: true });
  readonly #attached: Attached[] = [];
  #stopRunning = () => {};

  /** Starts listening, on this computer only. Port 0 picks a free one. */
  static async start(port = 0): Promise<MockDecaid> {
    const mock = new MockDecaid(await Spec.load());
    await new Promise<void>((resolve, reject) => {
      mock.#server.once("error", reject).listen(port, "127.0.0.1", resolve);
    });
    return mock;
  }

  private constructor(spec: Spec) {
    this.#spec = spec;
    this.#server = createServer((request, response) => {
      this.#answer(request, response).catch((error: unknown) => this.#fail(error, response));
    });
    // Not even HTTP.
    this.#server.on("clientError", (error, socket) => this.#fail(error, socket));
    // Without this, ws would answer a bad request to connect by itself.
    this.#sockets.on("wsClientError", (error, socket) => this.#fail(error, socket));
    this.#server.on("upgrade", (request, socket, head) => {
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

  add<R extends Route, C extends Channel>(service: Service<R, C>, hooks: Hooks<R, C> = {}): void {
    for (const name of [...Object.keys(service.routes), ...Object.keys(service.channels)]) {
      if (this.#attached.some((other) => name in other.service.routes || name in other.service.channels)) {
        throw new Error(`Two services both cover ${name}.`);
      }
    }
    // From here on, which routes and channels it has is only known at runtime. They're looked up by name.
    this.#attached.push({
      service: service as unknown as Service,
      hooks: hooks as unknown as Hooks,
      listeners: new Set(),
    });
  }

  /** Moves time forward. Throws if anything goes wrong on the way, or already had. */
  advance(duration: Millis): void {
    this.#throwFailures();
    this.clock.advance(duration);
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
    const sockets = this.#attached.flatMap(({ listeners }) => [...listeners].map(({ socket }) => socket));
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
      const outcome = attached.hooks.onTick?.(now);
      if (outcome) this.#interrupt(attached, outcome);
    }
    for (const attached of this.#attached) attached.service.emit?.(now, this.#publisher(attached));
  }

  // Requests

  async #answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", "http://mock");
    const match = this.#spec.findRoute(request.method ?? "GET", url.pathname);
    if (!match) throw new Error(`Decaid has no route ${request.method} ${url.pathname}.`);
    const route = match.name;
    const attached = this.#attached.find(({ service }) => route in service.routes);
    if (!attached) throw new Error(`Nothing in this mock answers ${route}.`);

    const body = await readJson(request);
    this.#spec.checkParams(route, match.params);
    const query = this.#spec.readQuery(route, url.searchParams);
    this.#spec.checkRequest(route, body);

    // The spec found the route and checked the rest, so they belong together, which the compiler can't see.
    const handle = attached.service.routes[route] as (
      request: Request<Route>,
      publish: Publish<Channel>,
    ) => { status: number; body?: unknown };
    const reply = handle({ params: match.params, query, body } as Request<Route>, this.#publisher(attached));
    this.#spec.checkReply(route, reply.status, reply.body);

    this.#respond(response, attached.hooks, { route, ...reply } as Reply);
  }

  #respond(response: ServerResponse, hooks: Hooks, reply: Reply): void {
    const outcome = hooks.onReply?.(structuredClone(reply)) ?? answer(reply);
    switch (outcome.type) {
      case "answer": {
        const { message, delay } = outcome;
        if (message.route !== reply.route) {
          throw new Error(`A hook answered ${message.route}, but the request was ${reply.route}.`);
        }
        this.#spec.checkReply(message.route, message.status, message.body);
        return this.#later(delay, writer(response, message.status, toJson(message.body)));
      }
      case "tampered":
        return writer(response, reply.status, toJson(outcome.body))();
      case "status":
        return writer(response, outcome.status, toJson(outcome.body))();
      case "raw":
        return writer(response, reply.status, outcome.text)();
      case "disconnect":
        response.destroy();
        return;
      case "silence":
        return;
      default:
        return unreachable(outcome);
    }
  }

  // Channels

  #connect(request: IncomingMessage, stream: Duplex, head: Buffer): void {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://mock");
    const match = this.#spec.findChannel(pathname);
    if (!match) throw new Error(`Decaid has no channel ${pathname}.`);
    const attached = this.#attached.find(({ service }) => match.name in service.channels);
    if (!attached) throw new Error(`Nothing in this mock covers ${match.name}.`);
    this.#spec.checkChannelQuery(match.name, searchParams);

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

  /** The hook gets a copy, so that it can't change the service's state by accident. It runs even when nobody is listening, so that what a fault does never depends on who connected when. */
  #push(attached: Attached, push: Push, only?: Listener): void {
    this.#spec.checkPush(push.channel, push.body);
    const outcome = attached.hooks.onPush?.(structuredClone(push)) ?? send(push);
    if (outcome.type === "send") this.#send(attached, outcome, only);
    else this.#break(outcome, only ? [only] : listenersTo(attached, push));
  }

  /** Does what `onTick` asked for, to everyone who's listening to the service. */
  #interrupt(attached: Attached, outcome: PushOutcome<Push>): void {
    if (outcome.type === "send") this.#send(attached, outcome);
    else this.#break(outcome, [...attached.listeners]);
  }

  /** Sends a hook's message to whoever it's for. A `send` promises to be valid, so it's checked like any other. */
  #send(attached: Attached, { message, delay, copies = 1 }: Send<Push>, only?: Listener): void {
    this.#spec.checkPush(message.channel, message.body);
    const text = toJson(message.body);
    const listeners = only ? [only] : listenersTo(attached, message);
    this.#later(delay, () => {
      for (let copy = 0; copy < copies; copy++) sendText(listeners, text);
    });
  }

  #break(outcome: Broken, listeners: Listener[]): void {
    switch (outcome.type) {
      case "tampered":
        return sendText(listeners, toJson(outcome.body));
      case "raw":
        return sendText(listeners, outcome.text);
      case "disconnect":
        for (const { socket } of listeners) socket.terminate();
        return;
      case "silence":
        return;
      default:
        return unreachable(outcome);
    }
  }

  #later(delay: Millis = millis(0), run: () => void): void {
    if (delay > 0) this.clock.after(delay, run);
    else run();
  }
}

/** The channel, its message and its names belong together, which the compiler can't see once they're apart. */
function toPush(channel: Channel, body: unknown, params?: unknown): Push {
  return { channel, body, ...(params ? { params } : {}) } as Push;
}

function listenersTo({ listeners }: Attached, push: Push): Listener[] {
  const wanted: [string, string][] = "params" in push ? Object.entries(push.params) : [];
  return [...listeners].filter(
    ({ channel, params }) => channel === push.channel && wanted.every(([name, text]) => params[name] === text),
  );
}

function sendText(listeners: Listener[], text: string): void {
  for (const { socket } of listeners) if (socket.readyState === socket.OPEN) socket.send(text);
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
    response.writeHead(status, text === "" ? {} : { "Content-Type": "application/json" }).end(text);
  };
}
