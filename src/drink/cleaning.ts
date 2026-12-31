// A cleaning, step by step. The machine runs it as an espresso, with a profile that takes the recipe's place meanwhile.

import { createContext, createEffect, createMemo, createSignal, onCleanup, untrack, useContext } from "solid-js";
import type { Cleanings, CleaningStep, Underway } from "../kitchen/cleanings.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { Cleaned, Reminder } from "../kitchen/upkeep.ts";
import { isMaking } from "../station/machine-state.ts";
import type { CommandResult } from "../station/command.ts";
import type { SavedProfile } from "../station/profiles.ts";
import type { Run } from "../station/runs.ts";
import type { Station } from "../station/station.ts";

const TRY_AGAIN_MS = 3_000;
/** The machine reports a few times a second, and its steps end a moment after they should. */
const ROUGHLY_S = 1;
const FRESH = { usesDetergent: true, hasDetergent: false, wasStopped: false } as const;

export interface CleaningJob extends Cleaned {
  /** The title of its profile, which stays the same when Decaid has a new version of it. */
  readonly title: string;
  /** It goes on the group head instead of a basket. */
  readonly isSpringClean: boolean;
  /** One run, in seconds, and whether that's how long it took here, or only the most that it can take. */
  readonly seconds: number;
  readonly isMeasured: boolean;
  /** In ms. `undefined` if Ritual never saw it. */
  readonly lastDone: number | undefined;
}

export interface Cleaning {
  /** `undefined` until Decaid has said which there are. */
  readonly jobs: readonly CleaningJob[] | undefined;
  /** `undefined` for a quick flush. */
  readonly job: CleaningJob | undefined;
  choose(title: string | undefined): void;
  /** `undefined` for never. */
  remind(title: string, reminder: Reminder | undefined): void;
  /** Somebody did it without Ritual. It counts as one with detergent. */
  markDone(title: string): void;
  readonly step: CleaningStep | "done";
  open(step: CleaningStep): void;
  /** Whether there's any in this one, which there is until somebody says otherwise. */
  readonly usesDetergent: boolean;
  /** Before the first run. After that, `skipRinse` is how to say that there was none. */
  useDetergent(uses: boolean): void;
  /** Somebody knows that there's no detergent inside. It counts as done if the run got to its end. */
  skipRinse(): void;
  /** Then no coffee can be made, and a tap on Espresso rinses. */
  readonly hasDetergent: boolean;
  readonly wasStopped: boolean;
  /** One that's running, whoever started it. */
  readonly run: Run | undefined;
  /** Whether a tap on Espresso cleans now. */
  readonly isLoaded: boolean;
  /** The title of what coffee is brewed with, also while a cleaning takes its place. */
  readonly coffeeProfile: string | undefined;
  /** While its page is on screen. Returns how to say that it's gone. */
  show(): () => void;
}

/** The ones that come with Decaid, and what people call them. */
const NAMES: Readonly<Record<string, string>> = {
  "forward flush": "Forward Flush",
  "forward flush x5": "Forward Flush ×5",
  "weber spring clean": "Spring Clean",
};
const ORDER = Object.values(NAMES);
const placeOf = (name: string) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);
const nameOf = ({ name }: SavedProfile) => NAMES[name.toLowerCase()] ?? name;

