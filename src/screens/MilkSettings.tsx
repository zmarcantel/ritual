import { Show } from "solid-js";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { EXTRA_TIMES, extraTime, type SteamOptions } from "../kitchen/steaming.ts";
import { Option } from "./Settings.tsx";

/** What's the same for every milk. A milk's own flow, temperature and minimum are on Steam. */
export function MilkSettings() {
  const { steam, steamOptions } = useKitchen();
  const change = (part: Partial<SteamOptions>) => steamOptions.change((now) => ({ ...now, ...part }));
  return (
    <>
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
            unit="s"
            range={EXTRA_TIMES}
            showsValue
            onChange={(seconds) => change({ extraPart: seconds / steam.now.seconds })}
          />
        </Option>
      </Show>
    </>
  );
}
