import { Show, type ParentProps } from "solid-js";
import { usePageWidth } from "../shell/page-width.ts";
import styles from "./BandPage.module.css";

type Content = ParentProps["children"];

interface Props extends ParentProps {
  /** One quiet line above it, such as which drink it's for. */
  readonly above?: Content;
  /** What to do now. */
  readonly headline: Content;
  /** At its right, for what has to do with the scale. */
  readonly beside?: Content;
  /** Below the band's left end. */
  readonly note?: string | undefined;
  readonly noteLook?: "loud" | "warning" | undefined;
  /** Below its right end, which is where the band ends: "160g". */
  readonly goal?: string | undefined;
  readonly isAtGoal?: boolean;
  /** Below all of that, for what can be changed. Its place is kept. */
  readonly controls?: Content;
}

/** In the place of the steps, on a tab that has none, so that the band is where it is with them. */
export const NoSteps = () => <div class={styles.noSteps} />;

/** What the page keeps free at both sides of the band. What's too much spills out at the right. */
const AROUND = 125;

export function useBandWidth(): () => number {
  const pageWidth = usePageWidth();
  return () => pageWidth() - AROUND;
}

/** How tall the band is. */
export const BAND = 240;

/** One wide band, what to do above it, and what can be changed below it. Milk and steam share it, so nothing moves from one to the other. */
export function BandPage(props: Props) {
  const width = useBandWidth();
  return (
    <div class={styles.page} style={{ width: `${width()}px` }}>
      <div class={styles.head}>
        <Show when={props.above}>
          <p class={styles.above}>{props.above}</p>
        </Show>
        <h1>
          <span role="status">{props.headline}</span>
        </h1>
        <div class={styles.beside}>{props.beside}</div>
      </div>
      {props.children}
      <div class={styles.labels}>
        <span data-look={props.noteLook}>{props.note}</span>
        <b data-reached={props.isAtGoal}>{props.goal}</b>
      </div>
      <div class={styles.controls}>{props.controls}</div>
    </div>
  );
}
