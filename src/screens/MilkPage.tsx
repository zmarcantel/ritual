// The Milk step: one band, first for the milk that's poured and then for the steam. The guide's page on milk shows each of these.

import { createSignal, Match, Show, Switch as Either } from "solid-js";
import { Band } from "../components/Band.tsx";
import { MainButton, TapWords } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Pitcher } from "../components/Pitcher.tsx";
import { createCommand } from "../components/command.ts";
import { byLines, inVolume, useUnits, type Kind } from "../components/units.ts";
import { ValueButton, ValueRow } from "../components/ValueButton.tsx";
import { useDrink } from "../drink/drink.ts";
import { NEAR } from "../drink/milk.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { isShotThere } from "../drink/weighing.ts";
import { MILK_AMOUNTS } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { STEAM_TIMES } from "../kitchen/steaming.ts";
import { grams } from "../kitchen/units.ts";
import { ASLEEP } from "../shell/status.ts";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";
import type { Device } from "../station/devices.ts";
import { BAND, BandPage, useBandWidth } from "./BandPage.tsx";
import { BackToStep } from "./BackToStep.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { FineTuning } from "./FineTuning.tsx";
import { Frame } from "./Frame.tsx";
import { MilkButton } from "./MilkSheet.tsx";
import styles from "./MilkPage.module.css";
import { createReconnect, ReconnectPill, useLostScale, useWhyGone } from "./reconnect.tsx";
import { Steamed, Steaming, stopsWhen } from "./Steaming.tsx";
import { useWayToStart, WhatsNext } from "./WhatsNext.tsx";
import { calibratedElsewhere } from "./words.ts";

export function MilkPage() {
  const drink = useDrink();
  const station = useStation();
  const { steamOptions } = useKitchen();
  /** Without a scale, only whoever pours it knows. */
  const [isPoured, setIsPoured] = createSignal(false);
  const canWeigh = () => steamOptions.now.weighsMilk && station.scale?.readings !== undefined;
  const isReady = () => {
    const { type } = drink.milk.weighing;
    if (steamOptions.now.weighsMilk && type === "lifted") return true;
    return !canWeigh() && (isPoured() || (steamOptions.now.weighsMilk && type === "weighed"));
  };
  return (
    <Either>
      <Match when={drink.run}>{(run) => <MilkSteaming run={run()} top={<DrinkSteps />} />}</Match>
      <Match when={drink.isToPour}>
        <ToPour />
      </Match>
      <Match when={drink.stage === "steamStopped"}>
        <Stopped />
      </Match>
      <Match when={isReady()}>
        <Ready canWeigh={canWeigh()} onPourAgain={() => setIsPoured(false)} />
      </Match>
      <Match when={canWeigh()}>
        <Weighing />
      </Match>
      <Match when={!canWeigh()}>
        <ByEye onPoured={() => setIsPoured(true)} />
      </Match>
    </Either>
  );
}

/** The timer, for this drink's milk. */
export function MilkSteaming(props: Pick<Parameters<typeof Steaming>[0], "run" | "top" | "above">) {
  const drink = useDrink();
  return (
    <Steaming
      {...props}
      before={drink.added - props.run.seconds}
      target={drink.milk.time}
      end={drink.milk.end}
      afterwards={
        <Show when={drink.isSteamed}>
          <MilkPitcher />
        </Show>
      }
    />
  );
}

/** What of this milk is for the cup. */
function MilkPitcher() {
  const drink = useDrink();
  return (
    <Pitcher
      steamed={drink.milk.inPitcher}
      inDrink={drink.milk.inDrink}
      density={drink.milk.milk.density}
      growsTo={drink.about.growsTo}
    />
  );
}

/** What can still be changed about the milk. It's at the same place until the steam starts. */
function Controls() {
  const drink = useDrink();
  const unsaved = useUnsaved();
  const step = drink.milk;
  const [isTuning, setIsTuning] = createSignal(false);
  return (
    <>
      <ValueRow>
        <span class={styles.milk}>
          <MilkButton isLow />
        </span>
        <ValueButton
          label="Milk in the drink"
          shortName="In the drink"
          value={step.inDrink}
          kind={inVolume(step.milk)}
          range={MILK_AMOUNTS}
          {...unsaved.about("milk")}
          onChange={(value) => step.changeInDrink(grams(value))}
        />
        <ValueButton
          label="Steam time"
          shortName="Steam"
          value={step.time}
          kind="s"
          range={STEAM_TIMES}
          was={step.was}
          isUnsaved={step.was !== undefined}
          onChange={(seconds) => step.changeTime(seconds)}
        />
        <Pill onPress={() => setIsTuning(true)}>Fine-tuning</Pill>
        <button type="button" class={styles.skip} onClick={() => drink.finish()}>
          Skip Milk
        </button>
      </ValueRow>
      <Show when={isTuning()}>
        <FineTuning onClose={() => setIsTuning(false)} />
      </Show>
    </>
  );
}

