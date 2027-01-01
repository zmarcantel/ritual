import { Show, type ParentProps } from "solid-js";
import styles from "./Part.module.css";

/** One of several sections on a page or a sheet: a quiet title, a faint line, and what belongs to it. */
export function Part(
  props: ParentProps<{
    readonly title: string;
    /** For a screen reader, when the title says more than the name, such as a count. */
    readonly label?: string;
    /** At the other end, what it's for. */
    readonly detail?: string;
    /** Before the title, when it's about a thing that has a picture elsewhere too. */
    readonly picture?: ParentProps["children"];
    readonly ref?: (element: HTMLElement) => void;
  }>,
) {
  return (
    <section ref={(element) => props.ref?.(element)} class={styles.part} aria-label={props.label ?? props.title}>
      <h3>
        {props.picture}
        {props.title}
        <Show when={props.detail}>{(detail) => <small>{detail()}</small>}</Show>
      </h3>
      {props.children}
    </section>
  );
}
