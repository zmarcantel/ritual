import type { Transport } from "../decaid/transport.ts";
import { numberOf } from "./number-of.ts";

/** The tablet's screen, which only Decaid can change. */
export interface Display {
  /**
   * As dark as it goes, or as it was. Decaid itself goes back to that when the machine wakes, but only from 0, so a dark screen
   * always ends, whatever happens to Ritual.
   */
  dim(isDim: boolean): void;
  /** Stops the tablet from turning the screen off. Then it could stop Decaid too, and nothing would wake the machine. */
  keepOn(isOn: boolean): void;
}

/** Decaid's number for leaving it to the tablet. */
const AS_THE_TABLET_WANTS = 100;

export function createDisplay(transport: Transport): Display {
  let before = AS_THE_TABLET_WANTS;
  let isKeptOn = false;
  /** One after another, so that the last one that was asked for is also the last that Decaid hears. */
  let last: Promise<void> = Promise.resolve();
  const next = (what: () => Promise<void>) => void (last = last.then(what));
  const set = (brightness: number) => transport.request("PUT /api/v1/display/brightness", { body: { brightness } });

  return {
    dim: (isDim) =>
      next(async () => {
        const answer = await transport.request("GET /api/v1/display");
        const now = answer.type === "ok" ? numberOf(answer.body?.requestedBrightness) : undefined;
        if (now === undefined || (now === 0) === isDim) return;
        if (isDim) before = now;
        await set(isDim ? 0 : before);
      }),
    keepOn(isOn) {
      if (isOn === isKeptOn) return;
      isKeptOn = isOn;
      next(async () => {
        await transport.request(isOn ? "POST /api/v1/display/wakelock" : "DELETE /api/v1/display/wakelock");
      });
    },
  };
}