/** How the amount compares with the target, once milk goes in. */
type Amount = "tooLittle" | "right" | "tooMuch";
/** The spill is as large as it gets at this much, in g. */
const FAR_OVER = 30;

function Weighing() {
  const units = useUnits();
  const width = useBandWidth();
  const station = useStation();
  const drink = useDrink();
  const step = drink.milk;
  const weight = () => station.scale?.readings?.weight ?? 0;
  /** Its weight isn't milk, so only the top bar has it. */
  const hasCup = () => isShotThere(step.weighing);
  /** Before there's milk, it only shows what the scale says, so that the two always agree. Below 0, that number helps nobody. */
  const shown = () => step.grams ?? (hasCup() ? 0 : Math.max(0, weight()));
  const isBelowZero = () => step.grams === undefined && !hasCup() && weight() < -2;
  showsWeight(() => !hasCup() && !isBelowZero());
  const over = () => (step.grams ?? 0) - step.target;
  const amount = (): Amount | undefined => {
    if (step.grams === undefined) return undefined;
    if (Math.abs(over()) <= step.target * NEAR) return "right";
    return over() > 0 ? "tooMuch" : "tooLittle";
  };
  /** Only then does it say so, and not in passing. */
  const isPoured = () => step.weighing.type === "weighed";
  const isRight = () => isPoured() && amount() === "right";
  const headline = () => {
    switch (step.weighing.type) {
      case "pitcher":
        return "Is this the empty pitcher?";
      case "zeroing":
        return "Zeroing";
      case "pouring":
        return "Pour the milk";
      case "weighed":
        return amount() === "tooLittle" ? "Pour the milk" : "Lift the pitcher";
      default:
        return hasCup() ? "Swap the cup for the empty pitcher" : "Empty pitcher on the scale";
    }
  };
  /** As a volume, the number isn't the scale's, and somebody who looks there would think that one of them is wrong. */
  const isVolume = () => units.now.milk !== "g";
  /** What's on the scale before the milk isn't milk, so it has no volume. */
  const kind = (): Kind => (step.grams === undefined && isVolume() ? "heap" : step.milk);
  const compared = () => {
    const now = amount();
    if (now === "right") return "On target";
    if (now === "tooMuch") return `${units.written(step.milk, over())} over`;
    return now && `${units.written(step.milk, -over())} to go`;
  };
  const below = () => {
    const now = compared();
    if (now) return isVolume() ? `${now}: ${units.written("heap", step.grams ?? 0)} on the scale` : now;
    if (Math.round(shown()) > 0) return "on the scale";
    return `then ${units.written(step.milk, step.target)} of ${step.milk.name} Milk`;
  };
  /** It has to be obvious that the time changed, and why it may not work. */
  const note = () => {
    if (step.isTooLittle) return `Under ${units.written(step.milk, step.least)} may be too shallow to steam well`;
    return step.isFitted ? `Steams ${step.time}s now, not ${step.usualTime}s` : undefined;
  };
  const zero = createCommand(() => step.zero());
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<WhatsNext what="steam" isSaidAbove />}>
      <BandPage
        headline={zero.problem() ?? headline()}
        beside={
          <Either>
            <Match when={step.weighing.type === "pitcher"}>
              <Pill isMain isDisabled={zero.isBusy()} onPress={zero.run}>
                Yes, zero it
              </Pill>
            </Match>
            <Match when={step.weighing.type === "pouring"}>
              <Pill isDisabled={zero.isBusy()} onPress={zero.run}>
                Zero again
              </Pill>
            </Match>
            <Match when={isPoured()}>
              <Pill onPress={() => step.weighAgain()}>Weigh again</Pill>
            </Match>
            <Match when={isBelowZero()}>
              <Pill isDisabled={zero.isBusy()} onPress={zero.run}>
                Zero
              </Pill>
            </Match>
          </Either>
        }
        note={note()}
        noteLook={step.isTooLittle ? "warning" : "loud"}
        goal={step.grams === undefined ? undefined : units.written(step.milk, step.target)}
        isAtGoal={isRight()}
        controls={<Controls />}
      >
        <Band
          filling="milk"
          width={width()}
          height={BAND}
          number={units.live(kind(), shown())}
          kind={kind()}
          below={below()}
          part={isRight() ? 1 : (step.grams ?? 0) / step.target}
          over={amount() === "tooMuch" ? over() / FAR_OVER : 0}
          state={isRight() ? "right" : "filling"}
        />
      </BandPage>
    </Frame>
  );
}

/** Without a scale. The lines on a pitcher are for a volume. */
function ByEye(props: { readonly onPoured: () => void }) {
  const units = useUnits();
  const width = useBandWidth();
  const { steamOptions } = useKitchen();
  const lostScale = useLostScale();
  const step = useDrink().milk;
  const volume = () => byLines(step.milk);
  return (
    <Frame
      tone="steam"
      top={<DrinkSteps />}
      next={
        <MainButton isWide onPress={() => props.onPoured()}>
          Poured
        </MainButton>
      }
    >
      <BandPage
        headline="Pour the milk"
        beside={
          <Show when={steamOptions.now.weighsMilk ? lostScale() : undefined}>
            {(scale) => <Reconnect scale={scale()} />}
          </Show>
        }
        controls={<Controls />}
      >
        <Band
          filling="milk"
          width={width()}
          height={BAND}
          number={units.number(volume(), step.target)}
          kind={volume()}
          below="by eye, or by the pitcher's lines"
          part={0}
        />
      </BandPage>
    </Frame>
  );
}

