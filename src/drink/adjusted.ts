// Dials of something that isn't a drink: the steam and the teas, each on a tab of its own. The guide's page on saving has the rules.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { SteamSettings } from "../kitchen/steaming.ts";

/** Values that somebody turned, on top of those that are saved. They count from the first turn, and stay until another one or a break. */
export interface Adjusted<T extends object> {
  readonly now: T;
  turn(part: Partial<T>): void;
  /** For a dial: what the value was, and whether it isn't saved. */
  about<K extends keyof T>(field: K): { readonly was: T[K] | undefined; readonly isUnsaved: boolean };
  readonly isChanged: boolean;
  save(): void;
  /** Takes back the last save, until something else is turned. */
  readonly undo: (() => void) | undefined;
  /** For when somebody leaves: nobody wants to take back what they saved an hour ago. */
  keepSaved(): void;
  /** Goes back to what's saved. */
  forget(): void;
}

/** `idOf` tells one from another, such as two teas. What was turned for one is gone with the other. */
export function createAdjusted<T extends object>(
  saved: () => T,
  save: (part: Partial<T>) => void,
  idOf: (one: T) => string = () => "",
): Adjusted<T> {
  const [turned, setTurned] = createSignal<{ readonly part: Partial<T> }>({ part: {} });
  const [undo, setUndo] = createSignal<() => void>();
  const now = createMemo((): T => ({ ...saved(), ...turned().part }));
  const changed = createMemo(() => {
    const before = saved();
    const { part } = turned();
    return (Object.keys(part) as (keyof T)[]).filter((field) => part[field] !== before[field]);
  });
  function forget(): void {
    setTurned({ part: {} });
    setUndo(undefined);
  }
  // A memo, because an effect runs again whenever `saved` changes, also when it's still the same one.
  const id = createMemo(() => idOf(saved()));
  createEffect(id, forget, { defer: true });
  return {
    get now() {
      return now();
    },
    turn(part) {
      setUndo(undefined);
      setTurned((before) => ({ part: { ...before.part, ...part } }));
    },
    about(field) {
      const isUnsaved = changed().includes(field);
      return { was: isUnsaved ? saved()[field] : undefined, isUnsaved };
    },
    get isChanged() {
      return changed().length > 0;
    },
    save: () =>
      untrack(() => {
        const fields = changed();
        const pick = (from: T) => Object.fromEntries(fields.map((field) => [field, from[field]])) as Partial<T>;
        if (fields.length === 0) return;
        const before = pick(saved());
        save(pick(now()));
        // Setting a signal to a function would call it.
        setUndo(() => () => {
          // What was turned is still there, so it's unsaved again.
          save(before);
          setUndo(undefined);
        });
      }),
    get undo() {
      return undo();
    },
    keepSaved() {
      setUndo(undefined);
    },
    forget,
  };
}

/** The steam on the Steam tab, which belongs to no drink. */
export const createPlainSteam = ({ steam }: Kitchen): Adjusted<SteamSettings> =>
  createAdjusted(
    () => steam.now,
    (part) => steam.change((now) => ({ ...now, ...part })),
  );
export const PlainSteamContext = createContext<Adjusted<SteamSettings>>();
export const usePlainSteam = (): Adjusted<SteamSettings> => useContext(PlainSteamContext);
