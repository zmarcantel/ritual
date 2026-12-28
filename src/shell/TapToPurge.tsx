import { onSettled } from "solid-js";
import { flash } from "../theme/motion.ts";
import { TAP_TO_PURGE } from "./status.ts";

/** Those on screen now, in the top bar and on the page. */
const shown = new Set<HTMLElement>();

/** Points at them, for somebody who tapped anything else. */
export function flashTapToPurge(): void {
  for (const element of shown) flash(element);
}

/** What to do after steam that ran out of time. */
export function TapToPurge(props: { readonly class: string | undefined }) {
  let element: HTMLElement | undefined;
  onSettled(() => {
    const mine = element;
    if (!mine) return;
    shown.add(mine);
    return () => shown.delete(mine);
  });
  return (
    <span class={props.class} ref={(created) => (element = created)}>
      {TAP_TO_PURGE}
    </span>
  );
}
