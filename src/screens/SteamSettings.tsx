import type { ParentProps } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { Stepper, type Setting as Changeable } from "../components/Stepper.tsx";
import { STEAM_FLOWS, STEAM_TEMPERATURES, type SteamSettings as Steam } from "../kitchen/steaming.ts";
import { Frame } from "./Frame.tsx";
import styles from "./SteamSettings.module.css";

interface Props extends ParentProps {
  readonly top: ParentProps["children"];
  /** Whose steam it is, such as "Whole Milk". */
  readonly name: string;
  readonly steam: Steam;
  /** What of it isn't saved, for the dots. */
  readonly about?: (key: "flow" | "temperature") => Pick<Changeable, "was" | "isUnsaved">;
  readonly onChange: (part: Partial<Steam>) => void;
  readonly onDone: () => void;
}

/**
 * What's set once for this steam and then left alone. What changes from day to day is on the page before this, and what's the same for
 * every milk is behind the cog. More rows go below these.
 */
export function SteamSettings(props: Props) {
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
              kind="ml/s"
              range={STEAM_FLOWS}
              showsValue
              {...props.about?.("flow")}
              onChange={(flow) => props.onChange({ flow })}
            />
          </Setting>
          <Setting name="Temperature">
            <Stepper
              label="Temperature"
              value={props.steam.temperature}
              kind="temperature"
              range={STEAM_TEMPERATURES}
              showsValue
              {...props.about?.("temperature")}
              onChange={(temperature) => props.onChange({ temperature })}
            />
          </Setting>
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
