import { createSignal, For, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Part } from "../components/Part.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Switch } from "../components/Switch.tsx";
import { UNIT_CHOICES, type UnitChoices, type UnitKey } from "../components/units.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { useTheme } from "../theme/theme.ts";
import { useStation } from "../station/context.ts";
import { createSaving } from "./coffee-text.ts";
import styles from "./DisplaySettings.module.css";
import { Problem } from "./Problem.tsx";
import { Option } from "./Settings.tsx";

interface Row {
  readonly of: UnitKey;
  readonly name: string;
  readonly about: string;
  /** Here, a volume says that it's one, because coffee right above it can be in ounces of weight. */
  readonly isVolume?: boolean;
}
const COFFEE_AND_WATER: readonly Row[] = [
  { of: "weight", name: "Coffee", about: "Dose and yield, and the scale's reading" },
  { of: "water", name: "Water and mugs", about: "Hot water, teas, and the sizes of mugs", isVolume: true },
];
const MILK: readonly Row[] = [
  { of: "milk", name: "In the pitcher", about: "What you pour and steam", isVolume: true },
  { of: "drinkMilk", name: "In the drink", about: "What goes into the cup", isVolume: true },
];
const AT_THE_MACHINE: readonly Row[] = [
  { of: "temperature", name: "Temperature", about: "Brewing, steam, milk, and water" },
  { of: "pressure", name: "Pressure", about: "During a shot, and on its chart" },
  { of: "tank", name: "Water tank", about: "How high the water stands" },
];

/** How things are shown. A unit changes nothing that's saved, or that Decaid and the machine get. */
export function DisplaySettings() {
  const theme = useTheme();
  const { preferences } = useKitchen();
  return (
    <>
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
      <Option name="Bag pictures" about="Drawn from a scan of the bag">
        <div class={styles.pictures}>
          <RemovePictures />
          <Switch
            label="Bag pictures"
            hidesLabel
            isOn={preferences.now.bagPictures}
            onChange={(bagPictures) => preferences.change((now) => ({ ...now, bagPictures }))}
          />
        </div>
      </Option>
      <Part title="Coffee and water">
        <Rows rows={COFFEE_AND_WATER} />
      </Part>
      <Part title="Milk">
        <Rows rows={MILK} />
      </Part>
      <Part title="At the machine">
        <Rows rows={AT_THE_MACHINE} />
      </Part>
    </>
  );
}

/** Only while there's something to remove, also with the pictures off. */
function RemovePictures() {
  const { coffees } = useStation();
  const [isAsking, setIsAsking] = createSignal(false);
  const close = () => setIsAsking(false);
  const removing = createSaving(() => coffees.removeLooks(), close);
  const hasAny = () => [...(coffees.all ?? []), ...coffees.removed].some(({ look }) => look !== undefined);
  return (
    <>
      <Show when={hasAny()}>
        <Pill isRisky onPress={() => setIsAsking(true)}>
          Remove all
        </Pill>
      </Show>
      <Show when={isAsking()}>
        <Sheet
          title="Remove all bag pictures?"
          onClose={close}
          actions={
            <>
              <Problem text={removing.problem()} />
              <Pill onPress={close}>Cancel</Pill>
              <Pill isRisky isDisabled={removing.isBusy()} onPress={removing.run}>
                Remove all
              </Pill>
            </>
          }
        >
          <p>Every coffee loses its picture. This can't be undone.</p>
        </Sheet>
      </Show>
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
