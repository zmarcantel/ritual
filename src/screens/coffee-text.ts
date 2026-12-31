// What the forms about coffees have in common: what's typed in them, and saving it.

import { createCommand } from "../components/command.ts";
import type { Coffee, CoffeeChange, CoffeeNames } from "../station/coffees.ts";
import type { CommandResult } from "../station/command.ts";

/** Runs it, and closes the form if that worked. */
export function createSaving(save: () => Promise<CommandResult>, onDone: () => void) {
  return createCommand(async () => {
    const result = await save();
    if (result.type === "done") onDone();
    return result;
  });
}

export const trimmed = ({ roaster, name }: CoffeeNames): CoffeeNames => ({
  roaster: roaster.trim(),
  name: name.trim(),
});
export const isNamed = (names: CoffeeNames) => names.roaster.trim() !== "" && names.name.trim() !== "";

/** What's typed about the beans, for whoever wants to keep that. */
export type BeanText = Readonly<Record<"country" | "region" | "processing" | "variety" | "notes", string>>;
export const beanText = ({ country, region, processing, variety, notes }: Coffee): BeanText => ({
  country: country ?? "",
  region: region ?? "",
  processing: processing ?? "",
  variety: variety.join(", "),
  notes: notes ?? "",
});

/** "Caturra, Gesha" as a list. */
export const partsOf = (text: string): readonly string[] => text.split(",").flatMap((part) => part.trim() || []);

/** Only what somebody changed, so that nothing another app wrote is written again in our words. */
export function beanChange(before: BeanText, now: BeanText): CoffeeChange {
  const changed = (key: keyof BeanText) => {
    const text = now[key].trim();
    return text === before[key].trim() ? undefined : text || null;
  };
  const variety = changed("variety");
  const names = variety ? partsOf(variety) : [];
  const change = {
    country: changed("country"),
    region: changed("region"),
    processing: changed("processing"),
    variety: names.length > 0 ? names : variety === undefined ? undefined : null,
    notes: changed("notes"),
  };
  return Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined));
}
