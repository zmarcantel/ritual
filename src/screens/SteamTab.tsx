import { createMemo, createSignal, Match, Show, Switch } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { Pill } from "../components/Pill.tsx";
import { useDrink } from "../drink/drink.ts";
import { DRINKS } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  extraTime,
  STEAM_TEMPERATURES,
  STEAM_TIMES,
  stopsAt,
  type SteamSettings as Steam,
} from "../kitchen/steaming.ts";
import { useStation } from "../station/context.ts";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import { MilkSteaming } from "./MilkPage.tsx";
import { SteamSettings } from "./SteamSettings.tsx";
import styles from "./SteamTab.module.css";
import { Steaming } from "./Steaming.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

/** Only steam, by hand: its time and temperature, and a page for what's rarely changed. While a drink waits for its milk, that's the steam for it. */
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

function Ready() {
  const drink = useDrink();
  const { steam, steamOptions } = useKitchen();
  const [isInSettings, setIsInSettings] = createSignal(false);
  const isForDrink = () => drink.waitsFor === "milk";
  const now = () => (isForDrink() ? drink.milk.steam : steam.now);
  const change = (part: Partial<Steam>) =>
    isForDrink() ? drink.milk.changeSteam(part) : steam.change((before) => ({ ...before, ...part }));
  const Title = () => (
    <h1 class={styles.title}>
      <Show when={isForDrink()} fallback="Steam">
        Steam for your {DRINKS[drink.kind].name}, {drink.milk.milk.name} Milk
      </Show>
    </h1>
  );
  return (
    <Show
      when={isInSettings()}
      fallback={
        <Frame
          top={<Title />}
          next={<WhatsNext what="steam" />}
          skip={<Pill onPress={() => setIsInSettings(true)}>Steam settings</Pill>}
        >
          <Dials>
            <Dial
              label="Time"
              size={236}
              value={now().seconds}
              unit="s"
              range={STEAM_TIMES}
              extra={steamOptions.now.stopsItself ? extraTime(now().seconds, steamOptions.now) : undefined}
              onChange={(seconds) => change({ seconds })}
            />
            <Dial
              label="Temperature"
              size={236}
              value={now().temperature}
              unit="°"
              range={STEAM_TEMPERATURES}
              onChange={(temperature) => change({ temperature })}
            />
          </Dials>
        </Frame>
      }
    >
      {/* Nothing is weighed here, so there's nothing about the pitcher. */}
      <SteamSettings
        top={<Title />}
        name={isForDrink() ? `${drink.milk.milk.name} Milk` : "Steam"}
        steam={now()}
        onChange={change}
        onDone={() => setIsInSettings(false)}
      />
    </Show>
  );
}
