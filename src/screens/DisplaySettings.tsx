import { For } from "solid-js";
import { Part } from "../components/Part.tsx";
import { Segments } from "../components/Segments.tsx";
import { UNIT_CHOICES, type UnitChoices, type UnitKey } from "../components/units.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { useTheme } from "../theme/theme.ts";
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
  { of: "milk", name: "Milk", about: "What's in the pitcher", isVolume: true },
  { of: "water", name: "Water and mugs", about: "Hot water, teas, and the sizes of mugs", isVolume: true },
];
const AT_THE_MACHINE: readonly Row[] = [
  { of: "temperature", name: "Temperature", about: "Brewing, steam, milk and water" },
  { of: "pressure", name: "Pressure", about: "During a shot, and on its chart" },
  { of: "tank", name: "Water tank", about: "How high the water stands" },
];

/** How things are shown. A unit changes nothing that's saved, or that Decaid and the machine get. */
export function DisplaySettings() {
  const theme = useTheme();
  return (
    <>
      <Part title="Look">
        <Option name="Theme">
          <Segments
            label="Theme"
            choices={[
              { value: "dark", name: "Dark" },
              { value: "light", name: "Light" },
            ]}
            chosen={theme.theme}
            onChoose={(look) => theme.choose(look)}
          />
        </Option>
      </Part>
      <Part title="Units in the cup">
        <Rows rows={IN_THE_CUP} />
      </Part>
      <Part title="Units at the machine">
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
