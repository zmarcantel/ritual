import { createUniqueId, For } from "solid-js";
import { INSIDE, layersOf, leftAt, rightAt, spread, type LayerName, type Portions } from "./pitcher-shape.ts";
import styles from "./Pitcher.module.css";

const WORDS: Readonly<Record<LayerName, string>> = { foam: "Foam", milk: "Milk", staysIn: "Stays in" };
const FILLS = { foam: styles.foam, milk: styles.milk, staysIn: styles.staysIn } as const;
const WIDTH = 156;
const HEIGHT = 181;
const APART = 24;
/** Between the inside and the line around it, in px. */
const WALL = 4;

/**
 * Steamed milk, for whoever is about to pour it. The parts are to scale, but it isn't anybody's own pitcher, so it has no lines and
 * no numbers.
 */
export function Pitcher(props: Portions) {
  const id = createUniqueId();
  const layers = () => layersOf(props);
  /** From the top down, as they're read. */
  const labels = () => {
    const down = [...layers()].reverse();
    const at = spread(
      down.map(({ top, bottom }) => (top + bottom) / 2),
      APART,
      INSIDE.bottom - 8,
    );
    return down.map(({ name }, index) => ({ name, y: at[index] ?? 0 }));
  };
  return (
    <div class={styles.pitcher}>
      <ul class={styles.labels} aria-label="In the pitcher">
        <For each={labels()} keyed={({ name }) => name}>
          {(label) => <li style={{ top: `${label().y}px` }}>{WORDS[label().name]}</li>}
        </For>
      </ul>
      <svg width={WIDTH} height={HEIGHT} aria-hidden="true">
        <clipPath id={`${id}-inside`}>
          <path d={inside()} />
        </clipPath>
        <g clip-path={`url(#${id}-inside)`}>
          <For each={layers()} keyed={({ name }) => name}>
            {(layer) => (
              <rect class={FILLS[layer().name]} width={WIDTH} y={layer().top} height={layer().bottom - layer().top} />
            )}
          </For>
        </g>
        <path class={styles.wall} d={wall()} />
      </svg>
    </div>
  );
}

function inside(): string {
  const { top, bottom, corner, left, right } = INSIDE;
  const round = bottom - corner;
  const arc = (x: number, y: number) => `A${corner} ${corner} 0 0 0 ${x} ${y}`;
  return [
    `M${left.top} ${top}L${leftAt(round)} ${round}${arc(left.bottom + corner, bottom)}`,
    `H${right.bottom - corner}${arc(rightAt(round), round)}L${right.top} ${top}Z`,
  ].join("");
}

/** Low and without a handle. Its rim rises toward a short spout. */
function wall(): string {
  const { top, bottom, corner, left, right } = INSIDE;
  const radius = corner + WALL;
  const floor = bottom + WALL;
  const round = floor - radius;
  const front = right.top + WALL;
  const arc = (x: number, y: number) => `A${radius} ${radius} 0 0 0 ${x} ${y}`;
  return [
    `M${left.top - WALL} ${top + 13}L${leftAt(round) - WALL} ${round}${arc(left.bottom - WALL + radius, floor)}`,
    `H${right.bottom + WALL - radius}${arc(rightAt(round) + WALL, round)}L${front + 0.8} ${top + 34}`,
    `C${front + 0.3} ${top + 19} ${front + 1.5} ${top + 9} ${front + 7} ${top + 2}`,
    `Q${front + 9} ${top - 1} ${front + 5} ${top - 1.5}Q${front - 14} ${top - 6} ${front - 34} ${top - 2.5}Z`,
  ].join("");
}
