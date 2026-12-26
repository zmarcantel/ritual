import type { ParentProps } from "solid-js";
import { Contained } from "./Contained.tsx";

/** A part of a screen with a title, which can fail by itself. */
export function Section(props: ParentProps<{ readonly title: string }>) {
  return (
    <section aria-label={props.title}>
      <h2>{props.title}</h2>
      <Contained what={props.title}>{props.children}</Contained>
    </section>
  );
}
