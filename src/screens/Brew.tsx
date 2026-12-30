import { Show } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { Pill } from "../components/Pill.tsx";
import { ShotChart } from "../components/ShotChart.tsx";
import { usePageWidth } from "../shell/page-width.ts";
import { createCommand } from "../components/command.ts";
import { useUnits } from "../components/units.ts";
import { useCleaning } from "../drink/cleaning.ts";
import { useDrink } from "../drink/drink.ts";
import { TEMPERATURES, YIELDS } from "../drink/recipe.ts";
import { useShelf } from "../drink/shelf.ts";
import { useStation } from "../station/context.ts";
import type { StopReason } from "../station/guard.ts";
import styles from "./Brew.module.css";
import { DrinkButton } from "./DrinkButton.tsx";
import { Changed } from "./Changed.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { BackToAddition } from "./Setup.tsx";
import { doseFit } from "../drink/dose.ts";
import { WeighingRing } from "./WeighingRing.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { doseAtGrind, ratioOf, resultOf, turnGrinder } from "./words.ts";

/** Everything is ground. What's left to set is what the machine does. */
export function Brew() {
  const units = useUnits();
  const cleaning = useCleaning();
  const station = useStation();
  const drink = useDrink();
  const { recipe } = drink;
  const shelf = useShelf();
  return (
    <Frame
      top={<DrinkSteps />}
      notices={
        <Changed
          fields={["temperature", "targetYield"]}
          first={whyItStopped(station.guard.stopped) ?? turnGrinder(recipe.grind, shelf.grinderWasAt)}
        />
      }
      next={<WhatsNext what="espresso" />}
    >
      <div class={styles.columns}>
        <Show when={drink.isWeighed} fallback={<WeighingRing label="Dose" target={recipe.dose} fit={doseFit} />}>
          <WeighingRing label="In the cup" target={recipe.targetYield} />
        </Show>
        <div class={styles.loaded}>
          <DrinkButton />
          <b>{doseAtGrind(units, recipe.dose, recipe.grind)}</b>
          <p>{cleaning.coffeeProfile}</p>
          <Show when={drink.lastShot}>{(shot) => <p>Last shot: {resultOf(units, shot())}</p>}</Show>
          <Show when={station.safety.isOn === false}>
            <Unwatched />
          </Show>
        </div>
        <div class={styles.dials}>
          <Show when={recipe.temperature}>
            {(temperature) => (
              <Dial
                label="Temperature"
                size={124}
                steps="beside"
                value={temperature()}
                kind="temperature"
                range={TEMPERATURES}
                isUnsaved={recipe.was("temperature") !== undefined}
                onChange={(value) => recipe.change({ temperature: value })}
              />
            )}
          </Show>
          <Dial
            label="Yield"
            title={`Yield, ${ratioOf(recipe.dose, recipe.targetYield)}`}
            size={124}
            steps="beside"
            value={recipe.targetYield}
            kind="weight"
            range={YIELDS}
            isUnsaved={recipe.was("targetYield") !== undefined}
            onChange={(targetYield) => recipe.change({ targetYield })}
          />
        </div>
      </div>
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
              <Show when={drink.lastShot}>{(last) => <>, last time {resultOf(units, last())}</>}</Show>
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
    <div class={styles.unwatched}>
      <p>{command.problem() ?? "Without a scale, a shot won't stop by itself."}</p>
      <Pill isDisabled={command.isBusy()} onPress={command.run}>
        Stop it anyway
      </Pill>
    </div>
  );
}
