import { createEffect, createSignal, untrack } from "solid-js";
import type { Station } from "../station/station.ts";

/** Changes come in bursts, from a dial. Only what's still there after this long is kept. */
export const KEEP_AFTER_MS = 500;

/** Something of Ritual's own, which Decaid keeps. */
export interface Kept<T extends object> {
  readonly now: T;
  change(update: (now: T) => T): void;
}

/**
 * `read` makes something whole out of what was kept, however old it is, or whatever somebody else put there. Until Decaid has
 * answered, it's `initial`. A change that's made before that is made again to what Decaid had.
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  const [now, setNow] = createSignal<{ readonly value: T }>({ value: initial });

  function show(value: T): void {
    latest = value;
    setNow({ value });
  }
  function keepSoon(): void {
    isUnsaved = true;
    clearTimeout(timer);
    timer = setTimeout(() => void keep(), KEEP_AFTER_MS);
  }
  async function keep(): Promise<void> {
    const sent = latest;
    const result = await station.store.keep(name, sent);
    if (result.type === "done" && sent === latest) isUnsaved = false;
    // It stays on screen, and is kept once there's a connection again.
    else if (result.type !== "done") console.error(`Decaid didn't keep ${name}:`, result);
  }

  createEffect(
    () => station.store.all,
    (all) => {
      if (!all) return;
      hasLoaded = true;
      if (isUnsaved && early.length === 0) return keepSoon();
      const kept = all[name];
      const updates = early;
      early = [];
      const start = isParts(kept) ? read(kept, initial) : initial;
      show(updates.reduce((value, update) => update(value), start));
      if (updates.length > 0) keepSoon();
    },
  );

  return {
    get now() {
      return now().value;
    },
    change(update) {
      show(untrack(() => update(latest)));
      if (hasLoaded) keepSoon();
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
