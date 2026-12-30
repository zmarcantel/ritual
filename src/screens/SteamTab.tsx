import { createMemo, Match, Show, Switch } from "solid-js";
import { Band } from "../components/Band.tsx";
import { ValueButton, ValueRow } from "../components/ValueButton.tsx";
import { usePlainSteam } from "../drink/adjusted.ts";
import { useDrink } from "../drink/drink.ts";
import { useUnsaved, type ChangeKey } from "../drink/unsaved.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  STEAM_FLOWS,
  STEAM_TEMPERATURES,
  STEAM_TIMES,
  stopsAt,
  type SteamSettings as Steam,
} from "../kitchen/steaming.ts";
import { useStation } from "../station/context.ts";
import { BAND, BandPage, NoSteps, useBandWidth } from "./BandPage.tsx";
import { Frame } from "./Frame.tsx";
import { HowToSteam, MilkSteaming } from "./MilkPage.tsx";
import { SaveAdjusted, UndoAdjusted } from "./SaveAdjusted.tsx";
import { Steaming, stopsWhen } from "./Steaming.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

/** Only steam, by hand: its time, flow and temperature. While a drink waits for its milk, that's the steam for it. */
export function SteamTab() {
  const station = useStation();
  const drink = useDrink();
  const steam = usePlainSteam();
  const { steamOptions } = useKitchen();
  /** While it steams, and while it purges the wand after that. */
  const run = createMemo(() => {
    const { latest } = station.runs;
    return latest?.what === "steam" && latest.phase !== "over" ? latest : undefined;
  });
  return (
    <Switch>
      <Match when={drink.waitsFor === "milk" && drink.run}>
        {(now) => <MilkSteaming run={now()} top={<NoSteps />} above={<For />} />}
      </Match>
      <Match when={run()}>
        {(now) => (
          <Steaming
            run={now()}
            top={<NoSteps />}
            target={steam.now.seconds}
            end={stopsAt(steam.now.seconds, steamOptions.now)}
          />
        )}
      </Match>
      <Match when={!run()}>
        <Ready />
      </Match>
    </Switch>
  );
}

/** What each is called where a drink's changes are listed. */
const IN_DRINK = {
  seconds: "steamTime",
  flow: "steamFlow",
  temperature: "steamTemperature",
} as const satisfies Record<keyof Steam, ChangeKey>;

/** Which drink it's for, so that nobody wonders where their own values went. */
function For() {
  const drink = useDrink();
  return (
    <>
      {drink.about.name}, {drink.milk.milk.name} Milk
    </>
  );
}

function Ready() {
  const width = useBandWidth();
  const drink = useDrink();
  const unsaved = useUnsaved();
  const steam = usePlainSteam();
  const { steamOptions } = useKitchen();
  const isForDrink = () => drink.waitsFor === "milk";
  const now = () => (isForDrink() ? drink.milk.steam : steam.now);
  const change = (part: Partial<Steam>) => (isForDrink() ? drink.milk.changeSteam(part) : steam.turn(part));
  const about = (field: keyof Steam) => (isForDrink() ? unsaved.about(IN_DRINK[field]) : steam.about(field));
  return (
    <Frame tone="steam" top={<NoSteps />} next={<WhatsNext what="steam" isSaidAbove />}>
      <BandPage
        above={isForDrink() ? <For /> : undefined}
        headline={<HowToSteam fallback="Steam" />}
        beside={
          <Show when={!isForDrink()}>
            <UndoAdjusted of={steam} />
            <SaveAdjusted tone="steam" of={steam} />
          </Show>
        }
        note={stopsWhen(now().seconds, isForDrink() ? drink.milk.end : stopsAt(now().seconds, steamOptions.now))}
        goal={`${now().seconds}s`}
        controls={
          <ValueRow>
            <ValueButton
              label="Time"
              value={now().seconds}
              kind="s"
              range={STEAM_TIMES}
              {...about("seconds")}
              onChange={(seconds) => change({ seconds })}
            />
            <ValueButton
              label="Flow"
              value={now().flow}
              kind="ml/s"
              range={STEAM_FLOWS}
              {...about("flow")}
              onChange={(flow) => change({ flow })}
            />
            <ValueButton
              label="Temperature"
              value={now().temperature}
              kind="temperature"
              range={STEAM_TEMPERATURES}
              {...about("temperature")}
              onChange={(temperature) => change({ temperature })}
            />
          </ValueRow>
        }
      >
        <Band
          filling="steam"
          width={width()}
          height={BAND}
          number={String(now().seconds)}
          kind="s"
          below="of steam"
          part={0}
        />
      </BandPage>
    </Frame>
  );
}
