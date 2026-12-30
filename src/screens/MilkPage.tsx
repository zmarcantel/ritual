// The Milk step: how much, how long to steam it, and the timer. The guide's page on milk shows each of these.

import { createSignal, Match, Show, Switch as Either } from "solid-js";
import { within, type Range } from "../components/range.ts";
import { DialFace } from "../components/Dial.tsx";
import { Figure } from "../components/Figure.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { createCommand } from "../components/command.ts";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { TimerRing } from "../components/TimerRing.tsx";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink } from "../drink/drink.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { NEAR } from "../drink/milk.ts";
import { MILK_AMOUNTS, steamedFor } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { LEAST_MILKS, STEAM_TIMES } from "../kitchen/steaming.ts";
import { isShotThere } from "../drink/weighing.ts";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";
import type { Device } from "../station/devices.ts";
import type { Run } from "../station/runs.ts";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { MilkButton } from "./MilkSheet.tsx";
import styles from "./MilkPage.module.css";
import { createReconnect, ReconnectPill, useLostScale, useWhyGone } from "./reconnect.tsx";
import { BesideTimer, PITCHER, Steaming, TIMER } from "./Steaming.tsx";
import { isTakenOff, RingZero } from "./RingZero.tsx";
import { ASLEEP } from "../shell/status.ts";
import { Setting, SettingsRow, SteamSettings } from "./SteamSettings.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { calibratedElsewhere, secondsOf } from "./words.ts";
import { grams, volumeOfWeight } from "../kitchen/units.ts";
import { Pitcher } from "../components/Pitcher.tsx";
import { useUnits } from "../components/units.ts";

export function MilkPage() {
  const drink = useDrink();
  const [isInSettings, setIsInSettings] = createSignal(false);
  return (
    <Either fallback={<Rows onSettings={() => setIsInSettings(true)} />}>
      <Match when={drink.run}>{(run) => <MilkSteaming run={run()} top={<DrinkSteps />} />}</Match>
      <Match when={drink.stage === "steamStopped"}>
        <Stopped />
      </Match>
      <Match when={isInSettings()}>
        <Settings onDone={() => setIsInSettings(false)} />
      </Match>
      <Match when={drink.milk.weighing.type === "lifted"}>
        <Lifted />
      </Match>
    </Either>
  );
}

/** The timer, for this drink's milk. */
export function MilkSteaming(props: { readonly run: Run; readonly top?: Parameters<typeof Steaming>[0]["top"] }) {
  const drink = useDrink();
  return (
    <Steaming
      top={props.top}
      run={props.run}
      before={drink.added - props.run.seconds}
      target={drink.milk.time}
      end={drink.milk.end}
      what={`${drink.milk.milk.name} Milk`}
      beside={(isSteamed) => <MilkPitcher isSteamed={isSteamed} />}
    />
  );
}

/** What becomes of this drink's milk. */
function MilkPitcher(props: { readonly isSteamed?: boolean }) {
  const drink = useDrink();
  return (
    <Pitcher
      width={PITCHER}
      steamed={drink.milk.inPitcher}
      inDrink={drink.milk.inDrink}
      growsTo={drink.about.growsTo}
      isSteamed={props.isSteamed}
    />
  );
}

const SkipMilk = () => {
  const drink = useDrink();
  return <Pill onPress={() => drink.finish()}>Skip Milk</Pill>;
};

/** Narrower than elsewhere, or minus and plus would make room for it. */
const WhichMilk = () => (
  <span class={styles.milk}>
    <MilkButton isLow />
  </span>
);

function Rows(props: { readonly onSettings: () => void }) {
  const units = useUnits();
  const drink = useDrink();
  const steam = () =>
    `${units.written("ml/s", drink.milk.steam.flow)} at ${units.written("temperature", drink.milk.steam.temperature)}`;
  const { steamOptions } = useKitchen();
  return (
    <Frame
      tone="steam"
      top={<DrinkSteps />}
      before={
        <Pill label={`Steam settings, ${steam()}`} onPress={() => props.onSettings()}>
          {steam()}
        </Pill>
      }
      next={<WhatsNext what="steam" />}
      skip={<SkipMilk />}
    >
      <div class={styles.plan}>
        <div class={styles.rows}>
          <Show when={steamOptions.now.weighsMilk}>
            <HowMuch />
          </Show>
          <HowLong />
        </div>
        <MilkPitcher />
      </div>
    </Frame>
  );
}

