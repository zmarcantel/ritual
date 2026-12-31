import { createSignal, untrack } from "solid-js";
import { useDrink } from "../drink/drink.ts";
import {
  addAs,
  planFor,
  type Beans,
  type SameAnswer,
  type SameAnswers,
  type SameQuestion,
} from "../drink/same-coffee.ts";
import { useShelf } from "../drink/shelf.ts";
import type { BagChange, CoffeeId, CoffeeNames } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import { createSaving, trimmed } from "./coffee-text.ts";

/** What's in a form for a new coffee. */
interface ToAdd {
  readonly names: CoffeeNames;
  readonly bag: BagChange;
  readonly beans: Beans;
  /** Whose recipe it starts with. */
  readonly like: CoffeeId | undefined;
}

/** Adds a coffee, after asking about whatever isn't clear yet, one thing after another. */
export function createAdding(toAdd: () => ToAdd, onAdded: (id: CoffeeId) => void) {
  const shelf = useShelf();
  const drink = useDrink();
  const { coffees } = useStation();
  const [question, setQuestion] = createSignal<SameQuestion>();
  let answers: SameAnswers = {};
  let added: CoffeeId | undefined;
  const plan = () =>
    untrack(() =>
      planFor(trimmed(toAdd().names), answers, {
        here: shelf.all ?? [],
        removed: coffees.removed,
        naming: shelf.naming,
      }),
    );
  function goOn(): void {
    const next = plan();
    if (next.type === "ask") setQuestion(next.question);
    else saving.run();
  }
  const saving = createSaving(
    async () => {
      const now = plan();
      if (now.type === "ask") return { type: "refused", reason: "There's a question left" };
      const { bag, beans, like } = untrack(toAdd);
      const result = await addAs(shelf, now, { bag, beans, like, dose: untrack(() => drink.recipe.dose) });
      if (result.type !== "added") return result;
      added = result.id;
      return { type: "done" };
    },
    () => added !== undefined && onAdded(added),
  );
  return {
    question,
    problem: saving.problem,
    isBusy: saving.isBusy,
    start: (): void => {
      answers = {};
      goOn();
    },
    answer({ about }: SameQuestion, answer: SameAnswer): void {
      answers = { ...answers, [about]: answer };
      goOn();
    },
    /** To the form, where nothing is lost. */
    back: () => setQuestion(undefined),
  };
}
export type Adding = ReturnType<typeof createAdding>;
