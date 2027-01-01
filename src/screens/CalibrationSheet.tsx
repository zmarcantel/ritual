import { createSignal, For, Match, Show, Switch as Either, untrack } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Figure } from "../components/Figure.tsx";
import { StopButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Ring } from "../components/Ring.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { byLines, useUnits, type Kind } from "../components/units.ts";
import {
  HIGHEST_TEMPERATURES,
  LEAST_MILK,
  LONGEST,
  POURED_AMOUNTS,
  useCalibrating,
  type CalibrationStep,
} from "../drink/calibrating.ts";
import { toStop } from "../shell/StopNow.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { START_TEMPERATURES } from "../kitchen/milks.ts";
import type { VolumeUnit } from "../kitchen/volume.ts";
import { useStation } from "../station/context.ts";
import type { Device } from "../station/devices.ts";
import { toned } from "../theme/tone.ts";
import styles from "./CalibrationSheet.module.css";
import { createReconnect, ReconnectPill, useLostScale, useWhyGone } from "./reconnect.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { onTheScale } from "./words.ts";

const YES_OR_NO = [
  { value: "yes", name: "Yes" },
  { value: "no", name: "No" },
] as const;
const ABOUT = 120;
/** Heavier than most pitchers, in g. */
const HEAVY = 500;
const NUMBERS: Readonly<Record<CalibrationStep["type"], number>> = {
  pitcher: 1,
  milk: 2,
  ready: 3,
  steaming: 3,
  result: 4,
};

/** A line that many pitchers have. Less milk would make a slip of the eye count for more. */
const USUAL_LINE: Readonly<Record<VolumeUnit, number>> = { ml: 150, oz: 5 };

