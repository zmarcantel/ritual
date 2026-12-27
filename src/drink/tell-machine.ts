import { createEffect, onCleanup, untrack } from "solid-js";
import type { CommandResult } from "../station/command.ts";
import type { SettingsChange } from "../station/machine.ts";
import { isMaking } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";
import { SEND_AFTER_MS } from "./draft.ts";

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
  let told: string | undefined;
  const isBusy = () => {
    const state = station.machine?.readings?.state;
    return state !== undefined && isMaking(state);
  };
  createEffect(
    () => {
      // Not while it's running. It hears of it right after.
      const now = station.machine && !isBusy() ? wanted() : undefined;
      return now && JSON.stringify([station.machine?.id, now]);
    },
    (message) => {
      clearTimeout(timer);
      if (message !== undefined && message !== told) timer = setTimeout(() => void say(message), SEND_AFTER_MS);
    },
  );
  async function say(message: string): Promise<void> {
    const [, now] = JSON.parse(message) as [unknown, T];
    const result = await send(now);
    if (result.type === "done") told = message;
    else timer = setTimeout(() => void say(message), TRY_AGAIN_MS);
  }
  onCleanup(() => clearTimeout(timer));
}