/** The ring is what's in the pitcher, so it starts with nothing. */
const IN_PITCHER: Range = { ...MILK_AMOUNTS, min: 0 };

/** How large the two rings are. */
const RING = 172;

/** How the amount compares with the target, once milk goes in. */
type Amount = "tooLittle" | "right" | "tooMuch";

function HowMuch() {
  const units = useUnits();
  const unsaved = useUnsaved();
  const station = useStation();
  const drink = useDrink();
  const lostScale = useLostScale();
  const step = drink.milk;
  const readings = () => station.scale?.readings;
  /** Its weight isn't milk, so only the top bar has it. */
  const hasCup = () => isShotThere(step.weighing);
  /** Before there's milk to weigh, it only shows what the scale says, so that the two always agree. */
  const needsZero = () => step.grams === undefined && !hasCup() && isTakenOff(readings()?.weight);
  showsWeight(() => !hasCup() && !needsZero());
  const amount = (): Amount | undefined => {
    if (step.grams === undefined) return undefined;
    const by = step.grams - step.target;
    if (Math.abs(by) <= step.target * NEAR) return "right";
    return by > 0 ? "tooMuch" : "tooLittle";
  };
  const shown = () => step.grams ?? (hasCup() ? 0 : Math.max(0, readings()?.weight ?? 0));
  const heading = () => {
    const now = amount();
    if (!readings()) return "No scale";
    if (now === "right") return "On target";
    if (now === "tooMuch") return `${units.written(step.milk, (step.grams ?? 0) - step.target)} over`;
    if (now === "tooLittle") return `${units.written(step.milk, step.target - (step.grams ?? 0))} to go`;
    if (step.weighing.type === "pitcher") return "Is this the empty pitcher?";
    if (hasCup()) return "Swap the cup for the empty pitcher";
    return step.weighing.type === "zeroing" ? "Zeroing" : "Empty pitcher on the scale";
  };
  const isSomethingElse = () => step.grams === undefined && Math.round(shown()) > 0;
  const zero = createCommand(() => step.zero());
  return (
    <section class={styles.row} aria-label="How much milk" data-amount={readings() && amount()}>
      <DialFace
        label="Milk to steam"
        size={RING}
        value={step.target}
        kind={step.milk}
        range={IN_PITCHER}
        filledTo={readings() ? (step.grams ?? 0) : 0}
        onChange={(value) => step.changeTarget(grams(within(MILK_AMOUNTS, value)))}
      >
        <Show when={readings()} fallback={<b class={styles.unavailable}>Unavailable</b>}>
          <Show
            when={needsZero()}
            fallback={
              <>
                <Figure number={units.live(step.milk, shown())} kind={step.milk} size={52} />
                <small class={styles.below}>
                  {isSomethingElse() ? "on the scale" : `of ${units.written(step.milk, step.target)}`}
                </small>
              </>
            }
          >
            <RingZero ring={RING} isBusy={zero.isBusy()} onPress={zero.run} />
          </Show>
        </Show>
      </DialFace>
      <div class={styles.about}>
        <h1>
          <span role="status">{zero.problem() ?? heading()}</span>
        </h1>
        <div class={styles.side}>
          <Either>
            <Match when={!readings()}>
              <Show when={lostScale()}>{(scale) => <Reconnect scale={scale()} />}</Show>
            </Match>
            <Match when={step.weighing.type === "pouring"}>
              <Pill isDisabled={zero.isBusy()} onPress={zero.run}>
                Zero again
              </Pill>
            </Match>
            <Match when={step.weighing.type === "weighed"}>
              <Pill onPress={() => step.weighAgain()}>Weigh again</Pill>
            </Match>
          </Either>
        </div>
        <div class={styles.controls}>
          <Stepper
            label="Milk in the drink"
            value={step.inDrink}
            kind={step.milk}
            range={MILK_AMOUNTS}
            showsValue
            note="for the drink"
            {...unsaved.about("milk")}
            onChange={(value) => step.changeInDrink(grams(value))}
          />
          <Show when={step.weighing.type === "pitcher" && readings()} fallback={<WhichMilk />}>
            <Pill isMain isDisabled={zero.isBusy()} onPress={zero.run}>
              Yes, zero it
            </Pill>
          </Show>
        </div>
        <div class={styles.which}>
          <Show when={step.isTooLittle} fallback={<ToSteam />}>
            <TooLittle />
          </Show>
        </div>
      </div>
    </section>
  );
}

