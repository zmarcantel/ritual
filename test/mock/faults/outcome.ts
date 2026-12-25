import type { Millis } from "../server/units.ts";

// What a fault asks the mock to do. Each case is a type of its own, told apart by `type`.

/** What can become of the answer to a request. */
export type ReplyOutcome<Reply> = Answer<Reply> | Broken | Status;
/** What can become of a message on a channel. */
export type PushOutcome<Push> = Send<Push> | Broken;

/** Answer with this, perhaps late. */
export interface Answer<Reply> {
  readonly type: "answer";
  readonly message: Reply;
  readonly delay?: Millis | undefined;
}
/** Send this, perhaps late, or more than once. */
export interface Send<Push> {
  readonly type: "send";
  readonly message: Push;
  readonly delay?: Millis | undefined;
  readonly copies?: number | undefined;
}

/** What can go wrong with either. */
export type Broken = Tampered | Raw | Disconnect | Silence;

/** Damage the message's body just before it's sent. It might still be valid, but nothing promises that it is. */
export interface Tampered {
  readonly type: "tampered";
  readonly damage: (body: unknown) => unknown;
}
/** Close the connection. */
export interface Disconnect {
  readonly type: "disconnect";
}
/** Send nothing, and leave whoever asked waiting. */
export interface Silence {
  readonly type: "silence";
}
/** Answer a request with an error. */
export interface Status {
  readonly type: "status";
  readonly status: number;
  readonly body: unknown;
}
/** Send text that needn't even be JSON. */
export interface Raw {
  readonly type: "raw";
  readonly text: string;
}

export const answer = <Reply>(message: Reply, options: Pick<Answer<Reply>, "delay"> = {}): Answer<Reply> => ({
  type: "answer",
  message,
  ...options,
});
export const send = <Push>(message: Push, options: Pick<Send<Push>, "delay" | "copies"> = {}): Send<Push> => ({
  type: "send",
  message,
  ...options,
});
export const tampered = (damage: Tampered["damage"]): Tampered => ({ type: "tampered", damage });
export const disconnect = (): Disconnect => ({ type: "disconnect" });
export const silence = (): Silence => ({ type: "silence" });
export const status = (code: number, body: unknown): Status => ({ type: "status", status: code, body });
export const raw = (text: string): Raw => ({ type: "raw", text });

/** Ends a `switch` that must cover every case. If one is missing, this doesn't compile. */
export function unreachable(value: never): never {
  throw new Error(`Not a case we know: ${JSON.stringify(value)}`);
}
