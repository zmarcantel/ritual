// The Milk step: how much, how long to steam it, and the timer. The guide's page on milk shows each of these.

import { createSignal, Match, Show, Switch as Either } from "solid-js";
import { within, type Range } from "../components/range.ts";
import { DialFace } from "../components/Dial.tsx";
import { Figure } from "../components/Figure.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { createCommand } from "../components/command.ts";
import { liveNumber } from "../components/quantity.ts";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { TimerRing } from "../components/TimerRing.tsx";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink } from "../drink/drink.ts";
import { NEAR } from "../drink/milk.ts";
import { DRINKS, MILK_AMOUNTS } from "../kitchen/drinks.ts";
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
import { createReconnect, ReconnectPill, useLostScale } from "./reconnect.tsx";
import { SteamDials } from "./SteamDials.tsx";
import { Steaming } from "./Steaming.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { secondsOf } from "./words.ts";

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
  const { steamOptions } = useKitchen();
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<WhatsNext what="steam" />} skip={<SkipMilk />}>
      <div class={styles.rows}>
        <Show when={steamOptions.now.weighsMilk}>
          <HowMuch />
        </Show>
        <HowLong onSettings={() => props.onSettings()} />
      </div>
    </Frame>
  );
}

/** The ring is what's in the pitcher, so it starts with nothing. */
const IN_PITCHER: Range = { ...MILK_AMOUNTS, min: 0 };

/** How the amount compares with the target, once milk goes in. */
type Amount = "tooLittle" | "right" | "tooMuch";

function HowMuch() {
  const station = useStation();
  const drink = useDrink();
  const lostScale = useLostScale();
  const step = drink.milk;
  const readings = () => station.scale?.readings;
  /** Its weight isn't milk, so only the top bar has it. */
  const hasCup = () => isShotThere(step.weighing, drink.shot?.weight);
  showsWeight(() => !hasCup());
  const amount = (): Amount | undefined => {
    if (step.grams === undefined) return undefined;
    const by = step.grams - step.target;
    if (Math.abs(by) <= step.target * NEAR) return "right";
    return by > 0 ? "tooMuch" : "tooLittle";
  };
  /** Until milk goes in, that's whatever is on the scale. */
  const shown = () => {
    const { weighing, grams } = step;
    if (grams !== undefined) return grams;
    if (hasCup()) return 0;
    return Math.max(0, (readings()?.weight ?? 0) - ("empty" in weighing ? weighing.empty : 0));
  };
  const heading = () => {
    const now = amount();
    if (!readings()) return "No scale";
    if (now === "right") return "On target";
    if (now === "tooMuch") return `${(step.grams ?? 0) - step.target}g over`;
    if (now === "tooLittle") return `${step.target - (step.grams ?? 0)}g to go`;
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
        size={172}
        value={step.target}
        unit="g"
        range={IN_PITCHER}
        filledTo={readings() ? (step.grams ?? 0) : 0}
        onChange={(grams) => step.changeTarget(within(MILK_AMOUNTS, grams))}
      >
        <Show when={readings()} fallback={<b class={styles.unavailable}>Unavailable</b>}>
          <Figure number={liveNumber(shown(), 0)} unit="g" size={52} />
          <small class={styles.below}>{isSomethingElse() ? "on the scale" : `of ${step.target}g`}</small>
        </Show>
      </DialFace>
      <div class={styles.about}>
        <h1>
          <span role="status">{zero.problem() ?? heading()}</span>
        </h1>
        <div class={styles.controls}>
          <Stepper
            label="Milk in the drink"
            value={step.inDrink}
            unit="g"
            range={MILK_AMOUNTS}
            showsValue
            onChange={(grams) => step.changeInDrink(grams)}
          />
          <Show when={step.weighing.type === "pitcher" && readings()} fallback={<WhichMilk />}>
            <Pill isMain isDisabled={zero.isBusy()} onPress={zero.run}>
              Yes, zero it
            </Pill>
          </Show>
        </div>
        <div class={styles.which}>
          <SteamedAndDrunk />
        </div>
      </div>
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
    </section>
  );
}

/** What's in the pitcher isn't what's in the drink, unless the drink takes all of it. */
function SteamedAndDrunk() {
  const step = useDrink().milk;
  return (
    <Show when={step.isTooLittle} fallback={<ToSteam />}>
      <TooLittle />
    </Show>
  );
}

function ToSteam() {
  const step = useDrink().milk;
  return (
    <Show when={step.target > step.inDrink}>
      <span>
        {step.target}g to steam, {step.inDrink}g in the drink
      </span>
    </Show>
  );
}

function TooLittle() {
  const { steamOptions } = useKitchen();
  return <span class={styles.off}>Under {steamOptions.now.leastMilk}g may be too shallow to steam well</span>;
}

function Reconnect(props: { readonly scale: Device }) {
  const command = createReconnect(() => props.scale);
  return (
    <>
      <ReconnectPill command={command} />
      <Show when={command.problem()}>
        <small role="alert" class={styles.notFound}>
          Not found
        </small>
      </Show>
    </>
  );
}