/** A scale has grams, and a pitcher has lines for ml or ounces. With both, people notice that they aren't the same. */
function ToSteam() {
  const units = useUnits();
  const step = useDrink().milk;
  /** Beside a weight, "oz" alone would be taken for one. */
  const fluid = (volume: string) => volume.replace("oz", " fl oz");
  const both = () => {
    const weight = `${Math.round(step.inPitcher)}g`;
    if (units.now.milk !== "g") return `${fluid(units.written(step.milk, step.inPitcher))} = ${weight}`;
    return `${weight} = ${fluid(units.written("water", volumeOfWeight(step.inPitcher, step.milk.density)))}`;
  };
  return <>{both()} to steam</>;
}

function TooLittle() {
  const units = useUnits();
  const drink = useDrink();
  return (
    <span class={styles.off}>
      Under {units.written(drink.milk.milk, drink.milk.least)} may be too shallow to steam well
    </span>
  );
}

function Reconnect(props: { readonly scale: Device }) {
  const command = createReconnect(() => props.scale);
  const why = useWhyGone(command);
  return (
    <>
      <ReconnectPill command={command} />
      <Show when={why()}>
        <small role="status" class={styles.notFound} data-asleep={why() === ASLEEP}>
          {why() === ASLEEP ? ASLEEP : "Not found"}
        </small>
      </Show>
    </>
  );
}

function HowLong() {
  const station = useStation();
  const drink = useDrink();
  const { steamOptions } = useKitchen();
  const step = drink.milk;
  const weighs = () => steamOptions.now.weighsMilk;
  return (
    <section class={styles.row} aria-label="How long to steam">
      <DialFace
        label="Time"
        size={weighs() ? RING : 236}
        value={step.time}
        kind="s"
        range={STEAM_TIMES}
        extra={steamOptions.now.stopsItself ? step.extra : undefined}
        usual={step.isFitted ? step.usualTime : undefined}
        onChange={(seconds) => step.changeTime(seconds)}
      />
      <div class={styles.about}>
        <h1>
          <Show
            when={step.isFitted}
            fallback={steamOptions.now.stopsItself ? `Plus ${step.extra}s extra` : "Until you stop it"}
          >
            <span class={styles.fitted}>
              {step.usualTime}s → {step.time}s <small>to fit the milk</small>
            </span>
          </Show>
        </h1>
        <div class={styles.controls}>
          <Stepper
            label="Time"
            value={step.time}
            kind="s"
            range={STEAM_TIMES}
            was={step.was}
            isUnsaved={step.was !== undefined}
            onChange={(seconds) => step.changeTime(seconds)}
          />
          <Show when={weighs()} fallback={<WhichMilk />}>
            <span class={station.scale?.readings ? undefined : styles.dimmed}>
              <Switch
                label="Fit to milk"
                isOn={steamOptions.now.fitsTime}
                onChange={(fitsTime) => steamOptions.change((now) => ({ ...now, fitsTime }))}
              />
            </span>
          </Show>
        </div>
        <div class={styles.which}>
          <Either>
            <Match when={step.isCalibrationOff}>
              <CalibrationOff />
            </Match>
            {/* Somebody has just changed it, and may go back. */}
            <Match when={step.was !== undefined}>
              <WhichDrinks />
            </Match>
            <Match when={step.isEstimate}>
              <NotCalibrated />
            </Match>
          </Either>
        </div>
      </div>
    </section>
  );
}

/** Whether a changed time is for every drink with this milk. */
function WhichDrinks() {
  const drink = useDrink();
  const name = () => drink.about.name;
  return (
    <Show
      when={drink.milk.hasOwnTime}
      fallback={
        <>
          <span>All drinks with {drink.milk.milk.name} Milk</span>
          <Pill onPress={() => drink.milk.setOwnTime(true)}>Only {name()}</Pill>
        </>
      }
    >
      <span>Only for {name()}</span>
      <Pill onPress={() => drink.milk.setOwnTime(false)}>Use for all</Pill>
    </Show>
  );
}

/** Only a nudge. The time on the dial is the best one there is, so nothing there should make anybody doubt it. */
function NotCalibrated() {
  const drink = useDrink();
  const calibrating = useCalibrating();
  return (
    <>
      <span>Not calibrated yet</span>
      <Pill onPress={() => calibrating.begin(drink.milk.milk.id)}>Calibrate</Pill>
    </>
  );
}

