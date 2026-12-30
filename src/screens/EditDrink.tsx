import { createMemo, createSignal, For, Show, untrack } from "solid-js";
import { CupPicture } from "../components/CupPicture.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import type { KindName } from "../components/units.ts";
import { useKindOf } from "./kind-of.ts";
import type { Range } from "../components/range.ts";
import { Sheet } from "../components/Sheet.tsx";
import { useDrink } from "../drink/drink.ts";
import { DOSES, TEMPERATURES, yieldFor, YIELDS } from "../drink/recipe.ts";
import { useUnsaved, type Editable, type EditKey, type Edits, type Source } from "../drink/unsaved.ts";
import { CHOCOLATE_AMOUNTS, MILK_AMOUNTS, WATER_IN_DRINK } from "../kitchen/drinks.ts";
import { MILK_TARGETS } from "../kitchen/milks.ts";
import { WATER_TEMPERATURES } from "../kitchen/teas.ts";
import { useSourceName } from "./source-names.ts";
import { GrindValue, NumberValue, Values } from "./Values.tsx";

type NumberKey = Exclude<EditKey, "grind">;
const ABOUT: Readonly<Record<NumberKey, { readonly name: string; readonly kind: KindName; readonly range: Range }>> = {
  dose: { name: "Dose", kind: "weight", range: DOSES },
  targetYield: { name: "Yield", kind: "weight", range: YIELDS },
  temperature: { name: "Temp", kind: "temperature", range: TEMPERATURES },
  chocolate: { name: "Chocolate", kind: "weight", range: CHOCOLATE_AMOUNTS },
  milk: { name: "Milk", kind: "milk", range: MILK_AMOUNTS },
  milkTemperature: { name: "Temp", kind: "temperature", range: MILK_TARGETS },
  waterAmount: { name: "Water", kind: "water", range: WATER_IN_DRINK },
  waterTemperature: { name: "Temp", kind: "temperature", range: WATER_TEMPERATURES },
};
/** Who else gets it. Nobody can guess that from the name alone. */
const FOR: Readonly<Record<Source["type"], string>> = {
  coffee: "In every drink with this coffee",
  coffeeInDrink: "Only this coffee in this drink",
  drink: "With any coffee",
  milk: "In every drink with this milk",
  pitcher: "In every drink with milk",
  style: "In every drink with this style",
};

/** After tasting it: what should be different from now on. What's shown is what's saved, wherever each of them belongs. */
export function EditDrink(props: { readonly onClose: () => void }) {
  const unsaved = useUnsaved();
  const nameOf = useSourceName();
  /** Saving them changes them, and the form stays as it is until it's gone. */
  const all = untrack(() => unsaved.editable);
  const [edits, setEdits] = createSignal<Edits>(Object.fromEntries(all.map(({ key, now }) => [key, now])));
  const parts = untrack(() =>
    [...new Set(all.map(({ source }) => nameOf(source)))].map((name) => ({
      name,
      values: all.filter(({ source }) => nameOf(source) === name),
    })),
  );
  const saved = (key: EditKey) => all.find((each) => each.key === key)?.saved;
  const number = (value: Editable["now"]) => (typeof value === "number" ? value : 0);
  /** What's saved, with this dose. The yield follows it. */
  const usualYield = createMemo(() => {
    const dose = number(all.find(({ key }) => key === "dose")?.now);
    const targetYield = number(saved("targetYield"));
    return dose ? yieldFor({ dose, targetYield }, number(edits().dose)) : targetYield;
  });
  function change(key: EditKey, value: Editable["now"]): void {
    setEdits((now) => {
      if (key !== "dose" || !number(now.dose)) return { ...now, [key]: value };
      const before = { dose: number(now.dose), targetYield: number(now.targetYield) };
      return { ...now, dose: value, targetYield: yieldFor(before, number(value)) };
    });
  }
  function save(): void {
    unsaved.saveEdits(edits());
    props.onClose();
  }
  return (
    <Sheet
      title="Update and save"
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Pill isMain onPress={save}>
            Save
          </Pill>
        </>
      }
    >
      <For each={parts}>
        {({ name, values }) => (
          <Part
            title={`Save to ${name}`}
            detail={FOR[values[0]!.source.type]}
            picture={<Picture of={values[0]!.source} />}
          >
            <Values>
              <For each={values}>
                {({ key }) => (
                  <Value
                    of={key}
                    value={edits()[key]}
                    was={key === "targetYield" ? usualYield() : saved(key)}
                    onChange={(value) => change(key, value)}
                  />
                )}
              </For>
            </Values>
          </Part>
        )}
      </For>
    </Sheet>
  );
}

function Picture(props: { readonly of: Source }) {
  const drink = useDrink();
  const icon = (): IconName | undefined => {
    switch (props.of.type) {
      case "coffee":
      case "coffeeInDrink":
        return "coffee";
      case "milk":
      case "pitcher":
        return "pitcher";
      case "style":
        return "sliders";
      case "drink":
        return undefined;
    }
  };
  return (
    <Show when={icon()} fallback={<CupPicture cup={drink.about.cup} />}>
      {(name) => <Icon name={name()} size={20} />}
    </Show>
  );
}

interface Props {
  readonly of: EditKey;
  readonly value: Editable["now"];
  readonly was: Editable["now"];
  readonly onChange: (value: number | string | undefined) => void;
}

function Value(props: Props) {
  const kindOf = useKindOf();
  const text = (value: Editable["now"]) => (value === undefined ? undefined : String(value));
  const number = (value: Editable["now"]) => (typeof value === "number" ? value : 0);
  const about = () => ABOUT[props.of as NumberKey];
  return (
    <Show
      when={props.of !== "grind"}
      fallback={
        <GrindValue value={text(props.value)} was={text(props.was)} onChange={(value) => props.onChange(value)} />
      }
    >
      <NumberValue
        name={about().name}
        value={number(props.value)}
        was={number(props.was)}
        kind={kindOf(about().kind)}
        range={about().range}
        onChange={(value) => props.onChange(value)}
      />
    </Show>
  );
}
