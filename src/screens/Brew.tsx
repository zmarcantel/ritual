import { Show } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { Pill } from "../components/Pill.tsx";
import { createCommand } from "../components/command.ts";
import { useDrink } from "../drink/drink.ts";
import { TEMPERATURES, YIELDS } from "../drink/recipe.ts";
import { useStation } from "../station/context.ts";
import type { StopReason } from "../station/guard.ts";
import styles from "./Brew.module.css";
import { Changed } from "./Changed.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { WeighingRing } from "./WeighingRing.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { doseAtGrind, ratioOf, resultOf } from "./words.ts";

/** Everything is ground. What's left to set is what the machine does. */
export function Brew() {
  const station = useStation();
  const drink = useDrink();
  const { recipe } = drink;
  return (
    <Frame
      top={<DrinkSteps />}
      notices={<Changed fields={["temperature", "targetYield"]} first={whyItStopped(station.guard.stopped)} />}
      next={<WhatsNext what="espresso" />}
    >
      <div class={styles.columns}>
        <Show when={drink.isWeighed} fallback={<WeighingRing label="Dose" target={recipe.dose} />}>
          <WeighingRing label="In the cup" target={recipe.targetYield} />
        </Show>
        <div class={styles.loaded}>
          <b>{station.machine?.profile?.title}</b>
          <p>{doseAtGrind(recipe.dose, recipe.grind)}</p>
          <Show when={drink.lastShot}>{(shot) => <p>Last shot: {resultOf(shot())}</p>}</Show>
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
                unit="°"
                range={TEMPERATURES}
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
            unit="g"
            range={YIELDS}
            onChange={(targetYield) => recipe.change({ targetYield })}
          />
        </div>
      </div>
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
