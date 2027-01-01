import { createMemo, createSignal, untrack } from "solid-js";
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
  /** What a value is when it isn't changed: what's saved, or without that, what it was before. `undefined` if it's still that. */
  was<Field extends RecipeField>(field: Field): RecipeChange[Field];
  /** Puts back what was changed. */
  reset(fields: readonly RecipeField[]): void;
  /** From now on, these values count as unchanged, whatever they are. Without fields, that's all of them. */
  settle(fields?: readonly RecipeField[]): void;
  /** Remembers everything that's turned from now on, until it's asked for. */
  collect(): () => RecipeChange;
  /** What's saved for this drink, so that a change shows for as long as it isn't saved, over several drinks too. */
  compareWith(saved: Partial<Making> | undefined): void;
  /** Why a change didn't get to Decaid. The old value is back then. */
  readonly problem: string | undefined;
}

/** The recipe in Decaid, with what's being changed on top of it, so that a dial doesn't wait for an answer. */
/** What `recipe` makes of another dose. The yield follows it. */
export const yieldFor = ({ dose, targetYield }: Pick<Making, "dose" | "targetYield">, other: number): number =>
  other === dose ? targetYield : within(YIELDS, other * (targetYield / dose));

/** What's saved, with this dose. So a yield that only followed the dose isn't a change of its own. */
function savedAs(saved: Partial<Making>, dose: number): Partial<Making> {
  const { dose: usual, targetYield } = saved;
  if (usual === undefined || targetYield === undefined) return saved;
  return { ...saved, targetYield: yieldFor({ dose: usual, targetYield }, dose) };
}

export function createRecipe(station: Station): RecipeEditor {
  const draft = createDraft<RecipeChange>(
    async (changes) => (await station.machine?.changeRecipe(changes)) ?? { type: "unreachable" },
  );
  let before: RecipeChange = {};
  const collecting = new Set<(wanted: RecipeChange) => void>();
  /** Kept as it was, or rounding the yield to whole grams would slowly change it. */
  let ratio: number | undefined;
  // What's saved, up to date at once, and as a signal.
  let latestSaved: Partial<Making> = {};
  const [saved, setSaved] = createSignal<Partial<Making>>({});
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
    for (const collect of collecting) collect(wanted);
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
      const old = savedAs(saved(), now().dose)[field] ?? changedFrom()[field];
      return old === now()[field] ? undefined : old;
    },
    reset(fields) {
      const latest = untrack(() => combine(draft.latest));
      const dose = fields.includes("dose") ? (latestSaved.dose ?? latest.dose) : latest.dose;
      const known = savedAs(latestSaved, dose);
      const wanted = Object.fromEntries(
        fields.flatMap((field) => {
          const old = known[field] ?? before[field];
          return old === undefined || old === latest[field] ? [] : [[field, old]];
        }),
      );
      if (Object.keys(wanted).length > 0) change(wanted);
      ratio = undefined;
    },
    settle(fields = FIELDS) {
      const others = ([field]: [string, unknown]) => !isOneOfThese(fields, field);
      before = Object.fromEntries(Object.entries(before).filter(others));
      ratio = undefined;
      setChangedFrom(before);
    },
    collect() {
      let all: RecipeChange = {};
      const add = (wanted: RecipeChange) => void (all = { ...all, ...wanted });
      collecting.add(add);
      return () => {
        collecting.delete(add);
        return all;
      };
    },
    compareWith: (saved = {}) => void setSaved((latestSaved = saved)),
    get problem() {
      return draft.problem;
    },
  };
}

const isOneOfThese = (fields: readonly RecipeField[], field: string) => (fields as readonly string[]).includes(field);

function defined(from: Making, fields: readonly RecipeField[]): RecipeChange {
  return Object.fromEntries(fields.map((field) => [field, from[field]]).filter(([, value]) => value !== undefined));
}
