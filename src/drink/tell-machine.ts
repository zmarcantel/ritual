import { createEffect, onCleanup, untrack } from "solid-js";
import type { CommandResult } from "../station/command.ts";
import type { SettingsChange } from "../station/machine.ts";
import { createLimited } from "../station/limited.ts";
import { isMaking } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";

export const TRY_AGAIN_MS = 3_000;

/**
 * Keeps the machine set to what the next tap on its group head should make, because nobody presses a button on the tablet
 * first.
 */
export function tellMachine(station: Station, wanted: () => SettingsChange): void {
  createTelling(
    station,
    () => (station.machine?.settings === undefined ? undefined : wanted()),
    async (change) => (await untrack(() => station.machine)?.changeSettings(change)) ?? { type: "unreachable" },
  );
}

/**
 * It only speaks up when what's `wanted` changes, or for another machine. If another skin changes the machine meanwhile, that
 * stays, or the two would argue forever.
 */
export function createTelling<T extends object>(
  station: Station,
  wanted: () => T | undefined,
  send: (wanted: T) => Promise<CommandResult>,
): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let message: string | undefined;
  let told: string | undefined;
  const isBusy = () => {
    const state = station.machine?.readings?.state;
    return state !== undefined && isMaking(state);
  };
  createEffect(
    () => {
      // Not while it's running. It hears of it right after. And not before Ritual knows its own settings, or it would hear the first ones.
      const now = station.machine && station.store.all && !isBusy() ? wanted() : undefined;
      return now && JSON.stringify([station.machine?.id, now]);
    },
    (next) => {
      message = next;
      sayIt();
    },
  );
  const sayIt = createLimited(() => {
    clearTimeout(timer);
    return message === undefined || message === told ? undefined : say(message);
  });
  async function say(saying: string): Promise<void> {
    const [, now] = JSON.parse(saying) as [unknown, T];
    const result = await send(now);
    if (result.type === "done") told = saying;
    else timer = setTimeout(sayIt, TRY_AGAIN_MS);
  }
  onCleanup(() => {
    message = undefined;
    clearTimeout(timer);
  });
}
