import { createSignal, For, Show } from "solid-js";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { useUnits } from "../components/units.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { Milk } from "../kitchen/milks.ts";
import { EXTRA_TIMES, extraTime, type SteamOptions } from "../kitchen/steaming.ts";
import { AddMilk, EditMilk } from "./MilkSheet.tsx";
import { createExtra } from "./machine-extra.ts";
import { Option } from "./Settings.tsx";

/** What's the same for every milk, and then the milks. */
export function MilkSettings() {
  const { steam, steamOptions } = useKitchen();
  const change = (part: Partial<SteamOptions>) => steamOptions.change((now) => ({ ...now, ...part }));
  return (
    <>
      <Part title="For every milk">
        <Option name="Weigh the milk" about="The time follows what's really in the pitcher">
          <Switch
            label="Weigh the milk"
            hidesLabel
            isOn={steamOptions.now.weighsMilk}
            onChange={(weighsMilk) => change({ weighsMilk })}
          />
        </Option>
        <Option
          name="Stop automatically"
          about={steamOptions.now.stopsItself ? "" : "You stop it, at the machine or here"}
        >
          <Switch
            label="Stop automatically"
            hidesLabel
            isOn={steamOptions.now.stopsItself}
            onChange={(stopsItself) => change({ stopsItself })}
          />
        </Option>
        <Show when={steamOptions.now.stopsItself}>
          {/* It's kept as a part of the time, and nobody thinks in those. */}
          <Option name="Extra time" about={`After ${steam.now.seconds}s of steam, and more after a longer one`}>
            <Stepper
              label="Extra time"
              value={extraTime(steam.now.seconds, steamOptions.now)}
              kind="s"
              range={EXTRA_TIMES}
              showsValue
              onChange={(seconds) => change({ extraPart: seconds / steam.now.seconds })}
            />
          </Option>
        </Show>
        <Purge />
      </Part>
      {/* Always last, because it grows with every milk. */}
      <Milks />
    </>
  );
}

const PURGES = [
  { value: "atOnce", name: "Purge at once" },
  { value: "secondTap", name: "Tap again" },
] as const;

/** Steam that ran out of time always waits for a tap. */
function Purge() {
  const { chosen, choose, problem } = createExtra("steamPurge");
  return (
    <Show when={chosen()}>
      {(purge) => (
        <Option
          name="When you stop the steam"
          about={problem() ?? "A second tap gives you time to take the pitcher away"}
        >
          <Segments label="When you stop the steam" choices={PURGES} chosen={purge()} onChoose={choose} />
        </Option>
      )}
    </Show>
  );
}

type Open = { readonly type: "new" } | { readonly type: "edit"; readonly milk: Milk };

/** Also without making a drink with it. */
function Milks() {
  const units = useUnits();
  const { milks } = useKitchen();
  const [open, setOpen] = createSignal<Open>();
  const close = () => setOpen(undefined);
  const edited = () => {
    const now = open();
    return now?.type === "edit" ? now.milk : undefined;
  };
  const about = ({ target, temperature, flow }: Milk) =>
    `To ${units.written("temperature", target)}, steam at ${units.written("temperature", temperature)} and ${units.written("ml/s", flow)}`;
  return (
    <>
      <Part title="Milks">
        <For each={milks.now.all} keyed={({ id }) => id}>
          {(milk) => (
            <Option name={milk().name} about={about(milk())}>
              <Pill label={`Edit ${milk().name}`} onPress={() => setOpen({ type: "edit", milk: milk() })}>
                Edit
              </Pill>
            </Option>
          )}
        </For>
        <div>
          <Pill onPress={() => setOpen({ type: "new" })}>Add a milk</Pill>
        </div>
      </Part>
      <Show when={open()?.type === "new"}>
        <AddMilk from="settings" onBack={close} onClose={close} />
      </Show>
      <Show when={edited()}>{(milk) => <EditMilk from="settings" milk={milk()} onBack={close} onClose={close} />}</Show>
    </>
  );
}
