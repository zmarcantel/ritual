import { Show, type ParentProps } from "solid-js";
import { TimerRing, type Going } from "../components/TimerRing.tsx";
import { timingOf, type Timing } from "../kitchen/steaming.ts";
import type { Run } from "../station/runs.ts";
import styles from "./Steaming.module.css";
import { Frame } from "./Frame.tsx";

interface Props {
  readonly top?: ParentProps["children"];
  readonly run: Run;
  /** How long it should be, and when the machine stops by itself, in seconds. */
  readonly target: number;
  readonly end: number;
  /** What's being steamed, such as "Whole Milk". */
  readonly what?: string | undefined;
  /** What to do with it, once it's steamed. */
  readonly then?: string | undefined;
  /** At the right of the timer, such as the pitcher. `isSteamed` once the steam is off. */
  readonly beside?: ((isSteamed: boolean) => ParentProps["children"]) | undefined;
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
      <BesideTimer beside={props.beside?.(isPurging())}>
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
          <Show
            when={!isPurging() && said(timing())}
            fallback={isPurging() && props.then ? <b>{props.then}</b> : stopsWhen(props)}
          >
            {(words) => <b>{words()}</b>}
          </Show>
        </p>
      </BesideTimer>
    </Frame>
  );
}

/** The timer in the middle of what's left, and something at its right. */
export function BesideTimer(props: ParentProps<{ readonly beside?: ParentProps["children"] }>) {
  return (
    <div class={styles.both}>
      <div class={styles.steaming}>{props.children}</div>
      <Show when={props.beside}>{(beside) => <div>{beside()}</div>}</Show>
    </div>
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
