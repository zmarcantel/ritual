import { children, Show, type ParentProps } from "solid-js";
import { Figure } from "../components/Figure.tsx";
import { ShotChart } from "../components/ShotChart.tsx";
import { useUnits, type Kind } from "../components/units.ts";
import { useTasting } from "../drink/tasting.ts";
import { usePageWidth } from "../shell/page-width.ts";
import type { Shot } from "../station/shots.ts";
import styles from "./ShotPage.module.css";

interface NumbersProps {
  /** In grams. `undefined` without a scale. */
  readonly weight: number | undefined;
  readonly seconds: number;
  /** Two small ones, at the right edge. */
  readonly beside: ParentProps["children"];
}

/** What a shot is watched by, large enough to read from beside the machine. It's the same before the shot and during it, so nothing jumps. */
export function ShotNumbers(props: NumbersProps) {
  const units = useUnits();
  return (
    <div class={styles.numbers}>
      <div>
        <small>In the cup</small>
        <Show when={props.weight !== undefined} fallback={<b class={styles.unavailable}>Unavailable</b>}>
          <Figure number={units.live("weight", props.weight ?? 0)} kind="weight" size={128} />
        </Show>
      </div>
      <div>
        <small>Time</small>
        <Figure number={units.live("s", props.seconds)} kind="s" size={128} />
      </div>
      <div class={styles.beside}>{props.beside}</div>
    </div>
  );
}

interface SmallNumberProps {
  readonly label: string;
  readonly number: string;
  readonly kind: Kind;
  /** Smaller, before the number. */
  readonly note?: string;
  /** The color of its line, for what the chart has too. */
  readonly line?: "pressure" | "flow";
  /** For what was set, and isn't being measured. */
  readonly isQuiet?: boolean;
}

export function SmallNumber(props: SmallNumberProps) {
  return (
    <div class={styles.small} data-quiet={props.isQuiet} role="group" aria-label={props.label}>
      <small data-line={props.line}>{props.label}</small>
      <span>
        <Show when={props.note}>{(note) => <i>{note()}</i>}</Show>
        <Figure number={props.number} kind={props.kind} size={44} />
      </span>
    </div>
  );
}

interface CourseProps {
  readonly height: number;
  readonly shot: Shot | undefined;
  /** How much there's to be in the cup. */
  readonly target: number;
  /** What nobody would expect, over the chart, so that nothing moves when it comes. */
  readonly notice?: ParentProps["children"];
}

/** The chart, with the shot before this one behind it. */
export function Course(props: CourseProps) {
  // Reading a prop with elements in it makes them, so it's only read once.
  const notice = children(() => props.notice);
  const tasting = useTasting();
  const width = usePageWidth();
  const caption = () => {
    const { behind } = tasting;
    // The notice is in its place then.
    if (notice() || !behind) return undefined;
    const grind = behind.recipe?.grind;
    const profile = tasting.profileBehind;
    return `Faint: previous shot${grind === undefined ? "" : `, grind ${grind}`}${profile ? ` · ${profile}` : ""}`;
  };
  return (
    <div class={styles.course}>
      {notice()}
      <ShotChart
        width={width()}
        height={props.height}
        shot={props.shot}
        behind={tasting.behind}
        caption={caption()}
        target={props.target}
      />
    </div>
  );
}

/** Over the chart. An alert is something that goes wrong now. */
export function Notice(props: ParentProps<{ readonly isAlert?: boolean }>) {
  return (
    <div class={styles.notice} data-alert={props.isAlert} role={props.isAlert ? "alert" : "status"}>
      {props.children}
    </div>
  );
}
