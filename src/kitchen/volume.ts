import { milliliters, type Milliliters } from "./units.ts";
import { ML_IN_OUNCE, type UnitChoices } from "../components/units.ts";

/** What people here count water in. Ritual itself always counts in ml. */
export type VolumeUnit = UnitChoices["water"];

export const toMl = (value: number, unit: VolumeUnit): Milliliters =>
  milliliters(unit === "oz" ? value * ML_IN_OUNCE : value);
