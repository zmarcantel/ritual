import { createMemo, createSignal } from "solid-js";
import { within, type Range } from "../components/range.ts";
import type { RecipeChange } from "../station/machine.ts";
import type { Station } from "../station/station.ts";
import { createDraft } from "./draft.ts";

export const DOSES: Range = { min: 7, max: 25, step: 0.1 };
export const YIELDS: Range = { min: 15, max: 120, step: 1 };
export const TEMPERATURES: Range = { min: 80, max: 98, step: 0.5 };
/** Some grinders count in tenths, and others in hundreds of clicks. */
export const GRINDS: Range = { min: 0, max: 999, step: 0.1 };

export type RecipeField = keyof RecipeChange;

/** What the next espresso is made with. */
export interface Making {
  readonly dose: number;
  readonly targetYield: number;
  /** `undefined` if nobody has said yet. */
  readonly grind: string | undefined;
  readonly temperature: number | undefined;
}

export const FIELDS: readonly RecipeField[] = ["dose", "targetYield", "grind", "temperature"];

/** For a Decaid that was never told. */
const FIRST: Making = { dose: 18, targetYield: 36, grind: undefined, temperature: undefined };

export interface RecipeEditor extends Making {
  /** Shows at once, and Decaid hears of it a moment later. */
  change(change: RecipeChange): void;
  /** What a value was before it was changed for this drink. `undefined` if it wasn't. */
  was<Field extends RecipeField>(field: Field): RecipeChange[Field];
  /** Puts back what was changed for this drink. */
  reset(fields: readonly RecipeField[]): void;
  /** From now on, these values count as unchanged, whatever they are. Without fields, that's all of them. */
  settle(fields?: readonly RecipeField[]): void;
  /** Why a change didn't get to Decaid. The old value is back then. */
  readonly problem: string | undefined;
}

/** The recipe in Decaid, with what's being changed on top of it, so that a dial doesn't wait for an answer. */
export function createRecipe(station: Station): RecipeEditor {
  const draft = createDraft<RecipeChange>(
    async (changes) => (await station.machine?.changeRecipe(changes)) ?? { type: "unreachable" },
  );
  let before: RecipeChange = {};
  /** Kept as it was, or rounding the yield to whole grams would slowly change it. */
  let ratio: number | undefined;
  const [changedFrom, setChangedFrom] = createSignal<RecipeChange>({});
  const now = createMemo(() => combine(draft.shown));

  function combine(changes: RecipeChange): Making {
    const known = station.machine?.recipe;
    return {
      dose: changes.dose ?? known?.dose ?? FIRST.dose,
      targetYield: changes.targetYield ?? known?.targetYield ?? FIRST.targetYield,
      grind: changes.grind ?? known?.grind,
      temperature: changes.temperature ?? known?.temperature,
    };
  }

  function change(wanted: RecipeChange): void {
    const old = combine(draft.latest);
    let next = wanted;
    if (wanted.targetYield !== undefined) ratio = undefined;
    else if (wanted.dose !== undefined) {
      ratio ??= old.targetYield / old.dose;
      next = { ...wanted, targetYield: within(YIELDS, wanted.dose * ratio) };
    }
    before = { ...defined(old, Object.keys(next) as RecipeField[]), ...before };
    setChangedFrom(before);
    draft.change(next);
  }

  return {
    get dose() {
      return now().dose;
    },
    get targetYield() {
      return now().targetYield;
    },
    get grind() {
      return now().grind;
    },
    get temperature() {
      return now().temperature;
    },
    change,
    was(field) {
      const old = changedFrom()[field];
      return old === now()[field] ? undefined : old;
    },
    reset(fields) {
      const wanted = Object.fromEntries(Object.entries(before).filter(([field]) => isOneOfThese(fields, field)));
      if (Object.keys(wanted).length > 0) change(wanted);
      ratio = undefined;
    },
    settle(fields = FIELDS) {
      const others = ([field]: [string, unknown]) => !isOneOfThese(fields, field);
      before = Object.fromEntries(Object.entries(before).filter(others));
      ratio = undefined;
      setChangedFrom(before);
    },
    get problem() {
      return draft.problem;
    },
  };
}

const isOneOfThese = (fields: readonly RecipeField[], field: string) => (fields as readonly string[]).includes(field);

function defined(from: Making, fields: readonly RecipeField[]): RecipeChange {
  return Object.fromEntries(fields.map((field) => [field, from[field]]).filter(([, value]) => value !== undefined));
}