export function createCleaning(station: Station, kitchen: Kitchen): Cleaning {
  const { cleanings } = kitchen;
  const [showing, setShowing] = createSignal(0);
  const underway = () => cleanings.now.underway;
  const jobs = createMemo(() =>
    station.profiles.forCleaning
      ?.map((profile) => toJob(profile, cleanings.now))
      .sort((a, b) => placeOf(a.name) - placeOf(b.name)),
  );
  const job = createMemo(() => jobs()?.find(({ title }) => title === underway()?.title));
  const profile = createMemo(() => station.profiles.forCleaning?.find(({ title }) => title === underway()?.title));
  const goOn = (part: Partial<Underway>) =>
    cleanings.change((now) => (now.underway ? { ...now, underway: { ...now.underway, ...part } } : now));

  createEffect(
    () => {
      // The screensaver says when one is due, and nobody may have opened the Clean tab since.
      const isNeeded = underway() !== undefined || Object.keys(cleanings.now.reminders).length > 0;
      return isNeeded && station.profiles.forCleaning === undefined;
    },
    (isUnknown) => {
      if (isUnknown) void station.profiles.ask();
    },
  );

  const run = createMemo(() => {
    const { latest } = station.runs;
    return latest?.what === "cleaning" ? latest : undefined;
  });
  let lastRun = 0;
  createEffect(run, (now) => {
    const current = untrack(underway);
    if (!now || !current || now.seconds === 0 || now.number <= lastRun) return;
    const { step } = current;
    if (now.phase !== "over") {
      if (step === "run" && current.usesDetergent && !current.hasDetergent) goOn({ hasDetergent: true });
      return;
    }
    lastRun = now.number;
    if (step !== "run" && step !== "waterOnly") return;
    const isWhole = gotToTheEnd(now, untrack(profile));
    if (isWhole) {
      cleanings.change((all) => ({ ...all, took: { ...all.took, [current.title]: Math.round(now.seconds) } }));
    }
    if (step === "run" && current.usesDetergent) {
      return goOn({ step: "rinse", hasDetergent: true, wasStopped: !isWhole });
    }
    if (!isWhole) return goOn({ wasStopped: true });
    finish(current.title);
  });
  function finish(title: string): void {
    goOn({ step: "done", hasDetergent: false, wasStopped: false });
    note(title, untrack(underway)?.usesDetergent !== false);
  }
  function note(title: string, hadDetergent: boolean): void {
    const now = { [title]: Date.now() };
    cleanings.change((all) => ({
      ...all,
      done: { ...all.done, ...now },
      withDetergent: hadDetergent ? { ...all.withDetergent, ...now } : all.withDetergent,
    }));
  }

  /**
   * What the machine should clean with. Until there's detergent inside, only while somebody looks at the page that says to tap
   * Espresso, because on any other they'd expect coffee. After that, always: rinsing is what's safe then.
   */
  const wanted = createMemo(() => {
    const now = underway();
    if (!now || now.step === "done") return undefined;
    return now.hasDetergent || (now.step === "run" && showing() > 0) ? profile() : undefined;
  });
  const [attempt, setAttempt] = createSignal(0);
  let isSwitching = false;
  /** `undefined` for the recipe. */
  let latestWanted: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  createEffect(
    () => {
      const { machine } = station;
      const state = machine?.readings?.state;
      if (!machine?.profile || !state || isMaking(state)) return undefined;
      const now = {
        wanted: wanted(),
        title: machine.profile.title,
        isRecipe: machine.profile.isForDrinking,
        recipe: cleanings.now.recipe,
      };
      return { ...now, attempt: attempt() };
    },
    (now) => {
      if (!now) return;
      latestWanted = now.wanted?.id;
      if (isSwitching) return;
      const { wanted: next, title, isRecipe, recipe } = now;
      if (next) {
        if (title === next.title) return;
        const before = untrack(() => station.machine?.loaded);
        if (isRecipe) cleanings.change((all) => ({ ...all, recipe: before }));
        void switchTo(() => station.profiles.use(next.id));
      } else if (recipe) {
        // Somebody chose another recipe meanwhile, such as in another skin. Then that one stays.
        if (isRecipe) forgetRecipe();
        else
          void switchTo(
            async () => (await untrack(() => station.machine)?.load(recipe)) ?? { type: "unreachable" },
            forgetRecipe,
          );
      }
    },
  );
  const forgetRecipe = () => cleanings.change((all) => ({ ...all, recipe: undefined }));
  async function switchTo(load: () => Promise<CommandResult>, afterward?: () => void): Promise<void> {
    isSwitching = true;
    const wantedThen = latestWanted;
    const result = await load();
    isSwitching = false;
    if (result.type === "done") afterward?.();
    else console.error("The machine didn't take the profile:", result);
    // At once only for something else, or it would never stop asking a Decaid that says yes and does nothing.
    clearTimeout(timer);
    timer = setTimeout(() => setAttempt((count) => count + 1), latestWanted === wantedThen ? TRY_AGAIN_MS : 0);
  }

  return {
    get jobs() {
      return jobs();
    },
    get job() {
      return job();
    },
    choose(title) {
      if (untrack(underway)?.hasDetergent) return;
      const next: Underway | undefined = title === undefined ? undefined : { title, step: "detergent", ...FRESH };
      cleanings.change((now) => ({ ...now, underway: next }));
    },
    remind(title, reminder) {
      cleanings.change((all) => {
        const { [title]: _, ...others } = all.reminders;
        return { ...all, reminders: reminder ? { ...others, [title]: reminder } : others };
      });
    },
    markDone: (title) => note(title, true),
    get step() {
      return underway()?.step ?? "detergent";
    },
    open: (step) => goOn({ step }),
    get usesDetergent() {
      return underway()?.usesDetergent ?? true;
    },
    useDetergent(uses) {
      if (!untrack(underway)?.hasDetergent) goOn({ usesDetergent: uses });
    },
    skipRinse() {
      const now = untrack(underway);
      if (!now?.hasDetergent) return;
      // What was stopped wasn't a cleaning, so there's nothing to be done with.
      if (now.wasStopped) cleanings.change((all) => ({ ...all, underway: undefined }));
      else finish(now.title);
    },
    get hasDetergent() {
      return underway()?.hasDetergent ?? false;
    },
    get wasStopped() {
      return underway()?.wasStopped ?? false;
    },
    get run() {
      const now = run();
      return now && now.phase !== "over" ? now : undefined;
    },
    get isLoaded() {
      const now = underway();
      return now !== undefined && station.machine?.profile?.title === now.title;
    },
    get coffeeProfile() {
      const now = station.machine?.profile;
      // Another skin can have loaded one, and then nobody knows what was there before.
      const before = now?.isForDrinking === false ? cleanings.now.recipe : undefined;
      return before?.profile.title ?? now?.title;
    },
    show() {
      setShowing((count) => count + 1);
      return () => setShowing((count) => count - 1);
    },
  };
}

/** The machine doesn't say why it stopped, but in its last step it can only have been early if there was time left. */
function gotToTheEnd({ furthestStep, secondsAtStep }: Run, profile: SavedProfile | undefined): boolean {
  const last = profile?.steps[profile.steps.length - 1];
  if (!profile || !last || furthestStep < profile.steps.length - 1) return false;
  return last.canEndEarly || secondsAtStep >= last.seconds - ROUGHLY_S;
}

function toJob(profile: SavedProfile, { done, withDetergent, reminders, took }: Cleanings): CleaningJob {
  const { title } = profile;
  const measured = took[title];
  const name = nameOf(profile);
  const reminder = reminders[title];
  return {
    title,
    name,
    isSpringClean: name === "Spring Clean",
    seconds: measured ?? profile.steps.reduce((sum, { seconds }) => sum + seconds, 0),
    isMeasured: measured !== undefined,
    lastDone: done[title],
    reminder,
    countedFrom: (reminder?.countsWaterOnly ? done : withDetergent)[title],
  };
}

export const CleaningContext = createContext<Cleaning>();
export const useCleaning = (): Cleaning => useContext(CleaningContext);
