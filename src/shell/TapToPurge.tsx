import { onSettled } from "solid-js";
import { flash } from "../theme/motion.ts";
import { TAP_TO_PURGE } from "./status.ts";

/** Those on screen now, in the top bar and on the page. */
const shown = new Set<HTMLElement>();

/** Points at them, for somebody who tapped anything else. */
export function flashTapToPurge(): void {
  for (const element of shown) flash(element);
}

/** Adds one of them, until what it answers with is called. */
export function pointOut(element: HTMLElement): () => void {
  shown.add(element);
  return () => void shown.delete(element);
}

/** What to do after steam that ran out of time. */
export function TapToPurge(props: { readonly class: string | undefined }) {
  let element: HTMLElement | undefined;
  onSettled(() => (element ? pointOut(element) : undefined));
  return (
    <span class={props.class} ref={(created) => (element = created)}>
      {TAP_TO_PURGE}
    </span>
  );
}
