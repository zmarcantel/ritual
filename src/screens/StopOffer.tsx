import { Pill } from "../components/Pill.tsx";
import type { StopHabit } from "../drink/milk.ts";
import { DRINKS } from "../kitchen/drinks.ts";
import { useDrink } from "../drink/drink.ts";
import styles from "./StopOffer.module.css";

/** For somebody who stops the steam early or late again and again. It asks, and says what else changes. */
export function StopOffer(props: { readonly habit: StopHabit }) {
  const drink = useDrink();
  const step = drink.milk;
  return (
    <section class={styles.offer} aria-label="Another time?">
      <p>
        You stopped {props.habit.isEarly ? "early" : "late"} {props.habit.count} of the last {props.habit.of} times. Use{" "}
        <b>{props.habit.seconds}s</b> for {step.target}g instead of {step.usualTime}s?{" "}
        {step.hasOwnTime ? `Only for ${DRINKS[drink.kind].name}.` : `Other drinks with ${step.milk.name} Milk follow.`}
      </p>
      <Pill isMain onPress={() => step.answerHabit(true)}>
        Use it
      </Pill>
      <Pill onPress={() => step.answerHabit(false)}>No</Pill>
    </section>
  );
}
