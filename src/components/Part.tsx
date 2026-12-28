import type { ParentProps } from "solid-js";
import styles from "./Part.module.css";

/** One of several sections on a page or a sheet: a quiet title, a faint line, and what belongs to it. */
export function Part(
  props: ParentProps<{
    readonly title: string;
    /** For a screen reader, when the title says more than the name, such as a count. */
    readonly label?: string;
  }>,
) {
  return (
    <section class={styles.part} aria-label={props.label ?? props.title}>
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}
