import { Show } from "solid-js";
import styles from "./Figure.module.css";
import { useUnits, type Kind } from "./units.ts";

interface Props {
  /** As it's to be shown. `number` and `live` of the `Units` make one. */
  readonly number: string;
  readonly kind: Kind;
  /** How tall the number is. Its unit follows. */
  readonly size: number;
}

/** A large number with a small, quiet unit. */
export function Figure(props: Props) {
  const units = useUnits();
  const unit = () => units.name(props.kind);
  return (
    <span class={styles.figure} style={{ "font-size": `${props.size}px` }}>
      {props.number}
      <Show when={unit()}>
        {/* A degree sign is small by itself. */}
        <span class={unit() === "°" ? undefined : styles.unit}>{unit()}</span>
      </Show>
    </span>
  );
}
