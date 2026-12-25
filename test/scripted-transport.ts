import { vi } from "vitest";
import type { Channel, Message, Route } from "../src/decaid/api.ts";
import type { ChannelListener } from "../src/decaid/channel.ts";
import type { Answer } from "../src/decaid/request.ts";
import type { Transport } from "../src/decaid/transport.ts";

/**
 * A transport with nothing behind it: the test gives every answer and sends every message itself, whenever it wants to.
 * It's for what depends on when things happen. For anything else, use the mock, which knows how Decaid behaves.
 *
 * It needs Vitest's fake timers.
 */
export class ScriptedTransport implements Transport {
  /** What was asked, and hasn't been answered yet. */
  #questions: { readonly route: Route; readonly params: unknown; readonly resolve: (answer: never) => void }[] = [];
  readonly #listeners = new Map<Channel, ChannelListener<never>>();

  request: Transport["request"] = (route, ...[options]) =>
    new Promise((resolve) => this.#questions.push({ route, params: options?.params, resolve }));

  subscribe: Transport["subscribe"] = (channel, listener, ...[options]) => {
    if (options) throw new Error("This can't tell apart channels with a name in their path yet.");
    if (this.#listeners.has(channel)) throw new Error(`Something already listens to ${channel}.`);
    this.#listeners.set(channel, listener as unknown as ChannelListener<never>);
    return { send: () => true, close: () => void this.#listeners.delete(channel) };
  };

  close(): void {}

  /** The channels that are being listened to. */
  get channels(): Channel[] {
    return [...this.#listeners.keys()];
  }

  /** How many times a route is being asked right now. */
  asking(route: Route): number {
    return this.#questions.filter((question) => question.route === route).length;
  }

  /** What was filled in in the route's path, for the question that `answer` would answer. */
  paramsOf(route: Route): unknown {
    return this.#next(route).params;
  }

  /** Answers the one that has waited the longest. */
  async answer<R extends Route>(route: R, answer: Answer<R>): Promise<void> {
    const question = this.#next(route);
    this.#questions = this.#questions.filter((each) => each !== question);
    question.resolve(answer as never);
    await settle();
  }

  async open(channel: Channel): Promise<void> {
    this.#listener(channel).onOpen?.();
    await settle();
  }
  async lose(channel: Channel): Promise<void> {
    this.#listener(channel).onClose?.();
    await settle();
  }
  async send<C extends Channel>(channel: C, message: Message<C>): Promise<void> {
    this.#listener(channel).onMessage(message as never);
    await settle();
  }

  #next(route: Route) {
    const question = this.#questions.find((each) => each.route === route);
    if (!question) throw new Error(`Nobody is asking for ${route}.`);
    return question;
  }
  #listener(channel: Channel): ChannelListener<never> {
    const listener = this.#listeners.get(channel);
    if (!listener) throw new Error(`Nobody listens to ${channel}.`);
    return listener;
  }
}

/** Lets everything happen that doesn't need time to pass. */
export const settle = () => vi.advanceTimersByTimeAsync(0);
