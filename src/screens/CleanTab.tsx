import { Match, onSettled, Show, Switch } from "solid-js";
import { ChoiceRow } from "../components/ChoiceRow.tsx";
import type { Choice } from "../components/choices.ts";
import { InTheWay, MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Switch as Toggle } from "../components/Switch.tsx";
import { Steps, type Step } from "../components/Steps.tsx";
import { useCleaning, type Cleaning, type CleaningJob } from "../drink/cleaning.ts";
import { CLEANING_STEPS, STEPS_WITHOUT_DETERGENT, type CleaningStep } from "../kitchen/cleanings.ts";
import { useStation } from "../station/context.ts";
import type { Run } from "../station/runs.ts";
import styles from "./CleanTab.module.css";
import { Flush, Flushing } from "./Flush.tsx";
import { Frame } from "./Frame.tsx";
import { RemindMe } from "./RemindMe.tsx";
import { Running } from "./Running.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { daysAgo, lengthOf } from "./words.ts";

/** A quick flush, or a cleaning with detergent. */
export function CleanTab() {
  const station = useStation();
  const cleaning = useCleaning();
  // Decaid doesn't say when they change.
  onSettled(() => void station.profiles.ask());
  const isFlushing = () => {
    const { latest } = station.runs;
    return latest?.what === "flush" && latest.phase !== "over";
  };
  return (
    <Switch fallback={<Flush top={<Jobs />} />}>
      <Match when={isFlushing()}>
        <Flushing />
      </Match>
      <Match when={cleaning.run}>{(run) => <CleaningNow run={run()} />}</Match>
      <Match when={cleaning.job && cleaning.step === "done"}>
        <Done />
      </Match>
      <Match when={cleaning.job}>{(job) => <ByHand job={job()} />}</Match>
    </Switch>
  );
}

const FLUSH = "flush";

function Jobs(props: { readonly isRunning?: boolean }) {
  const cleaning = useCleaning();
  const now = Date.now();
  const choices = (): readonly Choice<string>[] => [
    { value: FLUSH, name: "Flush", detail: "A quick rinse" },
    ...(cleaning.jobs ?? []).map(({ title, name, lastDone }) => ({
      value: title,
      name,
      detail: lastDone === undefined ? "Not done yet" : `Last done ${daysAgo(lastDone, now)}`,
    })),
  ];
  return (
    <ChoiceRow
      label="Cleaning"
      height="tall"
      choices={choices()}
      chosen={cleaning.job?.title ?? FLUSH}
      // What was begun with detergent has to be rinsed first.
      isLocked={props.isRunning || (cleaning.hasDetergent && cleaning.job !== undefined)}
      onChoose={(title) => cleaning.choose(title === FLUSH ? undefined : title)}
    />
  );
}

const NAMES: Readonly<Record<CleaningStep, string>> = {
  detergent: "Detergent",
  run: "Run",
  rinse: "Rinse",
  waterOnly: "Water Only",
};

function Top(props: { readonly isRunning?: boolean }) {
  const cleaning = useCleaning();
  const steps = (): readonly Step<CleaningStep>[] => {
    const { step } = cleaning;
    const all = cleaning.usesDetergent ? CLEANING_STEPS : STEPS_WITHOUT_DETERGENT;
    const at = step === "done" ? all.length : all.indexOf(step);
    return all.map((value, index) => ({
      value,
      // As in a drink, because there's none to name it after.
      name: value === "detergent" && !cleaning.usesDetergent ? "Setup" : NAMES[value],
      state: index < at ? "done" : index === at ? "now" : "ahead",
      result: "",
      canOpen: !props.isRunning && canGoTo(value, cleaning),
    }));
  };
  return (
    <>
      <Jobs isRunning={props.isRunning ?? false} />
      <Show when={cleaning.job && cleaning.step !== "done" ? cleaning.step : undefined}>
        {(step) => (
          <div class={styles.steps}>
            <Steps steps={steps()} open={step()} onOpen={(value) => cleaning.open(value)} />
          </div>
        )}
      </Show>
    </>
  );
}

/** One step back or ahead, but never past a run that hasn't been. */
function canGoTo(value: CleaningStep, { step, hasDetergent }: Cleaning): boolean {
  const pair: readonly CleaningStep[] = hasDetergent ? ["rinse", "waterOnly"] : ["detergent", "run"];
  return value !== step && pair.includes(value);
}

