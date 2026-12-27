import { Show } from "solid-js";
import { written } from "../components/quantity.ts";
import { Steps, type Step } from "../components/Steps.tsx";
import { useDrink, type StepName } from "../drink/drink.ts";
import styles from "./DrinkSteps.module.css";
import { doseAtGrind } from "./words.ts";

/** Where you are in this drink. Before the shot, tapping a step goes there. */
export function DrinkSteps() {
  const drink = useDrink();
  const isByHand = () => drink.stage === "setup" || drink.stage === "brew";
  const isUntouched = () =>
    !drink.isWeighed && drink.recipe.was("dose") === undefined && drink.recipe.was("grind") === undefined;
  const steps = (): readonly Step<StepName>[] => [
    {
      value: "setup",
      name: "Setup",
      state: drink.stage === "setup" ? "now" : isUntouched() ? "untouched" : "done",
      result: doseAtGrind(drink.recipe.dose, drink.recipe.grind),
      canOpen: isByHand(),
    },
    {
      value: "brew",
      name: "Brew",
      state: drink.stage === "setup" ? "ahead" : "now",
      result: written({ value: drink.recipe.targetYield, unit: "g" }),
      canOpen: isByHand(),
    },
  ];
  return (
    <div class={styles.row}>
      <Steps steps={steps()} open={drink.stage === "setup" ? "setup" : "brew"} onOpen={(step) => drink.open(step)} />
      <div class={styles.end}>
        <Show
          when={drink.undo}
          fallback={
            <Show when={drink.stage === "brew"}>
              <button type="button" class={styles.link} onClick={() => drink.startOver()}>
                Start over
              </button>
            </Show>
          }
        >
          {(undo) => (
            <button type="button" class={styles.link} onClick={() => undo()()}>
              Undo
            </button>
          )}
        </Show>
      </div>
    </div>
  );
}