/** It warns, and doesn't correct the time, because nobody has measured yet how it would have to. */
function CalibrationOff() {
  const units = useUnits();
  const drink = useDrink();
  const calibrating = useCalibrating();
  return (
    <>
      <span class={styles.off}>Calibrated at {calibratedElsewhere(units, drink.milk.milk)}. The time may be off.</span>
      <Pill onPress={() => calibrating.begin(drink.milk.milk.id)}>Calibrate</Pill>
    </>
  );
}

/** The pitcher is in somebody's hand, and they look from the side. */
function Lifted() {
  const units = useUnits();
  const drink = useDrink();
  const step = drink.milk;
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<WhatsNext what="steam" />} skip={<SkipMilk />}>
      <BesideTimer beside={<MilkPitcher />}>
        <Stepper
          label="Time"
          value={step.time}
          kind="s"
          range={STEAM_TIMES}
          isLarge
          onChange={(seconds) => step.changeTime(seconds)}
        >
          <TimerRing
            size={TIMER}
            number={String(Math.floor(drink.added))}
            kind="s"
            below={`of ${step.time}s`}
            part={drink.added / step.end}
            targetAt={step.time / step.end}
          />
        </Stepper>
        <div class={styles.below}>
          <Show
            when={step.isCalibrationOff}
            fallback={
              <p>
                {units.written(step.milk, step.grams ?? 0)} of {step.milk.name} Milk. Stops at {step.end}s
              </p>
            }
          >
            <p class={styles.calibration}>
              <CalibrationOff />
            </p>
          </Show>
          <p>
            <Show when={step.isTooLittle}>
              <TooLittle />
            </Show>
          </p>
        </div>
      </BesideTimer>
    </Frame>
  );
}

function Stopped() {
  const drink = useDrink();
  return (
    <Frame
      tone="steam"
      top={<DrinkSteps />}
      next={
        <>
          <MainButton onPress={() => drink.steamMore()}>Steam more</MainButton>
          <MainButton isQuiet onPress={() => drink.finish()}>
            Finish
          </MainButton>
        </>
      }
    >
      <div class={styles.stopped}>
        <h1>
          Stopped at {secondsOf(drink.added)} of {drink.milk.time}s
        </h1>
        <p>You can go on from here, or leave it at that.</p>
      </div>
    </Frame>
  );
}

function Settings(props: { readonly onDone: () => void }) {
  const step = useDrink().milk;
  const unsaved = useUnsaved();
  return (
    <SteamSettings
      top={<DrinkSteps />}
      name={`${step.milk.name} Milk`}
      steam={step.steam}
      about={(key) => unsaved.about(key === "flow" ? "steamFlow" : "steamTemperature")}
      onChange={(part) => step.changeSteam(part)}
      onDone={() => props.onDone()}
    >
      <SettingsRow name="Pitcher">
        <Setting name="Minimum to steam">
          <Stepper
            label="Minimum to steam"
            value={step.least}
            kind={step.milk}
            range={LEAST_MILKS}
            showsValue
            {...unsaved.about("leastMilk")}
            onChange={(value) => step.changeLeast(grams(value))}
          />
        </Setting>
      </SettingsRow>
      <div class={styles.note}>
        <Show
          when={step.isCalibrationOff}
          fallback={
            <>
              <LeftOver />
              <MakeItTheLeast />
            </>
          }
        >
          <CalibrationOff />
        </Show>
      </div>
    </SteamSettings>
  );
}

/** What a higher minimum costs. Of the plan, because what was poured this time is only this time. */
function LeftOver() {
  const units = useUnits();
  const drink = useDrink();
  const amount = () => {
    const { settings } = drink.turned;
    return Math.round(steamedFor(settings, drink.milk.least) - settings.milk);
  };
  return (
    <Show when={amount() > 0}>
      <span>
        About {units.written(drink.milk.milk, amount())} is left over from each {drink.about.name}
      </span>
    </Show>
  );
}

/** Somebody who has just weighed what steams well doesn't have to type it. */
function MakeItTheLeast() {
  const units = useUnits();
  const step = useDrink().milk;
  const weighed = () => {
    const now = step.weighing;
    return now.type === "weighed" || now.type === "lifted" ? within(LEAST_MILKS, now.grams) : undefined;
  };
  /** Less than the drink takes is a short pour, and not what the pitcher needs. */
  const offered = () => {
    const now = weighed();
    return now !== undefined && now >= step.inDrink && now !== step.least ? now : undefined;
  };
  return (
    <Show when={offered()}>
      {(weight) => (
        <Pill onPress={() => step.makeLeast(grams(weight()))}>
          Make {units.written(step.milk, weight())} the minimum
        </Pill>
      )}
    </Show>
  );
}
