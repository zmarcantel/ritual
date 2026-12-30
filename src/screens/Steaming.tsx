import { createMemo, Show, type ParentProps } from "solid-js";
import { Band } from "../components/Band.tsx";
import { timingOf, type Timing } from "../kitchen/steaming.ts";
import { waitsForStop } from "../shell/status.ts";
import { useStopLater } from "../shell/stop-later.ts";
import { useStation } from "../station/context.ts";
import type { Run } from "../station/runs.ts";
import { BAND, BandPage, useBandWidth } from "./BandPage.tsx";
import { Frame } from "./Frame.tsx";

type Content = ParentProps["children"];

interface Props {
  /** The steps, or nothing. */
  readonly top: Content;
  readonly above?: Content;
  readonly run: Run;
  /** How long it should be, and when the machine stops by itself, in seconds. */
  readonly target: number;
  readonly end: number;
  /** How much of the time was steamed before this, when it goes on after a stop. */
  readonly before?: number;
  /** In the band once the steam is off, such as the pitcher. */
  readonly afterwards?: Content;
}

/** The timer while it steams. It counts up, because that's what a recipe says. */
export function Steaming(props: Props) {
  const station = useStation();
  const width = useBandWidth();
  const isWaiting = () => waitsForStop(station.machine);
  const seconds = () => (props.before ?? 0) + props.run.seconds;
  const timing = createMemo(() => timingOf(seconds(), props.target));
  const isOver = () => props.run.phase === "ending";
  useStopLater(() => !isOver() && isTooSoon(timing()));
  const headline = () => {
    if (isWaiting()) return "Take the pitcher away, then purge";
    return isOver() ? "Purging the wand" : toDo(timing());
  };
  return (
    <Frame
      tone="steam"
      top={props.top}
      // Until then, Stop is here.
      next={<Show when={isOver() && !isWaiting()}>{<span />}</Show>}
    >
      <BandPage
        above={props.above}
        headline={headline()}
        note={isOver() ? undefined : stopsWhen(props.target, props.end)}
        goal={isOver() ? undefined : `${props.target}s`}
        isAtGoal={timing().type === "now"}
      >
        <Show
          when={!isOver()}
          fallback={
            <Steamed seconds={seconds()} target={props.target}>
              {props.afterwards}
            </Steamed>
          }
        >
          <Band
            filling="steam"
            width={width()}
            height={BAND}
            number={String(Math.floor(seconds()))}
            kind="s"
            below={howFar(timing(), props.target)}
            part={seconds() / props.target}
            over={spilled(timing())}
            flashes={flashesBy(seconds(), props.target)}
            isLit={timing().type === "now"}
          />
        </Show>
      </BandPage>
    </Frame>
  );
}

/** The same band once the steam is off, in a quieter color, with what comes next in it. */
export function Steamed(props: ParentProps<{ readonly seconds: number; readonly target: number }>) {
  const width = useBandWidth();
  return (
    <Band
      filling="steam"
      width={width()}
      height={BAND}
      number={String(Math.floor(props.seconds))}
      kind="s"
      below={howItWent(props.seconds, props.target)}
      part={isNear(props.seconds, props.target) ? 1 : props.seconds / props.target}
      state="done"
    >
      {props.children}
    </Band>
  );
}

const isTooSoon = ({ type }: Timing) => type === "soon" || type === "getReady";
const isNear = (seconds: number, target: number) => timingOf(seconds, target).type === "now";

function toDo(timing: Timing): string {
  switch (timing.type) {
    case "soon":
      return "Steaming";
    case "getReady":
      return `Stop in ${timing.in}`;
    case "now":
    case "over":
      return "Stop now";
  }
}

function howFar(timing: Timing, target: number): string {
  switch (timing.type) {
    case "soon":
      return `${timing.left}s to go`;
    // The headline counts down, and two of those would be one too many.
    case "getReady":
      return `of ${target}s`;
    case "now":
      return "On time";
    case "over":
      return `${timing.by}s over`;
  }
}

function howItWent(seconds: number, target: number): string {
  const timing = timingOf(seconds, target);
  if (timing.type === "now") return "On time";
  return timing.type === "over" ? `${target}s and ${timing.by}s extra` : `of ${target}s`;
}

/** The spill is as large as it gets at this many seconds. */
const FAR_OVER = 5;
const spilled = (timing: Timing) => (timing.type === "over" ? timing.by / FAR_OVER : 0);

const FLASHES = 3;
/** One a second from the first in which it's right. None are made up for, so it only ever counts up. */
const flashesBy = (seconds: number, target: number) =>
  Math.max(0, Math.min(FLASHES, Math.floor(seconds) - (target - 2)));

/** Nobody should wonder whether they have to. Without an automatic stop, there's only a limit far beyond the time. */
export const stopsWhen = (target: number, end: number): string =>
  end >= target * 2 ? "It goes on until you stop it" : `Stops by itself at ${end}s`;
