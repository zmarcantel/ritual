import {
  answer,
  send,
  type Answer,
  type Broken,
  type Disconnect,
  type PushOutcome,
  type ReplyOutcome,
  type Send,
  type Status,
  type Tampered,
} from "./outcome.ts";
import { copyOf, type Unspecified } from "./deviation.ts";
import type { Channel, Params, Push, Reply, Route } from "../server/service.ts";
import { millis, type Millis } from "../server/units.ts";

/**
 * Something that goes wrong with a service, for a test. It can keep state of its own, such as how many messages it has
 * let through.
 *
 * A service's faults all run, in the order they were added, and each is given what the one before it returned.
 */
export interface Fault<R extends Route = Route, C extends Channel = Channel> {
  /**
   * Called on every tick, between the service's `tick` and `emit`. Usually it only changes the service's state. What it
   * returns happens between messages.
   */
  onTick?(now: Millis): TickOutcome<Push<C>> | undefined;
  /** Called with a copy of each answer the service is about to give, and returns what to do instead. */
  onReply?(reply: Reply<R>): ReplyOutcome<Reply<R>>;
  /** Called with a copy of each message the service is about to send on a channel, and returns what to do instead. */
  onPush?(push: Push<C>): PushOutcome<Push<C>>;
  /** Called when someone connects to a channel. They're refused if it returns `disconnect()`. */
  onConnect?(connection: Connection<C>): Disconnect | undefined;
}

/** There's no message to tamper with on a tick. */
export type TickOutcome<Push> = Exclude<PushOutcome<Push>, Tampered>;
export type Connection<C extends Channel = Channel> = {
  [K in C]: { readonly channel: K; readonly params: Params<K> };
}[C];

/**
 * Takes these in turn: the first message goes to the first of them, the next message to the next, and after the last it's
 * the first's turn again. One that does nothing is `{}`, so `inTurn({}, {}, broken)` breaks every third.
 *
 * Messages, answers, connections and ticks each have turns of their own. Otherwise someone connecting would change which
 * message is broken.
 */
export function inTurn<R extends Route, C extends Channel>(...faults: OneOrMore<Fault<R, C>>): Fault<R, C> {
  return oneAtATime(faults, () => {
    let turn = 0;
    return () => turn++ % faults.length;
  });
}

/**
 * Like `inTurn`, but picks one at random each time. The same seed always picks the same ones, and it's printed if the
 * test fails. List one twice to make it twice as likely.
 */
export function atRandom<R extends Route, C extends Channel>(
  seed: number,
  ...faults: OneOrMore<Fault<R, C>>
): Fault<R, C> {
  // Vitest only shows what a test prints if it fails.
  console.info(`atRandom's seed is ${seed}.`);
  const seeds = randomFrom(seed);
  return oneAtATime(faults, () => {
    const random = randomFrom(seeds() * 2 ** 32);
    return () => Math.floor(random() * faults.length);
  });
}

type OneOrMore<T> = [T, ...T[]];

/** `makePicker` gives a function that says which fault is next, by its place in the list. */
function oneAtATime<R extends Route, C extends Channel>(
  faults: readonly Fault<R, C>[],
  makePicker: () => () => number,
): Fault<R, C> {
  const [tick, reply, push, connection] = [makePicker(), makePicker(), makePicker(), makePicker()];
  return {
    onTick: (now) => faults[tick()]?.onTick?.(now),
    onReply: (message) => faults[reply()]?.onReply?.(message) ?? answer(message),
    onPush: (message) => faults[push()]?.onPush?.(message) ?? send(message),
    onConnect: (details) => faults[connection()]?.onConnect?.(details),
  };
}

/** Numbers from 0 up to 1 that look random, and are the same each time for the same seed. This is mulberry32. */
export function randomFrom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** What's become of a message once every fault has had its turn. */
export interface Faulted<Message, Instead> {
  readonly message: Message;
  /** What happens instead of sending it, if a fault asked for that. */
  readonly instead: Instead | undefined;
  readonly delay: Millis;
  readonly copies: number;
}

/**
 * Gives a message to each fault in turn. The first that wants anything but a valid message is the last to run, because
 * there's nothing the next could rely on. What the ones before it asked for still counts: two delays add up.
 */
export function applyFaults<
  Message extends { readonly unspecified?: Unspecified<never> | undefined },
  Instead extends Broken | Status,
>(
  message: Message,
  faults: readonly ((message: Message) => Answer<Message> | Send<Message> | Instead)[],
  check: (message: Message) => void,
): Faulted<Message, Instead> {
  let delay = 0;
  let copies = 1;
  for (const fault of faults) {
    const outcome = fault(copyOf(message));
    if (!isValid<Message>(outcome)) return { message, instead: outcome, delay: millis(delay), copies };
    // An `answer` or a `send` promises to be valid, so it's checked like any other.
    check(outcome.message);
    message = outcome.message;
    delay += outcome.delay ?? 0;
    if (outcome.type === "send") copies *= outcome.copies ?? 1;
  }
  return { message, instead: undefined, delay: millis(delay), copies };
}

function isValid<Message>(outcome: { readonly type: string }): outcome is Answer<Message> | Send<Message> {
  return outcome.type === "answer" || outcome.type === "send";
}
