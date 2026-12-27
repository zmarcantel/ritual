import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { keepAsking } from "./keep-asking.ts";

/** Decaid keeps things for each skin under a name of its own. */
const NAMESPACE = "ritual";

/**
 * What Ritual itself has to remember, such as milks and mugs. Decaid keeps it, so it's the same on every tablet, and it's in Decaid's
 * backups. It's `unknown`, because an older Ritual may have written it.
 */
export interface Store {
  /** Everything, by name. `undefined` until Decaid has answered. */
  readonly all: Readonly<Record<string, unknown>> | undefined;
  keep(name: string, value: object): Promise<CommandResult>;
}

/** `ask` is for when there's a connection, and `forget` for when it's gone: another tablet may change things meanwhile. */
export function createStore(transport: Transport): Store & { ask(): void; forget(): void } {
  const [all, setAll] = createSignal<Readonly<Record<string, unknown>>>();
  let giveUp: (() => void) | undefined;
  return {
    get all() {
      return all();
    },
    async keep(name, value) {
      const options = { params: { namespace: NAMESPACE, key: name }, body: value };
      const answer = await transport.request("POST /api/v1/store/{namespace}/{key}", options);
      return whyNot(answer) ?? { type: "done" };
    },
    ask() {
      giveUp ??= keepAsking(() => askAll(transport), setAll);
    },
    forget() {
      giveUp?.();
      giveUp = undefined;
    },
  };
}

async function askAll(transport: Transport): Promise<Readonly<Record<string, unknown>> | undefined> {
  const options = { params: { namespace: NAMESPACE }, query: { full: "1" } } as const;
  const answer = await transport.request("GET /api/v1/store/{namespace}", options);
  const body: unknown = answer.type === "ok" ? answer.body : undefined;
  return typeof body === "object" && body !== null && !Array.isArray(body) ? { ...body } : undefined;
}
