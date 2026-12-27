import { createUniqueId, For, Show } from "solid-js";
import { layersOf, spread, type LayerName, type Portions } from "./pitcher-shape.ts";
import styles from "./Pitcher.module.css";

interface Props extends Portions {
  /** At its bottom, where it's widest. */
  readonly width: number;
  /** Foam and milk are one by then. */
  readonly isSteamed?: boolean;
}

const WORDS: Readonly<Record<LayerName, string>> = { foam: "Foam", milk: "Milk", leftover: "Leftover" };
const FILLS = { foam: styles.foam, milk: styles.milk, leftover: styles.leftover } as const;
const LABEL_HEIGHT = 28;
/** The words, and the gap between them and the pitcher. */
export const LABELS_WIDTH = 72 + 16;

/** What becomes of the milk, as parts. It isn't anybody's own pitcher, so it has no lines or numbers, and it never fills up. */
export function Pitcher(props: Props) {
  const id = createUniqueId();
  const height = () => Math.round(props.width * 1.36);
  const layers = () => layersOf(props, props.isSteamed ?? false);
  const y = (part: number) => height() * (1 - part);
  const labels = () => {
    const middles = layers().map(({ from, to }) => y((from + to) / 2));
    const at = spread(middles, LABEL_HEIGHT, height() - LABEL_HEIGHT / 2);
    return layers().map(({ name }, index) => ({ name, y: at[index] ?? 0 }));
  };
  const line = (part: number) => `M0 ${y(part)}H${props.width}`;
  const outline = () => outlineOf(props.width, height());
  return (
    <div class={styles.pitcher} style={{ height: `${height()}px` }}>
      <ul class={styles.labels} aria-label="In the pitcher">
        <For each={labels()} keyed={({ name }) => name}>
          {(label) => <li style={{ top: `${label().y}px` }}>{WORDS[label().name]}</li>}
        </For>
      </ul>
      <svg width={props.width} height={height()} aria-hidden="true">
        <defs>
          <pattern
            id={`${id}-stripes`}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect class={styles.stripe} width="4" height="8" />
          </pattern>
          <clipPath id={`${id}-inside`}>
            <path d={outline()} />
          </clipPath>
        </defs>
        <path class={styles.empty} d={outline()} />
        <g clip-path={`url(#${id}-inside)`}>
          <For each={layers()} keyed={({ name }) => name}>
            {(layer) => {
              const shape = () => ({ y: y(layer().to), height: (layer().to - layer().from) * height() });
              return (
                <>
                  <rect class={FILLS[layer().name]} width={props.width} y={shape().y} height={shape().height} />
                  <Show when={layer().name === "leftover"}>
                    <rect fill={`url(#${id}-stripes)`} width={props.width} y={shape().y} height={shape().height} />
                  </Show>
                </>
              );
            }}
          </For>
          <For each={layers()} keyed={({ name }) => name}>
            {(layer, index) => (
              <path
                class={styles.edge}
                data-top={index() === 0}
                data-planned={layers()[index() - 1]?.name === "foam"}
                d={line(layer().to)}
              />
            )}
          </For>
        </g>
        <path class={styles.wall} d={outline()} />
      </svg>
    </div>
  );
}

/** Squat, a little narrower at the top, with a sloped rim and a small lip, as pitchers without a handle are. */
function outlineOf(width: number, height: number): string {
  const inset = width * 0.045;
  const right = width - inset;
  const corner = width * 0.15;
  return [
    `M${inset} ${width * 0.09}`,
    `C${inset * 0.8} ${height * 0.4} 0 ${height * 0.6} 0 ${height - corner * 1.3}`,
    `Q0 ${height} ${corner * 1.5} ${height}`,
    `H${width - corner * 1.5}`,
    `Q${width} ${height} ${width} ${height - corner * 1.3}`,
    `C${width} ${height * 0.6} ${right} ${height * 0.4} ${right} ${height * 0.16}`,
    `Q${right} ${height * 0.05} ${right + width * 0.05} 0Z`,
  ].join("");
}