function Reconnect(props: { readonly scale: Device }) {
  const command = createReconnect(() => props.scale);
  const why = useWhyGone(command);
  return (
    <>
      <Show when={why()}>
        <small role="status" class={styles.notFound} data-asleep={why() === ASLEEP}>
          {why() === ASLEEP ? ASLEEP : "Not found"}
        </small>
      </Show>
      <ReconnectPill command={command} />
    </>
  );
}

/** What to do with a pitcher in the hand, wherever this machine is started. */
export function HowToSteam(props: { readonly fallback: string }) {
  const way = useWayToStart("steam");
  return (
    <Either fallback={props.fallback}>
      <Match when={way() === "atGroupHead"}>
        <TapWords what="steam" />
      </Match>
      <Match when={way() === "onTablet"}>Hold the pitcher at the wand</Match>
    </Either>
  );
}

/** The milk is in the pitcher, and that's in somebody's hand. They look from the side. */
function Ready(props: { readonly canWeigh: boolean; readonly onPourAgain: () => void }) {
  const units = useUnits();
  const width = useBandWidth();
  const drink = useDrink();
  const step = drink.milk;
  /** Whether it was weighed, and isn't only what should be in there. */
  const isWeighed = () => step.weighing.type === "lifted" || step.weighing.type === "weighed";
  const below = () => {
    const elsewhere = step.isCalibrationOff ? calibratedElsewhere(units, step.milk) : undefined;
    if (elsewhere) return `may be off: calibrated at ${elsewhere}`;
    const amount = units.written(isWeighed() ? step.milk : byLines(step.milk), step.inPitcher);
    return `${step.isEstimate ? "estimate " : ""}for ${amount} of ${step.milk.name} Milk`;
  };
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<WhatsNext what="steam" isSaidAbove />}>
      <BandPage
        headline={<HowToSteam fallback="The milk is poured" />}
        beside={
          <Either>
            <Match when={props.canWeigh}>
              <Pill onPress={() => step.weighAgain()}>Weigh again</Pill>
            </Match>
            <Match when={!isWeighed()}>
              <Pill onPress={() => props.onPourAgain()}>Not poured yet</Pill>
            </Match>
          </Either>
        }
        note={stopsWhen(step.time, step.end)}
        goal={`${step.time}s`}
        controls={<Controls />}
      >
        <Band
          filling="steam"
          width={width()}
          height={BAND}
          number={String(step.time)}
          kind="s"
          below={below()}
          part={0}
        />
      </BandPage>
    </Frame>
  );
}

/** It's steamed, and somebody has both hands full. */
function ToPour() {
  const drink = useDrink();
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<Finish />}>
      <BandPage headline="Pour the milk into the cup">
        <Steamed seconds={drink.added} target={drink.milk.time}>
          <MilkPitcher />
        </Steamed>
      </BandPage>
    </Frame>
  );
}

/** Once more, from the summary. */
export function MilkLookBack() {
  const drink = useDrink();
  return (
    <Frame tone="steam" top={<DrinkSteps />} onward={<BackToStep />}>
      <BandPage headline="The milk you steamed">
        <Steamed seconds={drink.added} target={drink.milk.time}>
          <MilkPitcher />
        </Steamed>
      </BandPage>
    </Frame>
  );
}

function Finish() {
  const drink = useDrink();
  return (
    <MainButton isWide secondsLeft={drink.summaryIn} onPress={() => drink.finish()}>
      Finish
    </MainButton>
  );
}

/** Far too soon, so it may have been a mistake. There's no pitcher, because nobody knows how much foam there is by then. */
function Stopped() {
  const drink = useDrink();
  const station = useStation();
  const way = useWayToStart("steam");
  const rest = () => Math.max(1, drink.milk.time - Math.floor(drink.added));
  const start = createCommand(async () => {
    const starting = station.machine?.starting;
    return starting?.type === "fromScreen" ? starting.start("steam") : { type: "unreachable" };
  });
  return (
    <Frame tone="steam" top={<DrinkSteps />} next={<Finish />}>
      <BandPage
        headline={start.problem() ?? "Stopped early"}
        beside={
          <Show when={way() === "onTablet"}>
            <Pill isDisabled={start.isBusy()} onPress={start.run}>
              Steam the other {rest()}s
            </Pill>
          </Show>
        }
        note={way() === "atGroupHead" ? `Tap Steam again for the other ${rest()}s` : undefined}
        goal={`${drink.milk.time}s`}
      >
        <Steamed seconds={drink.added} target={drink.milk.time} />
      </BandPage>
    </Frame>
  );
}
