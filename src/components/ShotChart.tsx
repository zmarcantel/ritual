import { createMemo, createSignal, For, Show } from "solid-js";
import {
  areaFor,
  endOf,
  heightOf,
  lineOf,
  namePlaces,
  nearestTo,
  secondMarks,
  secondsAt,
  TARGET_AT,
  unitMarks,
  xAt,
  yAt,
  type Area,
  type ChartSample,
  type ChartShot,
  type LineName,
} from "./chart-shape.ts";
import styles from "./ShotChart.module.css";
import { useUnits, type Units } from "./units.ts";

interface Props {
  readonly width: number;
  readonly height: number;
  readonly shot: ChartShot | undefined;
  /** Another shot behind it, faint, to compare with. */
  readonly behind?: ChartShot | undefined;
  /** What it shows, in a few words, such as "Faint: previous shot, grind 2.4". Without it, the end of the one behind isn't named either. */
  readonly caption?: string | undefined;
  /** In grams. It has a line where the weight gets there. */
  readonly target?: number | undefined;
  /** A finger on it reads the numbers at that moment. Not while a shot pours, because then the chart moves by itself. */
  readonly canBeRead?: boolean;
}

const NAMES: Readonly<Record<LineName, string>> = { pressure: "Pressure", flow: "Flow", weight: "Weight" };
const COLORS: Readonly<Record<LineName, string | undefined>> = {
  pressure: styles.pressure,
  flow: styles.flow,
  weight: styles.weight,
};
const LINES: readonly LineName[] = ["weight", "flow", "pressure"];

/** Pressure, flow, and weight during a shot. */
export function ShotChart(props: Props) {
  const units = useUnits();
  const area = createMemo(() => areaFor(props.width, props.height, [props.behind, props.shot]), {
    equals: (a, b) => (Object.keys(a) as (keyof Area)[]).every((key) => a[key] === b[key]),
  });
  /** Without a shot yet, the one behind has the names. */
  const named = () => (props.shot && props.shot.samples.length > 0 ? props.shot : props.behind);
  /** Where the water stopped, the time before. */
  const endsAt = () => {
    const { behind } = props;
    const seconds = behind && endOf(behind);
    return seconds ? { seconds, x: xAt(area(), seconds) } : undefined;
  };
  /** Which sample somebody is reading, and whether it stays when the mouse goes somewhere else. */
  const [reading, setReading] = createSignal<{ readonly index: number; readonly stays: boolean }>();
  const read = createMemo(() => {
    const now = reading();
    const sample = now && props.canBeRead ? props.shot?.samples[now.index] : undefined;
    if (!sample) return undefined;
    const { behind } = props;
    const index = behind && nearestTo(behind, sample.seconds);
    return { sample, before: index === undefined ? undefined : behind?.samples[index] };
  });
  /** The moment that's read is on the axis too, and needs its place. */
  const givesWay = (mark: number) => {
    const now = read();
    return now !== undefined && Math.abs(xAt(area(), mark) - xAt(area(), now.sample.seconds)) < MOMENT_WIDTH;
  };
  return (
    <div class={styles.whole}>
      <svg
        class={styles.chart}
        viewBox={`0 0 ${props.width} ${props.height}`}
        width={props.width}
        role="img"
        aria-label="Pressure, flow, and weight"
      >
        <For each={unitMarks(area())}>
          {(mark) => (
            <>
              <path class={styles.grid} d={`M${area().left} ${yAt(area(), mark)}H${area().right}`} />
              <text class={styles.pressure} x="0" y={yAt(area(), mark) + 5}>
                {units.written("pressure", mark)}
              </text>
              <text class={styles.flow} x={area().right + 10} y={yAt(area(), mark) + 5}>
                {units.written("ml/s", mark)}
              </text>
            </>
          )}
        </For>
        <For each={secondMarks(area())}>
          {(mark) => (
            <text class={styles.seconds} x={xAt(area(), mark)} y={props.height - 3} data-gives-way={givesWay(mark)}>
              {mark}s
            </text>
          )}
        </For>
        <Show when={props.target}>
          {(grams) => (
            <>
              <path class={styles.goal} d={`M${area().left} ${yAt(area(), TARGET_AT)}H${area().right}`} />
              <text class={styles.seconds} data-side="right" x={area().right - 6} y={yAt(area(), TARGET_AT) + 17}>
                {units.written("weight", grams())}
              </text>
            </>
          )}
        </Show>
        <Show when={endsAt()}>
          {(end) => (
            <>
              <path class={styles.goal} d={`M${end().x} ${area().top}V${area().bottom}`} />
              <Show when={props.caption && !read()}>
                <text class={styles.seconds} x={end().x} y="4">
                  Previous: {Math.round(end().seconds)}s
                </text>
              </Show>
            </>
          )}
        </Show>
        <Show when={props.behind}>{(shot) => <Lines area={area()} shot={shot()} isBehind />}</Show>
        <Show when={props.shot}>{(shot) => <Lines area={area()} shot={shot()} />}</Show>
        <Show when={named()}>
          {(shot) => (
            <For each={namePlaces(area(), shot())} keyed={({ name }) => name}>
              {(place) => (
                <text class={[styles.name, COLORS[place().name]]} x={place().x} y={place().y}>
                  {NAMES[place().name]}
                </text>
              )}
            </For>
          )}
        </Show>
        <Show when={!read() && props.caption}>
          {(text) => (
            <text class={styles.seconds} data-side="left" x={area().left + 6} y={props.behind ? 4 : 14}>
              {text()}
            </text>
          )}
        </Show>
        <Show when={props.shot}>
          {(shot) => (
            <Show when={read()}>
              {(now) => <Reading area={area()} height={props.height} shot={shot()} {...now()} />}
            </Show>
          )}
        </Show>
      </svg>
      <Show when={props.canBeRead && props.shot && props.shot.samples.length > 0 && props.shot}>
        {(shot) => <Reader width={props.width} area={area()} shot={shot()} reading={reading()} onRead={setReading} />}
      </Show>
    </div>
  );
}

