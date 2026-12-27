import { Show, type ParentProps } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  EXTRA_TIMES,
  extraTime,
  STEAM_FLOWS,
  STEAM_TEMPERATURES,
  type SteamOptions,
  type SteamSettings as Steam,
} from "../kitchen/steaming.ts";
import { Frame } from "./Frame.tsx";
import styles from "./SteamSettings.module.css";

interface Props extends ParentProps {
  readonly top: ParentProps["children"];
  /** Whose steam it is, such as "Whole Milk". */
  readonly name: string;
  readonly steam: Steam;
  /** Leave it out where the page before this has a dial for it. */
  readonly hasTemperature?: boolean;
  readonly onChange: (part: Partial<Steam>) => void;
  readonly onDone: () => void;
}

/** What's set once and then left alone. What changes from day to day is on the page before this. More rows go below these. */
export function SteamSettings(props: Props) {
  const { steamOptions } = useKitchen();
  const change = (part: Partial<SteamOptions>) => steamOptions.change((now) => ({ ...now, ...part }));
  return (
    <Frame
      tone="steam"
      top={props.top}
      next={
        <MainButton isQuiet onPress={() => props.onDone()}>
          Done
        </MainButton>
      }
    >
      <div class={styles.settings}>
        <SettingsRow name={props.name}>
          <Setting name="Flow">
            <Stepper
              label="Flow"
              value={props.steam.flow}
              unit="ml/s"
              range={STEAM_FLOWS}
              showsValue
              onChange={(flow) => props.onChange({ flow })}
            />
          </Setting>
          <Show when={props.hasTemperature}>
            <Setting name="Temperature">
              <Stepper
                label="Temperature"
                value={props.steam.temperature}
                unit="°"
                range={STEAM_TEMPERATURES}
                showsValue
                onChange={(temperature) => props.onChange({ temperature })}
              />
            </Setting>
          </Show>
        </SettingsRow>
        <SettingsRow name="Stopping">
          <Switch
            label="Stop automatically"
            isOn={steamOptions.now.stopsItself}
            onChange={(stopsItself) => change({ stopsItself })}
          />
          <Show when={steamOptions.now.stopsItself}>
            <Setting name="Extra time">
              <Stepper
                label="Extra time"
                value={extraTime(props.steam.seconds, steamOptions.now)}
                unit="s"
                range={EXTRA_TIMES}
                showsValue
                onChange={(seconds) => change({ extraPart: seconds / props.steam.seconds })}
              />
            </Setting>
          </Show>
        </SettingsRow>
        {props.children}
      </div>
    </Frame>
  );
}

/** Settings that belong together, at most two. */
export function SettingsRow(props: ParentProps<{ readonly name: string }>) {
  return (
    <section class={styles.row}>
      <h2>{props.name}</h2>
      {props.children}
    </section>
  );
}

export function Setting(props: ParentProps<{ readonly name: string }>) {
  return (
    <div class={styles.setting}>
      <span>{props.name}</span>
      {props.children}
    </div>
  );
}
