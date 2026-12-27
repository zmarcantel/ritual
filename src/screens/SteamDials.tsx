import { Show, type ParentProps } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  EXTRA_TIMES,
  extraTime,
  STEAM_FLOWS,
  STEAM_TEMPERATURES,
  STEAM_TIMES,
  type SteamSettings,
} from "../kitchen/steaming.ts";
import { Dials } from "./Dials.tsx";
import styles from "./SteamDials.module.css";

interface Props extends ParentProps {
  readonly size: number;
  readonly steam: SteamSettings;
  readonly onChange: (part: Partial<SteamSettings>) => void;
}

/** Everything about steam: its time, flow and temperature, and when it stops. More switches go after that. */
export function SteamDials(props: Props) {
  const { steamOptions } = useKitchen();
  const extra = () => extraTime(props.steam.seconds, steamOptions.now);
  return (
    <>
      <Dials>
        <Dial
          label="Time"
          size={props.size}
          value={props.steam.seconds}
          unit="s"
          range={STEAM_TIMES}
          extra={steamOptions.now.stopsItself ? extra() : undefined}
          onChange={(seconds) => props.onChange({ seconds })}
        />
        <Dial
          label="Flow"
          size={props.size}
          value={props.steam.flow}
          unit="ml/s"
          range={STEAM_FLOWS}
          onChange={(flow) => props.onChange({ flow })}
        />
        <Dial
          label="Steam"
          size={props.size}
          value={props.steam.temperature}
          unit="°"
          range={STEAM_TEMPERATURES}
          onChange={(temperature) => props.onChange({ temperature })}
        />
      </Dials>
      <div class={styles.switches}>
        <Switch
          label="Stop automatically"
          isOn={steamOptions.now.stopsItself}
          onChange={(stopsItself) => steamOptions.change((now) => ({ ...now, stopsItself }))}
        />
        <Show when={steamOptions.now.stopsItself}>
          <span class={styles.extra}>Extra time</span>
          <Stepper
            label="Extra time"
            value={extra()}
            unit="s"
            range={EXTRA_TIMES}
            showsValue
            onChange={(value) => {
              const extraPart = value / props.steam.seconds;
              steamOptions.change((now) => ({ ...now, extraPart }));
            }}
          />
        </Show>
        {props.children}
      </div>
    </>
  );
}