interface ReaderProps {
  readonly width: number;
  readonly area: Area;
  readonly shot: ChartShot;
  readonly reading: { readonly index: number; readonly stays: boolean } | undefined;
  readonly onRead: (now: { readonly index: number; readonly stays: boolean } | undefined) => void;
}

/** What takes the finger, the mouse and the arrow keys. After a finger is lifted the numbers stay, because it was in front of the lines. */
function Reader(props: ReaderProps) {
  const units = useUnits();
  const last = () => props.shot.samples.length - 1;
  const inWords = () => {
    const sample = props.reading && props.shot.samples[props.reading.index];
    if (!sample) return "Nothing yet";
    const values = [...LINES].reverse().map((name) => `${NAMES[name]} ${written(units, name, sample)}`);
    return [secondsIn(sample), ...values].join(", ");
  };
  function readAt(event: PointerEvent & { readonly currentTarget: HTMLElement }, stays: boolean) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const seconds = secondsAt(props.area, ((event.clientX - left) / width) * props.width);
    const { samples } = props.shot;
    // Past either end, it's the first or the last.
    const within = Math.min(samples[last()]!.seconds, Math.max(samples[0]!.seconds, seconds));
    const index = nearestTo(props.shot, within);
    if (index !== undefined) props.onRead({ index, stays });
  }
  function press(event: KeyboardEvent) {
    const now = props.reading?.index;
    const to =
      event.key === "ArrowRight"
        ? (now ?? -1) + 1
        : event.key === "ArrowLeft"
          ? (now ?? last() + 1) - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last()
              : undefined;
    if (to === undefined) return;
    event.preventDefault();
    props.onRead({ index: Math.min(last(), Math.max(0, to)), stays: true });
  }
  return (
    <div
      class={styles.reader}
      role="slider"
      tabindex="0"
      aria-label="Read the chart"
      aria-valuemin={0}
      aria-valuemax={last()}
      aria-valuenow={props.reading?.index ?? 0}
      aria-valuetext={inWords()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        readAt(event, true);
      }}
      onPointerMove={(event) => {
        // A mouse reads without being pressed.
        if (event.pointerType === "mouse" || event.buttons > 0)
          readAt(event, event.buttons > 0 || props.reading?.stays === true);
      }}
      onPointerLeave={() => props.reading?.stays || props.onRead(undefined)}
      onKeyDown={press}
      onBlur={() => props.onRead(undefined)}
    />
  );
}

const secondsIn = ({ seconds }: ChartSample) => `${seconds.toFixed(1)}s`;
const KINDS = { pressure: "pressure", flow: "ml/s", weight: "weight" } as const;
function written(units: Units, name: LineName, sample: ChartSample): string {
  const value = sample[name];
  return value === undefined ? "–" : units.writtenLive(KINDS[name], value);
}

interface ReadingProps {
  readonly area: Area;
  readonly height: number;
  readonly shot: ChartShot;
  readonly sample: ChartSample;
  /** The other shot at the same moment, if it still ran. */
  readonly before: ChartSample | undefined;
}
/** Where each number stands, from the left. They don't move with the finger, so that they can be read. */
const COLUMNS: Readonly<Record<LineName, number>> = { pressure: 0, flow: 150, weight: 300 };
const BEFORE = 68;
/** Closer to the moment than this, a mark on the axis would touch it. */
const MOMENT_WIDTH = 46;

function Reading(props: ReadingProps) {
  const units = useUnits();
  const x = () => xAt(props.area, props.sample.seconds);
  return (
    <g class={styles.reading}>
      <path class={styles.now} d={`M${x()} ${props.area.top}V${props.area.bottom}`} />
      <text class={styles.moment} x={x()} y={props.height - 3}>
        {secondsIn(props.sample)}
      </text>
      <For each={LINES}>
        {(name) => (
          <>
            <Show when={heightOf(props.area, name, props.sample, props.shot) !== undefined}>
              <circle class={COLORS[name]} cx={x()} cy={heightOf(props.area, name, props.sample, props.shot)} r="5" />
            </Show>
            <text class={COLORS[name]} x={props.area.left + 6 + COLUMNS[name]} y="4">
              {written(units, name, props.sample)}
            </text>
            <Show when={props.before}>
              {(before) => (
                <text class={styles.before} x={props.area.left + 6 + COLUMNS[name] + BEFORE} y="4">
                  {written(units, name, before())}
                </text>
              )}
            </Show>
          </>
        )}
      </For>
    </g>
  );
}

function Lines(props: { readonly area: Area; readonly shot: ChartShot; readonly isBehind?: boolean }) {
  return (
    <g class={styles.lines} data-behind={props.isBehind}>
      <For each={LINES}>{(name) => <path class={COLORS[name]} d={lineOf(props.area, name, props.shot)} />}</For>
    </g>
  );
}
