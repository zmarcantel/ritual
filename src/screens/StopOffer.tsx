import { Pill } from "../components/Pill.tsx";
import { useUnits } from "../components/units.ts";
import type { StopHabit } from "../drink/milk.ts";
import { useDrink } from "../drink/drink.ts";
import styles from "./StopOffer.module.css";

/** For somebody who stops the steam early or late again and again. It asks, and says what else changes. */
export function StopOffer(props: { readonly habit: StopHabit }) {
  const units = useUnits();
  const drink = useDrink();
  const step = drink.milk;
  return (
    <section class={styles.offer} aria-label="Another time?">
      <p>
        You stopped {props.habit.isEarly ? "early" : "late"} {props.habit.count} of the last {props.habit.of} times. Use{" "}
        <b>{props.habit.seconds}s</b> for {units.written(step.milk, step.target)} instead of {step.usualTime}s?{" "}
        {step.hasOwnTime ? `Only for ${drink.about.name}.` : `Other drinks with ${step.milk.name} Milk follow.`}
      </p>
      <Pill isMain onPress={() => step.answerHabit(true)}>
        Use it
      </Pill>
      <Pill onPress={() => step.answerHabit(false)}>No</Pill>
    </section>
  );
}
