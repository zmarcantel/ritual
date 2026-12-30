import { settledNumber } from "../components/quantity.ts";
import { isInPercent } from "../drink/styled.ts";
import { STYLE_KEYS, type StyleChanges, type StyleKey, type Tweak } from "../kitchen/tweaks.ts";
import type { Kind, KindName, Units } from "../components/units.ts";

const KINDS: Readonly<Record<StyleKey, KindName>> = {
  ratio: "none",
  dose: "weight",
  brewTemperature: "temperature",
  milkTemperature: "temperature",
  milk: "milk",
  waterTemperature: "temperature",
  water: "water",
};
const isDegrees = (key: StyleKey) => KINDS[key] === "temperature";

/** What the number of a change is of. "+5°" isn't a temperature, but how much warmer something is. */
export function tweakKind(key: StyleKey, type: Tweak["type"], kindOf: (name: KindName) => Kind): Kind {
  if (type === "to") return kindOf(KINDS[key]);
  if (isInPercent(key)) return "%";
  return isDegrees(key) ? "warmer" : kindOf(KINDS[key]);
}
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
export function tweakInWords(
  key: StyleKey,
  { type, value }: Tweak,
  units: Units,
  kindOf: (name: KindName) => Kind,
): string {
  const kind = tweakKind(key, type, kindOf);
  if (type === "by") {
    const amount = Math.abs(kind === "%" ? Math.round(value) : value);
    return `${value < 0 ? "−" : "+"}${units.written(kind, amount)}`;
  }
  return key === "ratio" ? `1:${settledNumber(value)}` : units.written(kind, value);
}

/** "1:2.5, milk +5°", or "Water at 85°". */
export function styleInWords(changes: StyleChanges, units: Units, kindOf: (name: KindName) => Kind): string {
  const parts = STYLE_KEYS.flatMap((key) => {
    const tweak = changes[key];
    if (!tweak) return [];
    const at = tweak.type === "to" && isDegrees(key) ? "at " : "";
    return [`${NAMES[key]} ${at}${tweakInWords(key, tweak, units, kindOf)}`.trim()];
  });
  const text = parts.join(", ");
  return text === "" ? "Nothing different" : text.charAt(0).toUpperCase() + text.slice(1);
}