/** What somebody has to do themselves, in words large enough to read from beside the machine. */
function ByHand(props: { readonly job: CleaningJob }) {
  const cleaning = useCleaning();
  const isRun = () => cleaning.step === "run" || cleaning.step === "waterOnly";
  const after = () => (cleaning.step === "rinse" ? "waterOnly" : "run");
  return (
    <Frame
      top={<Top />}
      next={<RunNext />}
      notices={
        <Show when={cleaning.hasDetergent}>
          <Pill isRisky onPress={() => cleaning.skipRinse()}>
            Skip rinse
          </Pill>
        </Show>
      }
      onward={
        isRun() ? undefined : (
          <MainButton goesOn onPress={() => cleaning.open(after())}>
            Next: {NAMES[after()]}
          </MainButton>
        )
      }
    >
      <div class={styles.words}>
        <Show when={cleaning.step === "detergent"}>
          <div class={styles.detergent}>
            <Toggle
              isLarge
              label="Detergent"
              isOn={cleaning.usesDetergent}
              onChange={(isOn) => cleaning.useDetergent(isOn)}
            />
          </div>
        </Show>
        <p class={styles.what}>
          <Show when={cleaning.wasStopped}>
            <b>Stopped early.{cleaning.hasDetergent ? " There may still be detergent inside." : ""}</b>{" "}
          </Show>
          {whatToDo(cleaning, props.job)}
        </p>
        <p class={styles.about}>
          {props.job.name}, {lengthOf(props.job)}
          {cleaning.usesDetergent ? " for each run" : ""}
        </p>
      </div>
      <Show when={cleaning.step === "detergent"}>
        <RemindMe job={props.job} />
      </Show>
    </Frame>
  );
}

function RunNext() {
  const cleaning = useCleaning();
  // Only while this is on screen does a tap on Espresso clean.
  onSettled(() => cleaning.show());
  return (
    <Show when={cleaning.isLoaded} fallback={<InTheWay>Getting the machine ready</InTheWay>}>
      <WhatsNext what="cleaning" />
    </Show>
  );
}

function whatToDo({ step, usesDetergent }: Cleaning, { isSpringClean }: CleaningJob): string {
  switch (step) {
    case "detergent":
      if (!usesDetergent) {
        return isSpringClean
          ? "Lock the Spring Clean in, with its port over the drip tray."
          : "Put the blind basket in, and lock it in.";
      }
      return isSpringClean
        ? "Put a little espresso machine detergent on the piston of the Spring Clean, and lock it in with its port over the drip tray."
        : "Put the blind basket in, with a little espresso machine detergent, and lock it in.";
    case "run":
      return usesDetergent ? "Two runs in all: this one cleans, and the next one rinses." : "One run, with only water.";
    case "rinse":
      return isSpringClean
        ? "Once the pressure is gone, take the Spring Clean out, rinse it, and lock it in again without detergent."
        : "Take the basket out, rinse it, and lock it in again without detergent.";
    case "waterOnly":
      return "The same again, with only water.";
    case "done":
      return "";
  }
}

function CleaningNow(props: { readonly run: Run }) {
  const cleaning = useCleaning();
  const seconds = () => cleaning.job?.seconds;
  return (
    <Running
      top={<Top isRunning />}
      number={String(Math.floor(props.run.seconds))}
      kind="s"
      below={cleaning.job ? (cleaning.job.isMeasured ? `of ${seconds()}s` : `of ${seconds()}s at most`) : ""}
      part={props.run.seconds / (seconds() ?? Infinity)}
      facts={[]}
    />
  );
}

function Done() {
  const cleaning = useCleaning();
  return (
    <Frame top={<Top />} next={<MainButton onPress={() => cleaning.choose(undefined)}>Done</MainButton>}>
      <div class={styles.words}>
        <h1 class={styles.clean}>Clean</h1>
        <p class={styles.about}>
          {cleaning.job?.isSpringClean
            ? "Take the Spring Clean out, and put the basket back."
            : "Put the normal basket back."}{" "}
          {cleaning.isLoaded ? "Loading your recipe again." : "Your recipe is loaded again."}
        </p>
      </div>
    </Frame>
  );
}
