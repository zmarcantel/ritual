import { Show } from "solid-js";
import { Part } from "../components/Part.tsx";
import { nightOf } from "../kitchen/screensaver.ts";
import { timeOnClock } from "../shell/clock.ts";
import { useStation } from "../station/context.ts";
import { createOptionsDraft, OptionChoice, OptionSwitch } from "./DecaidOption.tsx";

/** Decaid turns the power that the machine gives the tablet on and off. The tablet's own limit is out of its reach. */
const CHARGING = [
  { value: "disabled", name: "Always charge" },
  { value: "longevity", name: "45–55%" },
  { value: "balanced", name: "40–80%" },
  { value: "highAvailability", name: "80–95%" },
] as const;

/** A part of the page System. */
export function BatterySettings() {
  const station = useStation();
  const draft = createOptionsDraft();
  const detail = () => {
    const { battery } = station.options;
    return battery && `${battery.percent}%${battery.isCharging ? " and charging" : ""}`;
  };
  const night = () => nightOf(draft.now);
  return (
    <Part title="Battery" {...(detail() ? { detail: detail()! } : {})}>
      <OptionChoice
        draft={draft}
        of="charging"
        name="Keep it charged to"
        about="A battery lasts longer when it's never full. The tablet has to be plugged into the machine."
        choices={CHARGING}
        isBelow
      />
      {/* Decaid doesn't do it while it always charges. */}
      <Show when={draft.now.charging !== "disabled"}>
        <OptionSwitch
          draft={draft}
          of="pausesAtNight"
          name="Pause charging at night"
          about={`Charges to 95% before bedtime, then not again until morning. From ${timeOnClock(night().bedtime)} to ${timeOnClock(night().morning)}.`}
        />
      </Show>
      <OptionSwitch draft={draft} of="dimsWhenLow" name="Dim when it's low" about="Below 30%, the screen stays dim" />
    </Part>
  );
}
