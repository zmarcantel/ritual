import { Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Switch } from "../components/Switch.tsx";
import { useStation } from "../station/context.ts";
import { Option } from "./Settings.tsx";

const LABEL = "Stop a shot that nothing is weighing";

export function BrewingSettings() {
  const station = useStation();
  const command = createCommand(() => station.safety.turn(station.safety.isOn === false));
  const about = () =>
    command.problem() ??
    (station.safety.isOn
      ? "If the scale is lost, the shot stops instead of running on. For every skin."
      : "If the scale is lost, the shot runs on until you stop it. For every skin.");
  return (
    // Decaid has this one, so there's nothing to show before it has answered.
    <Show when={station.safety.isOn !== undefined} fallback={<Option name={LABEL} about="Waiting for Decaid" />}>
      <Option name={LABEL} about={about()}>
        <Switch label={LABEL} hidesLabel isOn={station.safety.isOn === true} onChange={() => command.run()} />
      </Option>
    </Show>
  );
}
