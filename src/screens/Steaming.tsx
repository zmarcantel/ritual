import { Show } from "solid-js";
import { TimerRing, type Going } from "../components/TimerRing.tsx";
import { timingOf, type Timing } from "../kitchen/steaming.ts";
import type { Run } from "../station/runs.ts";
import styles from "./Steaming.module.css";
import { Frame } from "./Frame.tsx";
import type { ParentProps } from "solid-js";

interface Props {
  readonly top?: ParentProps["children"];
  readonly run: Run;
  /** How long it should be, and when the machine stops by itself, in seconds. */
  readonly target: number;
  readonly end: number;
  /** What's being steamed, such as "Whole Milk". */
  readonly what?: string | undefined;
  /** What to do with it afterward. */
  readonly then?: string | undefined;
  /** What was steamed before this, when it goes on after a stop. */
  readonly before?: number;
}

/** How large the timer is on a page with steps at the top. */
export const TIMER = 316;

/** The timer while it steams. It counts up, because that's what a recipe says. */
export function Steaming(props: Props) {
  const seconds = () => (props.before ?? 0) + props.run.seconds;
  const timing = () => timingOf(seconds(), props.target, props.end);
  const isPurging = () => props.run.phase === "ending";
  return (
    <Frame
      tone="steam"
      top={props.top}
      next={
        <Show when={isPurging()}>
          <p class={styles.purging} role="status">
            Purging the wand
          </p>
        </Show>
      }
    >
      <div class={styles.steaming}>
        <TimerRing
          size={props.top ? TIMER : 340}
          number={String(Math.floor(seconds()))}
          unit="s"
          below={`of ${props.target}s`}
          part={seconds() / props.end}
          targetAt={props.target / props.end}
          going={isPurging() ? "onItsWay" : GOING[timing().type](timing())}
        />
        <p class={styles.words}>
          <Show when={!isPurging() && said(timing())} fallback={stopsWhen(props)}>
            {(words) => <b>{words()}</b>}
          </Show>
        </p>
        <p class={styles.words}>
          <b>{props.then}</b>
        </p>
      </div>
    </Frame>
  );
}

const GOING: Readonly<Record<Timing["type"], (timing: Timing) => Going>> = {
  soon: () => "onItsWay",
  nearly: () => "onItsWay",
  onTime: () => "right",
  over: (timing) => (timing.type === "over" && timing.isTooLong ? "tooFar" : "over"),
};

function said(timing: Timing): string | undefined {
  switch (timing.type) {
    case "soon":
      return undefined;
    case "nearly":
      return `${timing.left}s to go`;
    case "onTime":
      return "On time";
    case "over":
      return `${timing.by}s over`;
  }
}

const stopsWhen = ({ what, end }: Props) => `${what === undefined ? "" : `${what}. `}Stops at ${end}s`;
