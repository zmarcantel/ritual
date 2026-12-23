import type { Routes } from "../.decaid/routes.ts";
import type { Channels } from "../.decaid/websocket.ts";
import type { PushOutcome, ReplyOutcome } from "./outcome.ts";
import type { Millis } from "./units.ts";

export type Route = keyof Routes;
export type Channel = keyof Channels;

/** The names in braces in a path: `{ id: string }` for `ws/v1/scales/{id}/snapshot`. */
export type Params<Path extends string> = Path extends `${string}{${infer Name}}${infer Rest}`
  ? { readonly [Key in Name]: string } & Params<Rest>
  : unknown;

export interface Request<R extends Route> {
  readonly params: Params<R>;
  // Both already checked against the spec, and the query turned from text into the types it gives.
  readonly query: Routes[R]["query"];
  readonly body: Routes[R]["body"];
}

/**
 * Sends a message to everyone who's listening to a channel. A channel with names in its path needs those too: for the
 * others, `Params` is `unknown`, and there's no third argument.
 */
export type Publish<C extends Channel> = <K extends C>(
  channel: K,
  message: Channels[K]["receive"],
  ...params: unknown extends Params<K> ? [] : [Params<K>]
) => void;

/**
 * One simulated part of Decaid, such as the machine or the scale.
 *
 * `state` is open, not in `#private` fields, so that a fault can read and change it.
 *
 * On each tick of the clock, every service first moves on (`tick`), then the hooks run, and then every service sends
 * what it has to (`emit`). So a fault that changes `state` is in time for what's sent on that same tick.
 */
export interface Service<R extends Route = Route, C extends Channel = Channel> {
  readonly state: object;
  /** Answers each route it covers. */
  readonly routes: { readonly [K in R]: (request: Request<K>, publish: Publish<C>) => Routes[K]["reply"] };
  readonly channels: { readonly [K in C]: ChannelHandler<K, C> };
  tick?(now: Millis): void;
  emit?(now: Millis, publish: Publish<C>): void;
}

export interface ChannelHandler<K extends Channel, C extends Channel = Channel> {
  /** What a new listener is sent straight away, if anything. */
  greet?(params: Params<K>): Channels[K]["receive"] | undefined;
  /** Handles what a listener sends us, already checked against the spec. */
  receive?(message: Channels[K]["send"], publish: Publish<C>): void;
}

/** The answer to a request, as a service is about to send it. */
export type Reply<R extends Route = Route> = { [K in R]: { readonly route: K } & Readonly<Routes[K]["reply"]> }[R];
/** A message on a channel, as a service is about to send it. */
export type Push<C extends Channel = Channel> = {
  [K in C]: { readonly channel: K; readonly body: Channels[K]["receive"] } & PushParams<K>;
}[C];
/** Who a message is for, on a channel with names in its path, such as which sensor's listeners. */
type PushParams<K extends Channel> = unknown extends Params<K> ? unknown : { readonly params: Params<K> };

/** Where faults go in. A service has at most one of each. */
export interface Hooks<R extends Route = Route, C extends Channel = Channel> {
  /** Called on every tick, between the service's `tick` and `emit`. What it returns happens between messages. */
  onTick?(now: Millis): PushOutcome<Push<C>> | undefined;
  /** Called with a copy of each answer the service is about to give, and returns what to do instead. */
  onReply?(reply: Reply<R>): ReplyOutcome<Reply<R>>;
  /** Called with a copy of each message the service is about to send on a channel, and returns what to do instead. */
  onPush?(push: Push<C>): PushOutcome<Push<C>>;
}
