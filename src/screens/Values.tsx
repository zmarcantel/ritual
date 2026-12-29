// The values of a drink in a form, where nothing is weighed or poured meanwhile. So they're small, and there's no dial.

import { type ParentProps } from "solid-js";
import { GrindField } from "../components/GrindField.tsx";
import { Stepper, type Setting } from "../components/Stepper.tsx";
import { GRINDS } from "../drink/recipe.ts";
import { useShelf } from "../drink/shelf.ts";
import styles from "./Values.module.css";

export function Values(props: ParentProps) {
  return <div class={styles.values}>{props.children}</div>;
}

interface Props<T> {
  readonly name: string;
  readonly value: T;
  /** What's saved. */
  readonly was: T;
  readonly onChange: (value: T) => void;
}

interface NumberProps extends Props<number>, Pick<Setting, "unit" | "range" | "write"> {
  /** In full, where there's only room for a short name. */
  readonly label?: string;
}

export function NumberValue(props: NumberProps) {
  return (
    <div class={styles.value}>
      <span>{props.name}</span>
      <Stepper
        label={props.label ?? props.name}
        value={props.value}
        was={props.was}
        unit={props.unit}
        range={props.range}
        write={props.write}
        showsValue
        onChange={(value) => props.onChange(value)}
      />
    </div>
  );
}

export function GrindValue(props: Omit<Props<string | undefined>, "name">) {
  const shelf = useShelf();
  return (
    <div class={styles.value}>
      <span>Grind</span>
      <GrindField
        isLow
        value={props.value}
        was={props.was}
        range={{ ...GRINDS, step: shelf.grinder?.grinder.step ?? GRINDS.step }}
        onChange={(value) => props.onChange(value)}
      />
    </div>
  );
}
