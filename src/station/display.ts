import type { Transport } from "../decaid/transport.ts";
import { numberOf } from "./number-of.ts";

/** The tablet's screen, which only Decaid can change. */
export interface Display {
  /** What was last asked of Decaid. At `AS_THE_TABLET_WANTS`, it's up to the tablet. */
  brightness(): Promise<number | undefined>;
  setBrightness(brightness: number): Promise<void>;
  /** Stops the tablet from turning the screen off. Then it could stop Decaid too, and nothing would wake the machine. */
  keepOn(isOn: boolean): void;
}

/** In percent, as all of these. Decaid's way of not having a say. */
export const AS_THE_TABLET_WANTS = 100;

/** One more would be `AS_THE_TABLET_WANTS`. */
export const BRIGHTEST = 99;

export function createDisplay(transport: Transport): Display {
  let isKeptOn = false;
  /** One after another, so that the last one that was asked for is also the last that Decaid hears. */
  let last: Promise<unknown> = Promise.resolve();
  function next<T>(what: () => Promise<T>): Promise<T> {
    const result = last.then(what);
    last = result;
    return result;
  }

  return {
    brightness: () =>
      next(async () => {
        const answer = await transport.request("GET /api/v1/display");
        return answer.type === "ok" ? numberOf(answer.body?.requestedBrightness) : undefined;
      }),
    setBrightness: (brightness) =>
      next(async () => {
        await transport.request("PUT /api/v1/display/brightness", { body: { brightness } });
      }),
    keepOn(isOn) {
      if (isOn === isKeptOn) return;
      isKeptOn = isOn;
      void next(async () => {
        await transport.request(isOn ? "POST /api/v1/display/wakelock" : "DELETE /api/v1/display/wakelock");
      });
    },
  };
}
