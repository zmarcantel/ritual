import { createSignal, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Pill } from "../components/Pill.tsx";
import { Switch } from "../components/Switch.tsx";
import { useSharing } from "../drink/sharing.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { useStation } from "../station/context.ts";
import { ImportSheet } from "./ImportSheet.tsx";
import { Option } from "./Settings.tsx";

const SCALE_LOST = "Stop if the scale is lost";
const NOTHING_LANDS = "Stop if the weight doesn't go up";

export function BrewingSettings() {
  const station = useStation();
  const { brewing } = useKitchen();
  const sharing = useSharing();
  const [isImporting, setIsImporting] = createSignal(false);
  const stopsAtOnce = () => brewing.now.whenNothingLands === "stop";
  const command = createCommand(() => station.safety.turn(station.safety.isOn === false));
  const about = () =>
    command.problem() ??
    (station.safety.isOn
      ? "No shot starts without a scale, either. For every skin."
      : "The shot runs on until you stop it, and one can start without a scale. For every skin.");
  return (
    <>
      {/* Decaid has this one, so there's nothing to show before it has answered. */}
      <Show when={station.safety.isOn !== undefined} fallback={<Option name={SCALE_LOST} about="Waiting for Decaid" />}>
        <Option name={SCALE_LOST} about={about()}>
          <Switch label={SCALE_LOST} hidesLabel isOn={station.safety.isOn === true} onChange={() => command.run()} />
        </Option>
      </Show>
      <Option
        name={NOTHING_LANDS}
        about={
          stopsAtOnce()
            ? "When there should be coffee on the scale by now, and there isn't"
            : "The shot goes on, and stops at about its yield, going by the water"
        }
      >
        <Switch
          label={NOTHING_LANDS}
          hidesLabel
          isOn={stopsAtOnce()}
          onChange={(isOn) => brewing.change(() => ({ whenNothingLands: isOn ? "stop" : "goByWater" }))}
        />
      </Option>
      <Show when={sharing.importing.recipes.length > 0}>
        <Option name="Recipes from other apps" about="For each, choose the drink it becomes">
          <Pill onPress={() => setIsImporting(true)}>Choose</Pill>
        </Option>
      </Show>
      <Show when={isImporting()}>
        <ImportSheet onClose={() => setIsImporting(false)} />
      </Show>
    </>
  );
}
