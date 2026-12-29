import { createMemo, Match, Show, Switch } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { useDrink } from "../drink/drink.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  extraTime,
  STEAM_FLOWS,
  STEAM_TEMPERATURES,
  STEAM_TIMES,
  stopsAt,
  type SteamSettings as Steam,
} from "../kitchen/steaming.ts";
import { useStation } from "../station/context.ts";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import { MilkSteaming } from "./MilkPage.tsx";
import styles from "./SteamTab.module.css";
import { Steaming } from "./Steaming.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

/** Only steam, by hand: its time, flow and temperature. While a drink waits for its milk, that's the steam for it. */
export function SteamTab() {
  const station = useStation();
  const drink = useDrink();
  const { steam, steamOptions } = useKitchen();
  /** While it steams, and while it purges the wand after that. */
  const run = createMemo(() => {
    const { latest } = station.runs;
    return latest?.what === "steam" && latest.phase !== "over" ? latest : undefined;
  });
  return (
    <Switch>
      <Match when={drink.waitsFor === "milk" && drink.run}>{(now) => <MilkSteaming run={now()} />}</Match>
      <Match when={run()}>
        {(now) => (
          <Steaming run={now()} target={steam.now.seconds} end={stopsAt(steam.now.seconds, steamOptions.now)} />
        )}
      </Match>
      <Match when={!run()}>
        <Ready />
      </Match>
    </Switch>
  );
}

/** Of a dial, with three beside each other. */
const SIZE = 206;

function Ready() {
  const drink = useDrink();
  const unsaved = useUnsaved();
  const { steam, steamOptions } = useKitchen();
  const isForDrink = () => drink.waitsFor === "milk";
  const now = () => (isForDrink() ? drink.milk.steam : steam.now);
  const change = (part: Partial<Steam>) =>
    isForDrink() ? drink.milk.changeSteam(part) : steam.change((before) => ({ ...before, ...part }));
  // The steam that belongs to no drink still saves itself.
  const about = (key: "steamTime" | "steamFlow" | "steamTemperature") => (isForDrink() ? unsaved.about(key) : {});
  return (
    <Frame
      top={
        <h1 class={styles.title}>
          <Show when={isForDrink()} fallback="Steam">
            Steam for your {drink.about.name}, {drink.milk.milk.name} Milk
          </Show>
        </h1>
      }
      next={<WhatsNext what="steam" />}
    >
      <Dials>
        <Dial
          label="Time"
          size={SIZE}
          value={now().seconds}
          unit="s"
          range={STEAM_TIMES}
          extra={steamOptions.now.stopsItself ? extraTime(now().seconds, steamOptions.now) : undefined}
          {...about("steamTime")}
          onChange={(seconds) => change({ seconds })}
        />
        <Dial
          label="Flow"
          size={SIZE}
          value={now().flow}
          unit="ml/s"
          range={STEAM_FLOWS}
          {...about("steamFlow")}
          onChange={(flow) => change({ flow })}
        />
        <Dial
          label="Temperature"
          size={SIZE}
          value={now().temperature}
          unit="°"
          range={STEAM_TEMPERATURES}
          {...about("steamTemperature")}
          onChange={(temperature) => change({ temperature })}
        />
      </Dials>
    </Frame>
  );
}
