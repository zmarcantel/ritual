import { createEffect, createSignal, untrack } from "solid-js";
import type { Station } from "../station/station.ts";

/** The first change is sent at once, and after that at most one in this time. */
export const KEEP_EVERY_MS = 200;

/** Something of Ritual's own, which Decaid keeps. */
export interface Kept<T extends object> {
  readonly now: T;
  change(update: (now: T) => T): void;
}

/**
 * `read` makes something whole out of what was kept, however old it is, or whatever somebody else put there. Until Decaid has
 * answered, it's `initial`. A change that's made before that is made again to what Decaid had.
 *
 * A change is sent at once, because whoever pressed a button may leave right after it. A dial makes many, so those that come soon after
 * wait their turn, and then only the last is sent.
 */
export function createKept<T extends object>(
  station: Station,
  name: string,
  initial: T,
  read: (kept: Parts, initial: T) => T,
): Kept<T> {
  // Solid applies a change a moment later, so what the code goes by is here too.
  let latest = initial;
  let hasLoaded = false;
  let early: ((now: T) => T)[] = [];
  let isUnsaved = false;
  let isSending = false;
  let isOutdated = false;
  const [now, setNow] = createSignal<{ readonly value: T }>({ value: initial });

  function show(value: T): void {
    latest = value;
    setNow({ value });
  }
  function keep(): void {
    isUnsaved = true;
    isOutdated = true;
    if (!isSending) void send();
  }
  async function send(): Promise<void> {
    isSending = true;
    // One tap can make several changes.
    await Promise.resolve();
    do {
      isOutdated = false;
      const pause = new Promise((resolve) => setTimeout(resolve, KEEP_EVERY_MS));
      const result = await station.store.keep(name, latest);
      isUnsaved = isOutdated || result.type !== "done";
      // It stays on screen, and is kept once there's a connection again.
      if (result.type !== "done") console.error(`Decaid didn't keep ${name}:`, result);
      await pause;
    } while (isOutdated);
    isSending = false;
  }

  createEffect(
    () => station.store.all,
    (all) => {
      if (!all) return;
      hasLoaded = true;
      if (isUnsaved && early.length === 0) return keep();
      const kept = all[name];
      const updates = early;
      early = [];
      const start = isParts(kept) ? read(kept, initial) : initial;
      show(updates.reduce((value, update) => update(value), start));
      if (updates.length > 0) keep();
    },
  );

  return {
    get now() {
      return now().value;
    },
    change(update) {
      show(untrack(() => update(latest)));
      if (hasLoaded) keep();
      else early.push(update);
    },
  };
}

/** What was kept, of which nothing is sure. */
export type Parts = Readonly<Record<string, unknown>>;
export const isParts = (value: unknown): value is Parts =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Each value of `initial`, or the one that was kept, if that's the same sort of thing. */
export function readFlat<T extends object>(kept: Parts, initial: T): T {
  const read = ([name, value]: [string, unknown]) => [name, typeof kept[name] === typeof value ? kept[name] : value];
  return Object.fromEntries(Object.entries(initial).map(read)) as T;
}

/** What can be read of a list. `undefined` if it isn't one, or if nothing is left. */
export function readList<T>(kept: unknown, read: (item: Parts) => T | undefined): readonly T[] | undefined {
  if (!Array.isArray(kept)) return undefined;
  const items = kept
    .filter(isParts)
    .map(read)
    .filter((item) => item !== undefined);
  return items.length > 0 ? items : undefined;
}
