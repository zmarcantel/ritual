import { For } from "solid-js";
import { DRINKS, type DrinkKind } from "../kitchen/drinks.ts";
import styles from "./CupPicture.module.css";

const WIDTH = 24;
const HEIGHT = 26;
const PARTS = ["coffee", "water", "milk", "foam"] as const;

const CLASSES = { coffee: styles.coffee, water: styles.water, milk: styles.milk, foam: styles.foam };

/** What a drink is made of, as layers in a cup. */
export function CupPicture(props: { readonly kind: DrinkKind }) {
  const layers = () => {
    const { cup } = DRINKS[props.kind];
    let top = HEIGHT;
    return PARTS.filter((part) => cup[part] > 0).map((part) => {
      const height = cup[part] * HEIGHT;
      top -= height;
      // A little more, or a line of the page shows between two of them.
      return { part, top, height: height + 0.5 };
    });
  };
  return (
    <svg class={styles.cup} width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      <For each={layers()} keyed={({ part }) => part}>
        {(layer) => <rect class={CLASSES[layer().part]} y={layer().top} width={WIDTH} height={layer().height} />}
      </For>
    </svg>
  );
}
