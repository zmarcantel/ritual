import { createMemo, For, Show } from "solid-js";
import {
  areaFor,
  lineOf,
  namePlaces,
  secondMarks,
  unitMarks,
  xAt,
  yAt,
  type Area,
  type ChartShot,
  type LineName,
} from "./chart-shape.ts";
import styles from "./ShotChart.module.css";
import { useUnits } from "./units.ts";

interface Props {
  readonly width: number;
  readonly height: number;
  readonly shot: ChartShot | undefined;
  /** Another shot behind it, faint, to compare with. */
  readonly behind?: ChartShot | undefined;
  /** What it shows, in a few words, such as "Faint: last shot, grind 2.4". */
  readonly caption?: string | undefined;
}

const NAMES: Readonly<Record<LineName, string>> = { pressure: "Pressure", flow: "Flow", weight: "Weight" };
const COLORS: Readonly<Record<LineName, string | undefined>> = {
  pressure: styles.pressure,
  flow: styles.flow,
  weight: styles.weight,
};
const LINES: readonly LineName[] = ["weight", "flow", "pressure"];

/** Pressure, flow and weight during a shot. */
export function ShotChart(props: Props) {
  const units = useUnits();
  const area = createMemo(() => areaFor(props.width, props.height, [props.behind, props.shot]), {
    equals: (a, b) => (Object.keys(a) as (keyof Area)[]).every((key) => a[key] === b[key]),
  });
  /** Without a shot yet, the one behind has the names. */
  const named = () => (props.shot && props.shot.samples.length > 0 ? props.shot : props.behind);
  return (
    <svg
      class={styles.chart}
      viewBox={`0 0 ${props.width} ${props.height}`}
      width={props.width}
      role="img"
      aria-label="Pressure, flow and weight"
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
          <text class={styles.seconds} x={xAt(area(), mark)} y={props.height - 3}>
            {mark}s
          </text>
        )}
      </For>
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
      <Show when={props.caption}>
        {(text) => (
          <text class={styles.seconds} data-side="left" x={area().left + 6} y="14">
            {text()}
          </text>
        )}
      </Show>
    </svg>
  );
}

function Lines(props: { readonly area: Area; readonly shot: ChartShot; readonly isBehind?: boolean }) {
  return (
    <g class={styles.lines} data-behind={props.isBehind}>
      <For each={LINES}>{(name) => <path class={COLORS[name]} d={lineOf(props.area, name, props.shot)} />}</For>
    </g>
  );
}
