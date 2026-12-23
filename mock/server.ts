import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { VirtualClock } from "./clock.ts";
import { unreachable, value, type Outcome } from "./outcome.ts";
import type { Channel, Hooks, Message, Publish, Push, Reply, Request, Route, Service } from "./service.ts";
import { Spec } from "./spec.ts";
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
 * pinned specs. If something is wrong, whether in the mock or in a request, it closes the connection rather than
 * answer, because an answer would look like Decaid's. `advance` or `close` then throws the error, which fails the test.
 */
export class MockDecaid {
  readonly clock = new VirtualClock((now) => this.#tick(now));
  /** What has gone wrong since the last `close`, outside `advance`. */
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

  add<R extends Route, C extends Channel>(service: Service<R, C>, hooks: Hooks<Message<R, C>> = {}): void {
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

  /** Moves time forward. Throws if anything goes wrong on the way. */
  advance(duration: Millis): void {
    this.clock.advance(duration);
  }

  /** Lets time pass by itself, `speed` times as fast as real time, until the returned function is called. */
  run(speed = 1): () => void {
    this.#stopRunning();
    this.#stopRunning = this.clock.run(speed, (error) => this.failures.push(error));
    return this.#stopRunning;
  }

  /** Stops, and throws whatever went wrong while it was running. */
  async close(): Promise<void> {
    this.#stopRunning();
    for (const { listeners } of this.#attached) for (const { socket } of listeners) socket.terminate();
    const closed = new Promise((resolve) => this.#server.close(resolve));
    this.#server.closeAllConnections();
    await closed;

    const failures = this.failures.splice(0);
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, `${failures.length} things went wrong in the mock.`);
  }

  #fail(error: unknown, connection: { destroy(): void }): void {
    this.failures.push(error);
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
    this.#spec.checkRequest(route, body);

    // The spec found the route and checked the body, so they belong together, which the compiler can't see.
    const handle = attached.service.routes[route] as (
      request: Request<Route>,
      publish: Publish<Channel>,
    ) => { status: number; body?: unknown };
    const reply = handle(
      { params: match.params, query: url.searchParams, body } as Request<Route>,
      this.#publisher(attached),
    );
    this.#spec.checkReply(route, reply.status, reply.body);

    this.#respond(response, attached.hooks, { type: "reply", route, ...reply } as Reply);
  }

  #respond(response: ServerResponse, hooks: Hooks, reply: Reply): void {
    const outcome = applyOnSend(hooks, reply);
    switch (outcome.type) {
      case "value": {
        const { message, delay, copies = 1 } = outcome;
        if (message.type !== "reply" || copies !== 1) throw new Error("A request gets exactly one answer.");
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
    const { pathname } = new URL(request.url ?? "/", "http://mock");
    const match = this.#spec.findChannel(pathname);
    if (!match) throw new Error(`Decaid has no channel ${pathname}.`);
    const attached = this.#attached.find(({ service }) => match.name in service.channels);
    if (!attached) throw new Error(`Nothing in this mock covers ${match.name}.`);

    this.#sockets.handleUpgrade(request, stream, head, (socket) => {
      const listener: Listener = { socket, channel: match.name, params: match.params };
      attached.listeners.add(listener);
      socket.on("close", () => attached.listeners.delete(listener));
      socket.on("message", (data) => this.#guard(socket, () => this.#receive(attached, listener, String(data))));
      this.#guard(socket, () => {
        const { greet } = attached.service.channels[match.name] as { greet?: (params: object) => unknown };
        const greeting = greet?.(match.params);
        if (greeting !== undefined) this.#push(attached, match.name, greeting, [listener]);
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
    return (channel, body, ...[params]) => {
      const wanted = Object.entries((params ?? {}) as Record<string, string>);
      const listeners = [...attached.listeners].filter(
        (listener) => listener.channel === channel && wanted.every(([key, text]) => listener.params[key] === text),
      );
      this.#push(attached, channel, body, listeners);
    };
  }

  /** The hook runs even when nobody is listening, so that what a fault does never depends on who connected when. */
  #push(attached: Attached, channel: Channel, body: unknown, listeners: Listener[]): void {
    this.#spec.checkPush(channel, body);
    const outcome = applyOnSend(attached.hooks, { type: "push", channel, body } as Push);
    this.#send(outcome, listeners);
  }

  /** Does what `onTick` asked for, to everyone who's listening to the service. */
  #interrupt({ listeners }: Attached, outcome: Outcome<Message>): void {
    if (outcome.type !== "value") return this.#send(outcome, [...listeners]);
    const { message } = outcome;
    if (message.type !== "push") throw new Error("There's no request to answer on a tick.");
    this.#spec.checkPush(message.channel, message.body);
    this.#send(
      outcome,
      [...listeners].filter((listener) => listener.channel === message.channel),
    );
  }

  #send(outcome: Outcome<Message>, listeners: Listener[]): void {
    const send = (text: string) => {
      for (const { socket } of listeners) if (socket.readyState === socket.OPEN) socket.send(text);
    };
    switch (outcome.type) {
      case "value": {
        const { message, delay, copies = 1 } = outcome;
        if (message.type !== "push") throw new Error("A channel can't carry the answer to a request.");
        const text = toJson(message.body);
        return this.#later(delay, () => {
          for (let copy = 0; copy < copies; copy++) send(text);
        });
      }
      case "tampered":
        return send(toJson(outcome.body));
      case "raw":
        return send(outcome.text);
      case "disconnect":
        for (const { socket } of listeners) socket.terminate();
        return;
      case "silence":
        return;
      case "status":
        throw new Error("A status only makes sense as the answer to a request.");
      default:
        return unreachable(outcome);
    }
  }

  #later(delay: Millis = millis(0), run: () => void): void {
    if (delay > 0) this.clock.after(delay, run);
    else run();
  }
}

/** The hook gets a copy, so that it can't change the service's state by accident. */
function applyOnSend(hooks: Hooks, message: Message): Outcome<Message> {
  return hooks.onSend ? hooks.onSend(structuredClone(message)) : value(message);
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
