import { useKitchen } from "../kitchen/kitchen.ts";
import { inVolume, type Kind, type KindName } from "../components/units.ts";
import { chosenMilk } from "../kitchen/milks.ts";

/** Milk is counted by its weight, so its numbers need the milk that's in use. */
export function useKindOf(): (name: KindName) => Kind {
  const { milks } = useKitchen();
  return (name) => {
    if (name === "pitcher") return chosenMilk(milks.now);
    return name === "milk" ? inVolume(chosenMilk(milks.now)) : name;
  };
}
