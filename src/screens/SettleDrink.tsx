import { createSignal, Show, untrack } from "solid-js";
import { Comparison } from "../components/Comparison.tsx";
import { Pill } from "../components/Pill.tsx";
import { useUnits, type Kind } from "../components/units.ts";
import { Strip } from "../components/Strip.tsx";
import { useSharing, type ChangedDrink, type SharedField } from "../drink/sharing.ts";
import { useShelf } from "../drink/shelf.ts";
import { aboutDrink } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";

/** For a favorite drink that another app changed. Whoever leaves it makes the drink with Ritual's values. */
export function SettleDrink() {
  const sharing = useSharing();
  const { drinks } = useKitchen();
  const [opened, setOpened] = createSignal<ChangedDrink>();
  return (
    <>
      <Show when={sharing.changed}>
        {(changed) => (
          <Strip actions={<Pill onPress={() => setOpened(changed())}>See changes</Pill>}>
            Another app changed your {aboutDrink(drinks.now, changed().kind).name}.
          </Strip>
        )}
      </Show>
      <Show when={opened()}>{(changed) => <Which changed={changed()} onClose={() => setOpened(undefined)} />}</Show>
    </>
  );
}

const ABOUT: Readonly<Record<SharedField, { readonly name: string; readonly kind: Kind }>> = {
  profile: { name: "Profile", kind: "none" },
  dose: { name: "Dose", kind: "weight" },
  grind: { name: "Grind", kind: "none" },
  targetYield: { name: "Yield", kind: "weight" },
  temperature: { name: "Temperature", kind: "temperature" },
  steamTime: { name: "Steam time", kind: "s" },
  steamFlow: { name: "Steam flow", kind: "ml/s" },
  steamTemperature: { name: "Steam", kind: "temperature" },
  waterAmount: { name: "Water", kind: "water" },
  waterTemperature: { name: "Water temperature", kind: "temperature" },
  waterFlow: { name: "Water flow", kind: "ml/s" },
};

function Which(props: { readonly changed: ChangedDrink; readonly onClose: () => void }) {
  const sharing = useSharing();
  const shelf = useShelf();
  const { drinks } = useKitchen();
  const units = useUnits();
  // A choice shouldn't change under somebody's finger.
  const changed = untrack(() => props.changed);
  const write = (field: SharedField, value: number | string | undefined) => {
    if (value === undefined) return "Nothing";
    if (typeof value === "string") return value;
    return units.written(ABOUT[field].kind, value);
  };
  return (
    <Comparison
      title={`${aboutDrink(drinks.now, changed.kind).name} with ${shelf.nameOf(changed.coffee)}`}
      differences={changed.changes.map(({ field, ritual, other }) => ({
        name: ABOUT[field].name,
        ritual: write(field, ritual),
        // Its steps were changed, and it kept its name.
        other: field === "profile" && ritual === other ? `${write(field, other)}, changed` : write(field, other),
      }))}
      use={(side) => sharing.use(changed, side)}
      onClose={() => props.onClose()}
    />
  );
}
