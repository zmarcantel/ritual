import { createSignal } from "solid-js";
import type { Profile as DecaidProfile, ProfileStep as DecaidStep } from "../../.decaid/rest.ts";
import type { Transport } from "../decaid/transport.ts";
import type { CommandResult } from "./command.ts";
import { numberOf } from "./number-of.ts";
import { createQuestion } from "./question.ts";
import { textOf } from "./text-of.ts";

declare const isProfileId: unique symbol;
export type ProfileId = string & { readonly [isProfileId]: true };

/** What a step aims for. The machine may go on earlier, so `seconds` is the longest that it takes. */
export interface PlannedStep {
  readonly controls: "pressure" | "flow";
  /** In bar or ml/s. */
  readonly target: number;
  /** It gets there little by little, instead of at once. */
  readonly isGradual: boolean;
  readonly seconds: number;
  /** It goes on when it gets to some pressure or flow. */
  readonly canEndEarly: boolean;
}

/** A way to brew, from Decaid's collection. */
export interface SavedProfile {
  readonly id: ProfileId;
  /** The whole title, which is what the machine's own profile is called too. */
  readonly title: string;
  /** Decaid has no folders, but many titles have one: "A-Flow / default-dark" is in "A-Flow". */
  readonly folder: string | undefined;
  /** The title without the folder. */
  readonly name: string;
  readonly author: string | undefined;
  readonly notes: string | undefined;
  /** Of its first step, in °C. */
  readonly temperature: number | undefined;
  /** In grams. `undefined` if it's for any amount. */
  readonly targetYield: number | undefined;
  readonly steps: readonly PlannedStep[];
}

export interface Profiles {
  /** Those that make an espresso, by name. `undefined` until they've been asked for, and Decaid has answered. */
  readonly all: readonly SavedProfile[] | undefined;
  /** Those that clean the machine, which it runs as an espresso. */
  readonly forCleaning: readonly SavedProfile[] | undefined;
  /** Asks Decaid again. It doesn't announce when they change. */
  ask(): Promise<void>;
  /** As Decaid has it, to brew with later. */
  whole(id: ProfileId): DecaidProfile | undefined;
  /** From now on, the machine brews with this one. */
  use(id: ProfileId): Promise<CommandResult>;
}

/** It only steams, but it's listed as an espresso. */
const NOT_ESPRESSO = "Steam only";

export function createProfiles(
  transport: Transport,
  use: (profile: DecaidProfile, targetYield: number | undefined) => Promise<CommandResult>,
): Profiles & { forget(): void } {
  const [all, setAll] = createSignal<readonly SavedProfile[]>();
  const [forCleaning, setForCleaning] = createSignal<readonly SavedProfile[]>();
  /** As Decaid sent them, because that's how it wants them back. */
  let originals = new Map<string, DecaidProfile>();
  const question = createQuestion(
    () => askProfiles(transport),
    (found) => {
      originals = found;
      const those = (isWanted: (profile: DecaidProfile) => boolean) =>
        [...found]
          .filter(([, profile]) => isWanted(profile))
          .map(([id, profile]) => toSaved(id as ProfileId, profile))
          .sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base", numeric: true }));
      setAll(those(isEspresso));
      setForCleaning(those(isCleaning));
    },
  );
  return {
    get all() {
      return all();
    },
    get forCleaning() {
      return forCleaning();
    },
    ask: () => question.ask(),
    whole: (id) => originals.get(id),
    async use(id) {
      const profile = originals.get(id);
      if (!profile) return { type: "refused", reason: `There's no profile ${id}.` };
      // Whatever is on the scale must not stop a cleaning, and Decaid would go by the last yield. 0 is for none.
      return use(profile, isCleaning(profile) ? 0 : toSaved(id, profile).targetYield);
    },
    forget: () => question.giveUp(),
  };
}

async function askProfiles(transport: Transport): Promise<Map<string, DecaidProfile> | undefined> {
  const answer = await transport.request("GET /api/v1/profiles");
  const body: unknown = answer.type === "ok" ? answer.body : undefined;
  if (!Array.isArray(body)) return undefined;
  const found = new Map<string, DecaidProfile>();
  for (const { id, profile } of body as Partial<Record<"id" | "profile", unknown>>[]) {
    if (typeof id === "string" && isWhole(profile)) found.set(id, profile);
  }
  return found;
}

function isWhole(profile: unknown): profile is DecaidProfile {
  const { title, steps } = (profile ?? {}) as Partial<Record<keyof DecaidProfile, unknown>>;
  return typeof title === "string" && Array.isArray(steps) && steps.length > 0;
}

const isEspresso = ({ title, beverage_type: beverage }: DecaidProfile) =>
  title !== NOT_ESPRESSO && (beverage === undefined || beverage === "espresso");
const isCleaning = ({ beverage_type: beverage }: DecaidProfile) => beverage === "cleaning";

function toSaved(id: ProfileId, profile: DecaidProfile): SavedProfile {
  const slash = profile.title.indexOf("/");
  const folder = textOf(profile.title.slice(0, Math.max(0, slash)).trim());
  const inFolder = textOf(profile.title.slice(slash + 1).trim());
  const isInFolder = folder !== undefined && inFolder !== undefined;
  return {
    id,
    title: profile.title,
    folder: isInFolder ? folder : undefined,
    name: isInFolder ? inFolder : profile.title,
    author: textOf(profile.author),
    notes: textOf(profile.notes?.trim()),
    temperature: numberOf(profile.steps[0]?.temperature),
    // Decaid takes 0 for none.
    targetYield: numberOf(profile.target_weight) || undefined,
    steps: profile.steps.map(toPlanned),
  };
}

function toPlanned({ pump, pressure, flow, transition, seconds, exit }: DecaidStep): PlannedStep {
  return {
    controls: pump,
    target: numberOf(pump === "pressure" ? pressure : flow) ?? 0,
    isGradual: transition === "smooth",
    seconds: numberOf(seconds) ?? 0,
    canEndEarly: exit != null,
  };
}