function HowLong(props: { readonly onSettings: () => void }) {
  const station = useStation();
  const drink = useDrink();
  const { steamOptions } = useKitchen();
  const step = drink.milk;
  const weighs = () => steamOptions.now.weighsMilk;
  return (
    <section class={styles.row} aria-label="How long to steam">
      <DialFace
        label="Time"
        size={weighs() ? 172 : 236}
        value={step.time}
        unit="s"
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
            unit="s"
            range={STEAM_TIMES}
            was={step.was}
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
          <Show when={step.isCalibrationOff} fallback={<WhichDrinks />}>
            <CalibrationOff />
          </Show>
        </div>
      </div>
      <div class={styles.side}>
        <Pill onPress={() => props.onSettings()}>All settings</Pill>
      </div>
    </section>
  );
}

/** Whether a changed time is for every drink with this milk. */
function WhichDrinks() {
  const drink = useDrink();
  const name = () => DRINKS[drink.kind].name;
  return (
    <Show when={drink.milk.was !== undefined}>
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
    </Show>
  );
}

/** It warns, and doesn't correct the time, because nobody has measured yet how it would have to. */
function CalibrationOff() {
  const drink = useDrink();
  const was = () => {
    const { calibratedAt, flow } = drink.milk.milk;
    if (!calibratedAt) return "";
    return calibratedAt.flow === flow ? `${calibratedAt.temperature}°` : `${calibratedAt.flow}ml/s`;
  };
  const calibrating = useCalibrating();
  return (
    <>
      <span class={styles.off}>Calibrated at {was()}. The time may be off.</span>
      <Pill onPress={() => calibrating.begin(drink.milk.milk.id)}>Calibrate</Pill>
    </>
  );
}

/** The pitcher is in somebody's hand, and they look from the side. */
function Lifted() {
  const drink = useDrink();
  const step = drink.milk;
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<WhatsNext what="steam" />} skip={<SkipMilk />}>
      <div class={styles.lifted}>
        <Stepper
          label="Time"
          value={step.time}
          unit="s"
          range={STEAM_TIMES}
          isLarge
          onChange={(seconds) => step.changeTime(seconds)}
        >
          <TimerRing
            size={340}
            number={String(Math.floor(drink.added))}
            unit="s"
            below={`of ${step.time}s`}
            part={drink.added / step.end}
            targetAt={step.time / step.end}
          />
        </Stepper>
        <p class={styles.warning}>
          <Show
            when={step.isCalibrationOff}
            fallback={
              <Show
                when={step.isTooLittle}
                fallback={
                  <>
                    {step.grams}g of {step.milk.name} Milk. Stops at {step.end}s
                  </>
                }
              >
                <TooLittle />
              </Show>
            }
          >
            <CalibrationOff />
          </Show>
        </p>
      </div>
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
  const drink = useDrink();
  const { steamOptions } = useKitchen();
  const step = drink.milk;
  return (
    <Frame
      tone="steam"
      top={<DrinkSteps />}
      next={
        <MainButton isQuiet onPress={() => props.onDone()}>
          Done
        </MainButton>
      }
    >
      <div class={styles.settings}>
        <SteamDials size={124} steam={step.steam} onChange={(part) => step.changeSteam(part)}>
          <Switch
            label="Weigh the milk"
            isOn={steamOptions.now.weighsMilk}
            onChange={(weighsMilk) => steamOptions.change((now) => ({ ...now, weighsMilk }))}
          />
          <Show when={steamOptions.now.weighsMilk}>
            <Switch
              label="Fit time to milk"
              isOn={steamOptions.now.fitsTime}
              onChange={(fitsTime) => steamOptions.change((now) => ({ ...now, fitsTime }))}
            />
          </Show>
          <Switch
            label={`Own time for ${DRINKS[drink.kind].name}`}
            isOn={step.hasOwnTime}
            onChange={(isOwn) => step.setOwnTime(isOwn)}
          />
          <LeastMilk />
        </SteamDials>
        <Show when={step.isCalibrationOff}>
          <p class={styles.warning}>
            <CalibrationOff />
          </p>
        </Show>
      </div>
    </Frame>
  );
}

/** The least that this pitcher needs. Somebody who has just steamed the right amount doesn't have to type it. */
function LeastMilk() {
  const { steamOptions } = useKitchen();
  const step = useDrink().milk;
  const change = (leastMilk: number) =>
    steamOptions.change((now) => ({ ...now, leastMilk: within(LEAST_MILKS, leastMilk) }));
  const weighed = () => {
    const { type } = step.weighing;
    return type === "weighed" || type === "lifted" ? within(LEAST_MILKS, step.grams ?? 0) : 0;
  };
  return (
    <span class={styles.least}>
      <span>Least to steam</span>
      <Stepper
        label="Least to steam"
        value={steamOptions.now.leastMilk}
        unit="g"
        range={LEAST_MILKS}
        showsValue
        onChange={change}
      />
      <Show when={weighed() > 0 && weighed() !== steamOptions.now.leastMilk}>
        <Pill onPress={() => change(weighed())}>Use {weighed()}g</Pill>
      </Show>
    </span>
  );
}
