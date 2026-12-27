import { createEffect, onCleanup } from "solid-js";
import type { SettingsChange } from "../station/machine.ts";
import { isMaking } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";
import { SEND_AFTER_MS } from "./draft.ts";

export const TRY_AGAIN_MS = 3_000;

/**
 * Keeps the machine set to what the next tap on its group head should make, because nobody presses a button on the tablet
 * first. It only speaks up when what's `wanted` changes, or for another machine. If another skin changes the machine meanwhile, that
 * stays, or the two would argue forever.
 */
export function tellMachine(station: Station, wanted: () => SettingsChange): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let told: string | undefined;
  const isBusy = () => {
    const state = station.machine?.readings?.state;
    return state !== undefined && isMaking(state);
  };
  createEffect(
    () => {
      // Not while it's running. It hears of it right after.
      const canHear = station.machine?.settings !== undefined && !isBusy();
      return canHear ? JSON.stringify([station.machine?.id, wanted()]) : undefined;
    },
    (message) => {
      clearTimeout(timer);
      if (message !== undefined && message !== told) timer = setTimeout(() => void tell(message), SEND_AFTER_MS);
    },
  );
  async function tell(message: string): Promise<void> {
    const [, change] = JSON.parse(message) as [unknown, SettingsChange];
    const result = await station.machine?.changeSettings(change);
    if (result?.type === "done") told = message;
    else timer = setTimeout(() => void tell(message), TRY_AGAIN_MS);
  }
  onCleanup(() => clearTimeout(timer));
}
