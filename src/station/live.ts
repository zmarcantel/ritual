import { createSignal, createStore, reconcile, until } from "solid-js";
import type { CommandResult } from "./command.ts";

/** How long a device can take to do what it's told. A first guess, to check on real devices. */
export const CONFIRM_WITHIN_MS = 5_000;

/** What a device keeps telling us, such as its readings. */
export interface Live<Value extends object> {
  /** The latest, or `undefined` when the device has gone quiet, so that an old one never looks live. */
  readonly latest: Value | undefined;
  receive(value: Value): void;
  /** The device is known to be gone, so there's no need to wait. */
  forget(): void;
  /** Waits for one that shows that a command was done. Only those that come from now on count. */
  confirm(isDone: (value: Value) => boolean): Promise<CommandResult>;
  close(): void;
}

export function createLive<Value extends object>(quietAfterMs: number): Live<Value> {
  const [store, setStore] = createStore<{ latest?: Value }>({});
  const [isLive, setIsLive] = createSignal(false);
  /** How many there have been. */
  const [count, setCount] = createSignal(0);
  // The same as `count`, but up to date at once.
  let received = 0;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;
  const closed = new AbortController();

  function forget(): void {
    clearTimeout(quietTimer);
    setIsLive(false);
  }

  return {
    get latest() {
      return isLive() ? store.latest : undefined;
    },
    receive(value) {
      setStore((draft) => {
        mergeInto(draft, "latest", value);
      });
      setIsLive(true);
      setCount(++received);
      clearTimeout(quietTimer);
      quietTimer = setTimeout(forget, quietAfterMs);
    },
    forget,
    async confirm(isDone) {
      const before = received;
      const hasDone = () => count() > before && store.latest && isDone(store.latest);
      try {
        await until(hasDone, { timeout: CONFIRM_WITHIN_MS, signal: closed.signal });
        return { type: "done" };
      } catch {
        return { type: "unconfirmed" };
      }
    },
    close() {
      closed.abort();
      clearTimeout(quietTimer);
    },
  };
}

/** Changes only what's different in a store, so that only that is redrawn. */
export function mergeInto<Store extends object, Name extends keyof Store>(
  draft: Store,
  name: Name,
  value: Store[Name] & object,
): void {
  const before = draft[name];
  if (before) reconcile<object, object>(value, null)(before);
  else draft[name] = value;
}
