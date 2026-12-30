import { useKitchen } from "../kitchen/kitchen.ts";
import type { Kind, KindName } from "../components/units.ts";
import { chosenMilk } from "../kitchen/milks.ts";

/** Milk is shown by weight or by volume, so its numbers need the milk that's in use. */
export function useKindOf(): (name: KindName) => Kind {
  const { milks } = useKitchen();
  return (name) => (name === "milk" ? chosenMilk(milks.now) : name);
}
