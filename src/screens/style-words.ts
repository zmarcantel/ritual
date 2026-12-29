import { settledNumber } from "../components/quantity.ts";
import { isInPercent } from "../drink/styled.ts";
import { STYLE_KEYS, type StyleChanges, type StyleKey, type Tweak } from "../kitchen/tweaks.ts";
import { milliliters } from "../kitchen/units.ts";
import { writtenVolume, type VolumeUnit } from "../kitchen/volume.ts";

const IS_DEGREES: Readonly<Record<StyleKey, boolean>> = {
  ratio: false,
  dose: false,
  brewTemperature: true,
  milkTemperature: true,
  milk: false,
  waterTemperature: true,
  water: false,
};
/** Before "+5°", and before "at 85°". */
const NAMES: Readonly<Record<StyleKey, string>> = {
  ratio: "",
  dose: "dose",
  brewTemperature: "brew",
  milkTemperature: "milk",
  milk: "milk",
  waterTemperature: "water",
  water: "water",
};

/** "+5°", "−25%", "85°" or "1:2.5". */
export function tweakInWords(key: StyleKey, { type, value }: Tweak, volumeUnit: VolumeUnit): string {
  if (type === "by") {
    const isPercent = isInPercent(key);
    const amount = Math.abs(isPercent ? Math.round(value) : value);
    return `${value < 0 ? "−" : "+"}${settledNumber(amount)}${IS_DEGREES[key] ? "°" : isPercent ? "%" : "g"}`;
  }
  if (key === "ratio") return `1:${settledNumber(value)}`;
  if (key === "water") return writtenVolume(milliliters(value), volumeUnit);
  return `${settledNumber(value)}${IS_DEGREES[key] ? "°" : "g"}`;
}

/** "1:2.5, milk +5°", or "Water at 85°". */
export function styleInWords(changes: StyleChanges, volumeUnit: VolumeUnit): string {
  const parts = STYLE_KEYS.flatMap((key) => {
    const tweak = changes[key];
    if (!tweak) return [];
    const at = tweak.type === "to" && IS_DEGREES[key] ? "at " : "";
    return [`${NAMES[key]} ${at}${tweakInWords(key, tweak, volumeUnit)}`.trim()];
  });
  const text = parts.join(", ");
  return text === "" ? "Nothing different" : text.charAt(0).toUpperCase() + text.slice(1);
}
