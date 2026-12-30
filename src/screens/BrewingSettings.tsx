import { createSignal, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Switch } from "../components/Switch.tsx";
import { useSharing } from "../drink/sharing.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { useStation } from "../station/context.ts";
import { createOptionsDraft, OptionChoice, OptionSwitch, PredictiveStop } from "./DecaidOption.tsx";
import { ImportSheet } from "./ImportSheet.tsx";
import { Option } from "./Settings.tsx";

const SCALE_LOST = "Stop if the scale is lost";
const NOTHING_LANDS = "Stop if the weight doesn't go up";

const WHEN_ASLEEP = [
  { value: "disabled", name: "Stay on" },
  { value: "displayOff", name: "Screen off" },
  { value: "disconnect", name: "Disconnect" },
] as const;

export function BrewingSettings() {
  const station = useStation();
  const { brewing } = useKitchen();
  const sharing = useSharing();
  const [isImporting, setIsImporting] = createSignal(false);
  const draft = createOptionsDraft();
  const stopsAtOnce = () => brewing.now.whenNothingLands === "stop";
  const command = createCommand(() => station.safety.turn(station.safety.isOn === false));
  const about = () =>
    command.problem() ??
    (station.safety.isOn
      ? "No shot starts without a scale, either. For every skin."
      : "The shot runs on until you stop it, and one can start without a scale. For every skin.");
  return (
    <>
      <Part title="Stopping a shot">
        {/* Decaid has this one, so there's nothing to show before it has answered. */}
        <Show
          when={station.safety.isOn !== undefined}
          fallback={<Option name={SCALE_LOST} about="Waiting for Decaid" />}
        >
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
        {/* A Bengle weighs the cup itself, and stops by itself too. */}
        <Show when={!station.machine?.capabilities?.has("stopAtWeight")}>
          <PredictiveStop draft={draft} of="shotAhead" what="coffee" />
        </Show>
      </Part>
      <Part title="Scale">
        <OptionSwitch
          draft={draft}
          of="keepsZero"
          name="No zeroing during a shot"
          about="So a stray tap on the tablet can't spoil its weight"
        />
        <OptionChoice
          draft={draft}
          of="scaleAsleep"
          name="When the machine sleeps"
          about="Disconnecting saves the scale's battery"
          choices={WHEN_ASLEEP}
        />
      </Part>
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
