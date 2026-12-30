import { createSignal, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Steps, type Step, type StepState } from "../components/Steps.tsx";
import { useUnits } from "../components/units.ts";
import { useDrink, type StepName } from "../drink/drink.ts";
import { DrinkButton } from "./DrinkButton.tsx";
import styles from "./DrinkSteps.module.css";
import { doseAtGrind, ratioOf, resultOf, secondsOf } from "./words.ts";

/** Which drink it is, and where you are in it. */
export function DrinkSteps(props: { readonly onEarlier?: () => void }) {
  const units = useUnits();
  const drink = useDrink();
  const [isAsking, setIsAsking] = createSignal(false);
  const about = () => drink.about;
  /** Setup and Brew have it in the middle. */
  const isInMiddle = () => !drink.looksAt && (drink.stage === "setup" || drink.stage === "brew");
  /** The one that's under way. */
  const now = (): StepName => {
    const { stage } = drink;
    if (stage === "setup") return "setup";
    if (stage === "milk" || stage === "steaming" || stage === "steamStopped") return "milk";
    return stage === "water" || stage === "pouringWater" ? "water" : "brew";
  };
  const isByHand = () => ["setup", "brew", "dripping", "milk", "water"].includes(drink.stage);
  const isUntouched = () =>
    !drink.isWeighed && drink.recipe.was("dose") === undefined && drink.recipe.was("grind") === undefined;

  const setup = (): Step<StepName> => ({
    value: "setup",
    name: "Setup",
    state: now() === "setup" ? "now" : about().hasCoffee && !drink.shot && isUntouched() ? "untouched" : "done",
    result: about().hasCoffee
      ? doseAtGrind(units, drink.recipe.dose, drink.recipe.grind)
      : units.written("weight", drink.chocolate),
    canOpen: isByHand(),
  });
  const brew = (): Step<StepName> => {
    const state: StepState = now() === "setup" ? "ahead" : now() === "brew" ? "now" : "done";
    return {
      value: "brew",
      name: "Brew",
      state,
      result:
        state === "done" && drink.shot
          ? resultOf(units, drink.shot)
          : `${units.written("weight", drink.recipe.targetYield)} (${ratioOf(drink.recipe.dose, drink.recipe.targetYield)})`,
      canOpen: isByHand(),
    };
  };
  const addition = (): Step<StepName> | undefined => {
    const { adds } = about();
    if (!adds) return undefined;
    const isMilk = adds === "milk";
    return {
      value: adds,
      name: isMilk ? "Milk" : "Water",
      state: now() === adds ? "now" : "ahead",
      result: isMilk
        ? `${drink.milk.milk.name}, ${units.written(drink.milk.milk, drink.milk.inDrink)} (${secondsOf(drink.milk.time)})`
        : units.written("water", drink.turned.settings.water.amount),
      // Without coffee, there's nothing before it that has to be done.
      canOpen: isByHand() && (drink.waitsFor !== undefined || drink.spareShot !== undefined || !about().hasCoffee),
      tone: isMilk ? "steam" : "water",
    };
  };
  const steps = () =>
    [setup(), about().hasCoffee ? brew() : undefined, addition()].filter((step) => step !== undefined);
  const canStartOver = () => ["brew", "dripping", "milk", "water"].includes(drink.stage);
  return (
    <>
      <div class={styles.row}>
        <Show when={!isInMiddle()}>
          <div class={styles.drink}>
            <DrinkButton isSmall />
          </div>
        </Show>
        <Steps steps={steps()} open={drink.looksAt ?? now()} onOpen={(step) => drink.open(step)} />
        <div class={styles.end}>
          <Show
            when={drink.undo}
            fallback={
              <Show
                when={canStartOver()}
                fallback={
                  <Show when={now() === "setup" && props.onEarlier}>
                    <button type="button" class={styles.link} onClick={() => props.onEarlier?.()}>
                      Earlier drinks
                    </button>
                  </Show>
                }
              >
                <button
                  type="button"
                  class={styles.link}
                  onClick={() => (drink.shot ? setIsAsking(true) : drink.startOver())}
                >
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
      <Show when={isAsking()}>
        <StartOver onClose={() => setIsAsking(false)} />
      </Show>
    </>
  );
}

/** A shot can't be undone, so it asks first. */
function StartOver(props: { readonly onClose: () => void }) {
  const drink = useDrink();
  return (
    <Sheet
      title="Start over?"
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onClose()}>Keep going</Pill>
          <Pill
            isMain
            onPress={() => {
              props.onClose();
              drink.startNew();
            }}
          >
            Start over
          </Pill>
        </>
      }
    >
      <p>The shot you pulled stays in the history. Your settings don't change.</p>
    </Sheet>
  );
}
