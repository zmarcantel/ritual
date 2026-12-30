import { Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { ShotChart } from "../components/ShotChart.tsx";
import { usePageWidth } from "../shell/page-width.ts";
import { createCommand } from "../components/command.ts";
import { useUnits } from "../components/units.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useStation } from "../station/context.ts";
import type { StopReason } from "../station/guard.ts";
import styles from "./Brew.module.css";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { BackToAddition } from "./Setup.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { Course, Notice, ShotNumbers, SmallNumber } from "./ShotPage.tsx";
import { ratioOf, resultOf, turnGrinder } from "./words.ts";

/** How tall the chart is, before the shot and during it. */
export const CHART = 240;

/** Everything is ready. It already looks like the shot will, and nothing is set here any more. */
export function Brew() {
  const units = useUnits();
  const station = useStation();
  const drink = useDrink();
  const { recipe } = drink;
  const shelf = useShelf();
  const notice = () => whyItStopped(station.guard.stopped) ?? turnGrinder(recipe.grind, shelf.grinderWasAt);
  return (
    <Frame top={<DrinkSteps />} next={<WhatsNext what="espresso" />}>
      <ShotNumbers
        // A shot zeroes the scale, so what's on it now is only the cup.
        weight={station.scale?.readings && 0}
        seconds={0}
        beside={
          <>
            <SmallNumber
              label="Yield"
              number={units.number("weight", recipe.targetYield)}
              kind="weight"
              note={ratioOf(recipe.dose, recipe.targetYield)}
              isQuiet
            />
            <Show when={recipe.temperature}>
              {(temperature) => (
                <SmallNumber
                  label="Temperature"
                  number={units.number("temperature", temperature())}
                  kind="temperature"
                  isQuiet
                />
              )}
            </Show>
          </>
        }
      />
      <Course
        height={CHART}
        shot={undefined}
        target={recipe.targetYield}
        notice={
          <Show when={station.safety.isOn !== false} fallback={<Unwatched />}>
            <Show when={notice()}>{(text) => <Notice>{text()}</Notice>}</Show>
          </Show>
        }
      />
    </Frame>
  );
}

/** Brew after the shot: how it went. */
export function BrewLookBack() {
  const units = useUnits();
  const drink = useDrink();
  const width = usePageWidth();
  return (
    <Frame top={<DrinkSteps />} onward={<BackToAddition />}>
      <Show when={drink.shot}>
        {(shot) => (
          <>
            <p class={styles.result}>
              <b>{resultOf(units, shot())}</b>
              <Show when={drink.lastShot}>{(last) => <>, previous {resultOf(units, last())}</>}</Show>
            </p>
            <ShotChart width={width()} height={300} shot={shot()} behind={drink.lastShot} caption="This shot" />
          </>
        )}
      </Show>
    </Frame>
  );
}

/** For a shot that never got any water. One that did has a page of its own. */
function whyItStopped(reason: StopReason | undefined): string | undefined {
  switch (reason) {
    case "lastShotSettling":
      return "Stopped, because the last shot was still settling. Tap again.";
    case "noScale":
      return "Stopped, because there was no scale.";
    case "scaleLost":
    case "nothingLanded":
    case "byWater":
    case "mistake":
    case undefined:
      return undefined;
  }
}

/** It stays for as long as the switch is off, because nothing else would remind anybody. */
function Unwatched() {
  const station = useStation();
  const command = createCommand(() => station.safety.turn(true));
  return (
    <Notice>
      <span class={styles.unwatched}>{command.problem() ?? "Without a scale, a shot won't stop by itself."}</span>
      <Pill isDisabled={command.isBusy()} onPress={command.run}>
        Stop it anyway
      </Pill>
    </Notice>
  );
}