/** Four steps with one thing to do on each. All of them have their title, ring and buttons in the same places. */
export function CalibrationSheet() {
  const units = useUnits();
  const station = useStation();
  const calibrating = useCalibrating();
  const { steamOptions } = useKitchen();
  const [alsoOthers, setAlsoOthers] = createSignal(false);
  const step = () => calibrating.step;
  const weight = () => station.scale?.readings?.weight;
  const milk = (): Kind => calibrating.milk ?? "heap";
  const isVolume = () => units.now.milk !== "g";
  const name = () => calibrating.milk?.name ?? "";
  const zero = createCommand(() => calibrating.zero());
  /** In ml or ounces, because that's what a pitcher's lines are. */
  const lines = (): Kind => (calibrating.milk ? byLines(calibrating.milk) : "heap");
  const [poured, setPoured] = createSignal(
    untrack(() => units.counted(lines(), USUAL_LINE[units.now.milk === "g" ? units.now.drinkMilk : units.now.milk])),
  );
  const lostScale = useLostScale();
  const weighs = () => steamOptions.now.weighsMilk;
  const isPouring = () =>
    (step().type === "pitcher" || step().type === "milk") && (!weighs() || weight() === undefined);
  const amount = () => {
    const now = step();
    return "amount" in now ? now.amount : undefined;
  };
  const measuredIn = () => (amount()?.by === "lines" ? lines() : milk());
  /** Pouring up to a line is one step, and weighing is two. */
  const number = () => {
    if (isPouring()) return "1 of 3";
    const at = NUMBERS[step().type];
    return amount()?.by === "lines" ? `${at - 1} of 3` : `${at} of 4`;
  };
  const steaming = () => {
    const now = step();
    return now.type === "steaming" ? now : undefined;
  };
  const measured = () => {
    const now = step();
    return now.type === "result" ? now : undefined;
  };
  const start = () => calibrating.milk?.target ?? 60;
  return (
    <Sheet
      title={`Calibrate ${name()} Milk`}
      isLocked={toStop(station) !== undefined}
      onClose={() => calibrating.close()}
      tools={<span class={styles.number}>{number()}</span>}
      actions={
        <div class={styles.actions}>
          <Either>
            {/* Also when somebody steams before it's time. */}
            <Match when={toStop(station)}>
              {(machine) => (
                <div class={styles.stop}>
                  <StopButton command={() => machine().stop()} />
                </div>
              )}
            </Match>
            <Match when={isPouring()}>
              <Show when={weighs() ? lostScale() : undefined}>{(scale) => <ReconnectScale scale={scale()} />}</Show>
              <Pill isMain onPress={() => calibrating.measured({ grams: poured(), by: "lines" })}>
                Next
              </Pill>
            </Match>
            <Match when={step().type === "pitcher"}>
              <Pill isMain isDisabled={!weight() || weight()! < 20 || zero.isBusy()} onPress={zero.run}>
                Zero it
              </Pill>
            </Match>
            <Match when={step().type === "milk"}>
              <Pill
                isMain
                isDisabled={(weight() ?? 0) < LEAST_MILK}
                onPress={() => calibrating.measured({ grams: Math.round(weight() ?? 0), by: "scale" })}
              >
                Next
              </Pill>
            </Match>
            <Match when={step().type === "ready"}>
              <Pill onPress={() => calibrating.startAgain()}>Start again</Pill>
            </Match>
            <Match when={step().type === "result"}>
              <Pill onPress={() => calibrating.startAgain()}>Start again</Pill>
              <Pill isMain onPress={() => calibrating.save(alsoOthers())}>
                Save
              </Pill>
            </Match>
          </Either>
        </div>
      }
    >
      <div class={styles.step} data-bare={step().type === "ready"} style={toned("steam")}>
        <Either>
          <Match when={isPouring()}>
            <h3>Pour cold {name()} Milk up to a line</h3>
            <Stepper
              label="Milk in the pitcher"
              value={poured()}
              kind={lines()}
              range={POURED_AMOUNTS}
              onChange={setPoured}
            >
              <Ring size={210} part={poured() / POURED_AMOUNTS.max} below="in the pitcher">
                <Figure number={units.number(lines(), poured())} kind={lines()} size={56} />
              </Ring>
            </Stepper>
            <p>You need a thermometer and a cold pitcher.{weighs() ? " A scale is more exact." : ""}</p>
          </Match>
          <Match when={step().type === "pitcher"}>
            <h3>{zero.problem() ?? "Empty pitcher on the scale"}</h3>
            <Ring size={210} part={(weight() ?? 0) / HEAVY} below="the pitcher">
              {/* A pitcher has no volume of milk. */}
              <Figure number={units.live("heap", weight() ?? 0)} kind="heap" size={56} />
            </Ring>
            <p>You need a thermometer, a cold pitcher, and cold milk.</p>
          </Match>
          <Match when={step().type === "milk"}>
            <h3>
              Add about {units.written(milk(), ABOUT)} of {name()} Milk
              {isVolume() ? `: ${onTheScale(units, ABOUT)}` : ""}
            </h3>
            <Ring
              size={210}
              part={Math.max(0, (weight() ?? 0) / ABOUT)}
              below={
                isVolume() ? onTheScale(units, Math.max(0, weight() ?? 0)) : `about ${units.written(milk(), ABOUT)}`
              }
            >
              <Figure number={units.live(milk(), weight() ?? 0)} kind={milk()} size={56} />
            </Ring>
            <p>You need the thermometer next.</p>
          </Match>
          <Match when={step().type === "ready"}>
            <div class={styles.reading}>
              <h3>Put the thermometer in the pitcher</h3>
              <div class={styles.temperature}>
                What does it say now?
                <Stepper
                  label="Temperature before steaming"
                  value={calibrating.start}
                  kind="temperature"
                  range={START_TEMPERATURES}
                  showsValue
                  onChange={(value) => calibrating.changeStart(value)}
                />
              </div>
              <div class={styles.temperature}>
                Is this its usual temperature?
                <Segments
                  label="Is this its usual temperature?"
                  choices={YES_OR_NO}
                  chosen={calibrating.isUsualStart ? "yes" : "no"}
                  onChoose={(answer) => calibrating.changeIsUsualStart(answer === "yes")}
                />
              </div>
            </div>
            <div class={styles.steam}>
              <WhatsNext what="steam" />
              <p>Stop it yourself at about {units.written("temperature", start())}. Ritual only counts the seconds.</p>
            </div>
          </Match>
          <Match when={steaming()}>
            {(now) => (
              <>
                <h3>Stop at about {units.written("temperature", start())}</h3>
                <Ring size={210} part={now().run.seconds / LONGEST}>
                  <Figure number={String(Math.floor(now().run.seconds))} kind="s" size={64} />
                </Ring>
                <p>Watch your thermometer, not this clock.</p>
              </>
            )}
          </Match>
          <Match when={measured()}>
            {(now) => (
              <>
                <h3>What was the highest temperature?</h3>
                <Stepper
                  label="Highest temperature"
                  value={calibrating.highest}
                  kind="temperature"
                  range={HIGHEST_TEMPERATURES}
                  showsValue
                  onChange={(value) => calibrating.changeHighest(value)}
                />
                <Show when={calibrating.outcome}>
                  {(outcome) => (
                    <div class={styles.outcome}>
                      <p>
                        {Math.round(now().seconds)}s for {units.written(measuredIn(), now().amount.grams)}. So{" "}
                        {units.written(measuredIn(), outcome().grams)} takes about <b>{outcome().after}s</b> to{" "}
                        {units.written("temperature", start())}. Until now it was {outcome().before}s.
                      </p>
                      <For each={outcome().replaced} keyed={(drink) => drink.name}>
                        {(drink) => (
                          <p>
                            Your {drink().name}'s own time, {drink().before}s, becomes {drink().after}s.
                          </p>
                        )}
                      </For>
                    </div>
                  )}
                </Show>
                <Switch
                  label="Also use it for milks that aren't calibrated"
                  isOn={alsoOthers()}
                  onChange={setAlsoOthers}
                />
              </>
            )}
          </Match>
        </Either>
      </div>
    </Sheet>
  );
}

/** A scale is more exact, so one that's gone is still offered. */
function ReconnectScale(props: { readonly scale: Device }) {
  const command = createReconnect(() => props.scale);
  const why = useWhyGone(command);
  return (
    <>
      <p class={styles.why} role="alert">
        {why()}
      </p>
      <ReconnectPill command={command}>Reconnect scale</ReconnectPill>
    </>
  );
}
