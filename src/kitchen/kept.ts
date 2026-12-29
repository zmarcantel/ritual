import { createEffect, createSignal, untrack } from "solid-js";
import { createLimited } from "../station/limited.ts";
import type { Station } from "../station/station.ts";

export const TRY_AGAIN_MS = 3_000;

/** Whether Decaid has what's on screen. It's `waiting` while there's no answer, and `refused` after it went back to what Decaid has. */
export type Saving = "saved" | "waiting" | "refused";

/** Something of Ritual's own, which Decaid keeps. */
export interface Kept<T extends object> {
  readonly now: T;
  readonly saving: Saving;
  change(update: (now: T) => T): void;
}

/**
 * `read` makes something whole out of what was kept, however old it is, or whatever somebody else put there. Until Decaid has
 * answered, it's `initial`. A change that's made before that is made again to what Decaid had.
 *
 * If Decaid says no, it's back to what Decaid had. Without an answer nothing is lost yet, so it stays, and is sent again until there is one.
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
  /** What Decaid has for sure. */
  let confirmed = initial;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const [now, setNow] = createSignal<{ readonly value: T }>({ value: initial });
  const [saving, setSaving] = createSignal<Saving>("saved");

  function show(value: T): void {
    latest = value;
    setNow({ value });
  }
  function keep(): void {
    isUnsaved = true;
    send();
  }
  const send = createLimited(async () => {
    clearTimeout(timer);
    const sent = latest;
    const result = await station.store.keep(name, sent);
    const isLatest = sent === latest;
    if (result.type === "done") {
      confirmed = sent;
      if (isLatest) isUnsaved = false;
      setSaving("saved");
    } else if (result.type === "refused") {
      console.error(`Decaid didn't keep ${name}:`, result.reason);
      // What was changed meanwhile is sent next, and may be all right.
      if (!isLatest) return;
      isUnsaved = false;
      show(confirmed);
      setSaving("refused");
    } else {
      setSaving("waiting");
      timer = setTimeout(send, TRY_AGAIN_MS);
    }
  });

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
      confirmed = start;
      show(updates.reduce((value, update) => update(value), start));
      if (updates.length > 0) keep();
    },
  );

  return {
    get now() {
      return now().value;
    },
    get saving() {
      return saving();
    },
    change(update) {
      // It has been seen, and this is another one.
      if (untrack(saving) === "refused") setSaving("saved");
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
