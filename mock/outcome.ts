import type { Millis } from "./units.ts";

// What a hook asks the mock to do. Each case is a type of its own, told apart by `type`.

export type Outcome<Message> = Value<Message> | Oops;

/** Send this, perhaps late, or more than once. */
export interface Value<Message> {
  readonly type: "value";
  readonly message: Message;
  readonly delay?: Millis | undefined;
  readonly copies?: number | undefined;
}

export type Oops = Tampered | Disconnect | Silence | Status | Raw;

/** A message body we've messed with. It might still be valid, but nothing promises that it is. */
export interface Tampered {
  readonly type: "tampered";
  readonly body: unknown;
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

export const value = <Message>(message: Message, options: Pick<Value<Message>, "delay" | "copies"> = {}) =>
  ({ type: "value", message, ...options }) satisfies Value<Message>;
export const tampered = (body: unknown): Tampered => ({ type: "tampered", body });
export const disconnect = (): Disconnect => ({ type: "disconnect" });
export const silence = (): Silence => ({ type: "silence" });
export const status = (code: number, body: unknown): Status => ({ type: "status", status: code, body });
export const raw = (text: string): Raw => ({ type: "raw", text });

/** Ends a `switch` that must cover every case. If one is missing, this doesn't compile. */
export function unreachable(value: never): never {
  throw new Error(`Not a case we know: ${JSON.stringify(value)}`);
}
