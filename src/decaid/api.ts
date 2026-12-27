import type { Routes } from "../../.decaid/routes.ts";
import type { Channels } from "../../.decaid/websocket.ts";

/** What isn't JSON, such as a backup or a firmware file. Ritual uses none of it, so the transport leaves it out. */
type File = Blob | ReadableStream;

/** Every route that takes and answers JSON, such as `GET /api/v1/machine/state`. */
export type Route = {
  [R in keyof Routes]: Extract<Routes[R]["body"] | Routes[R]["reply"]["body"], File> extends never ? R : never;
}[keyof Routes];
/** Every live channel, such as `ws/v1/machine/snapshot`. */
export type Channel = keyof Channels;

/** The names in braces in a path. */
type ParamNames<Path extends string> = Path extends `${string}{${infer Name}}${infer Rest}`
  ? Name | ParamNames<Rest>
  : never;

/** A field that has to be given, can be, or isn't there at all, depending on whether its value can be undefined. */
type Field<Name extends string, Value> = [Value] extends [undefined]
  ? { readonly [Key in Name]?: never }
  : undefined extends Value
    ? { readonly [Key in Name]?: Value }
    : { readonly [Key in Name]: Value };

type ParamsField<Path extends string> = Field<
  "params",
  [ParamNames<Path>] extends [never] ? undefined : { readonly [Name in ParamNames<Path>]: string }
>;

/** What to send along with a request. */
export type RequestOptions<R extends Route> = ParamsField<R> &
  Field<"body", Routes[R]["body"]> &
  Field<"query", Routes[R]["query"]> & {
    /** For what takes Decaid longer than an answer usually may. */
    readonly limitMs?: number;
  };
/** The names in a channel's address. */
export type ChannelOptions<C extends Channel> = ParamsField<C>;

/** Makes the last argument optional when nothing in it has to be given. */
export type Rest<Options> = object extends Options ? [options?: Options] : [options: Options];

type Success = 200 | 201 | 202 | 203 | 204;
/** What a route answers when it goes well. */
export type Body<R extends Route> = Exclude<Extract<Routes[R]["reply"], { status: Success }>["body"], void>;
/** What a channel sends us. */
export type Message<C extends Channel> = Channels[C]["receive"];
/** What a channel lets us send. */
export type Command<C extends Channel> = Channels[C]["send"];

/** Fills in the names in braces. */
export function fillIn(path: string, params: Readonly<Record<string, string>> = {}): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`${path} needs a value for ${name}.`);
    return encodeURIComponent(value);
  });
}
