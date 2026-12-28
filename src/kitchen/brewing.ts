import { NOTHING_LANDS, type NothingLands } from "../station/guard.ts";
import type { Parts } from "./kept.ts";

export interface BrewingOptions {
  /** What Ritual does with a shot when nothing lands on the scale. */
  readonly whenNothingLands: NothingLands;
}

export const BREWING_OPTIONS: BrewingOptions = { whenNothingLands: "stop" };

export const readBrewing = ({ whenNothingLands }: Parts, initial: BrewingOptions): BrewingOptions => ({
  whenNothingLands: NOTHING_LANDS.find((way) => way === whenNothingLands) ?? initial.whenNothingLands,
});
