import { Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { useDrink, type Mistake } from "../drink/drink.ts";
import { useStation } from "../station/context.ts";
import { isMaking } from "../station/machine-state.ts";
import styles from "./EspressoStopped.module.css";

const WHY: Readonly<Record<Mistake["underSpout"], string>> = {
  finishedShot: "its espresso is still on the scale",
  pitcher: "the pitcher is on the scale",
  nothing: "there's no cup on the scale",
};

/** An espresso that was tapped while the milk waited. Ritual has stopped it, and asks whether it was meant. */
export function EspressoStopped(props: { readonly mistake: Mistake; readonly onMilk: () => void }) {
  const station = useStation();
  const drink = useDrink();
  const starting = () => station.machine?.starting;
  const start = createCommand(async () => {
    const now = starting();
    return now?.type === "fromScreen" ? now.start("espresso") : { type: "unreachable" };
  });
  /** It takes a moment to stop, and can't start before that. */
  const isStopping = () => {
    const state = station.machine?.readings?.state;
    return state !== undefined && isMaking(state);
  };
  function brew(): void {
    if (starting()?.type === "fromScreen") start.run();
    else drink.brewAnyway();
  }
  function goBack(): void {
    drink.backToMilk();
    props.onMilk();
  }
  const words = () => {
    if (props.mistake.waitsForTap) return "Ritual won't stop this one. The machine only starts from the group head.";
    return `It looked like a mistake: the milk for your ${drink.about.name} is still waiting, and ${WHY[props.mistake.underSpout]}.`;
  };
  return (
    <Sheet
      title={props.mistake.waitsForTap ? "Tap Espresso once more" : "Espresso stopped"}
      onClose={goBack}
      actions={
        <Show
          when={!props.mistake.waitsForTap}
          fallback={
            <Pill isMain onPress={goBack}>
              Back to Milk
            </Pill>
          }
        >
          <Pill isDisabled={start.isBusy() || isStopping()} onPress={brew}>
            Brew it
          </Pill>
          <Pill isMain onPress={goBack}>
            Continue with Milk
          </Pill>
        </Show>
      }
    >
      <p class={styles.words} role="status">
        {start.problem() ?? words()}
      </p>
    </Sheet>
  );
}
