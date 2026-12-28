import { Show, type ParentProps } from "solid-js";
import { toned, type Tone } from "../theme/tone.ts";
import styles from "./Frame.module.css";

type Content = ParentProps["children"];

interface Props extends ParentProps {
  /** What it's about, if that's something else than the tab. */
  readonly tone?: Tone | undefined;
  /** Where you are, such as the steps. */
  readonly top?: Content;
  /** Two lines of words. */
  readonly notices?: Content;
  /** The next thing to do. Leave it empty while the machine runs, because Stop comes there by itself. */
  readonly next?: Content;
  /**
   * The way on, when that's on the tablet and not at the machine. It's at the right, where the thumb is, and what there is to say is
   * beside it. It takes the place of `next`.
   */
  readonly onward?: Content;
  /** At the left of that, for settings that change now and then. */
  readonly before?: Content;
  /** At the right of that, for leaving it out, or for going on past it. */
  readonly skip?: Content;
}

let middle: HTMLElement | undefined;
/** Of the page that's shown. There's only ever one. */
export const middleOfPage = (): HTMLElement | undefined => middle;

/** What every page has in the same places: what's at the top, the next thing at the bottom, and the rest between them. */
export function Frame(props: Props) {
  return (
    <div class={styles.frame} style={props.tone && toned(props.tone)}>
      <div class={styles.top}>{props.top}</div>
      <div class={styles.middle} data-middle ref={(element) => (middle = element)}>
        {props.children}
      </div>
      <Show
        when={props.onward}
        fallback={
          <>
            {props.notices}
            <div class={styles.bottom}>
              <div class={styles.next}>{props.next}</div>
              <Show when={props.before}>
                <div class={styles.before}>{props.before}</div>
              </Show>
              <Show when={props.skip}>
                <div class={styles.skip}>{props.skip}</div>
              </Show>
            </div>
          </>
        }
      >
        {(onward) => (
          <div class={styles.onward}>
            <div class={styles.beside}>{props.notices}</div>
            {onward()}
          </div>
        )}
      </Show>
    </div>
  );
}
