import { For } from "solid-js";
import { Part } from "../components/Part.tsx";
import { Segments } from "../components/Segments.tsx";
import { UNIT_CHOICES, type UnitChoices, type UnitKey } from "../components/units.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { Option } from "./Settings.tsx";

interface Row {
  readonly of: UnitKey;
  readonly name: string;
  readonly about: string;
  /** Here, a volume says that it's one, because coffee right above it can be in ounces of weight. */
  readonly isVolume?: boolean;
}
const IN_THE_CUP: readonly Row[] = [
  { of: "weight", name: "Coffee", about: "Dose and yield, and the scale's reading" },
  { of: "milk", name: "Milk", about: "What's in the pitcher, and how much a drink takes", isVolume: true },
  { of: "water", name: "Water and mugs", about: "Hot water, teas, and the sizes of mugs", isVolume: true },
];
const AT_THE_MACHINE: readonly Row[] = [
  { of: "temperature", name: "Temperature", about: "Brewing, steam, milk and water" },
  { of: "pressure", name: "Pressure", about: "During a shot, and on its chart" },
  { of: "tank", name: "Water tank", about: "How high the water stands" },
];

/** Only what's shown changes. What's saved, and what Decaid and the machine get, stays the same. */
export function UnitSettings() {
  return (
    <>
      <Part title="In the cup">
        <Rows rows={IN_THE_CUP} />
      </Part>
      <Part title="At the machine">
        <Rows rows={AT_THE_MACHINE} />
      </Part>
    </>
  );
}

function Rows(props: { readonly rows: readonly Row[] }) {
  const { preferences } = useKitchen();
  const choose = <Key extends UnitKey>(key: Key, unit: UnitChoices[Key]) =>
    preferences.change((now) => ({ ...now, units: { ...now.units, [key]: unit } }));
  return (
    <For each={props.rows}>
      {({ of, name, about, isVolume }) => (
        <Option name={name} about={about}>
          <Segments
            label={name}
            choices={UNIT_CHOICES[of].map((value) => ({ value, name: isVolume && value === "oz" ? "fl oz" : value }))}
            chosen={preferences.now.units[of]}
            onChoose={(unit) => choose(of, unit)}
          />
        </Option>
      )}
    </For>
  );
}
