import { createMemo, Match, Show, Switch } from "solid-js";
import { useDrink } from "../drink/drink.ts";
import { DRINKS } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { stopsAt } from "../kitchen/steaming.ts";
import { useStation } from "../station/context.ts";
import { Frame } from "./Frame.tsx";
import { MilkSteaming } from "./MilkPage.tsx";
import { SteamDials } from "./SteamDials.tsx";
import styles from "./SteamTab.module.css";
import { Steaming } from "./Steaming.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

/** Only steam, with everything about it on one page. While a drink waits for its milk, that's the steam for it. */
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
        <Settings />
      </Match>
    </Switch>
  );
}

function Settings() {
  const drink = useDrink();
  const { steam } = useKitchen();
  const isForDrink = () => drink.waitsFor === "milk";
  return (
    <Frame
      top={
        <h1 class={styles.title}>
          <Show when={isForDrink()} fallback="Steam">
            Steam for your {DRINKS[drink.kind].name}, {drink.milk.milk.name} Milk
          </Show>
        </h1>
      }
      next={<WhatsNext what="steam" />}
    >
      <SteamDials
        size={206}
        steam={isForDrink() ? drink.milk.steam : steam.now}
        onChange={(part) =>
          isForDrink() ? drink.milk.changeSteam(part) : steam.change((now) => ({ ...now, ...part }))
        }
      />
    </Frame>
  );
}
