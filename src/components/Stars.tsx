import { For } from "solid-js";
import type { StarCount } from "../station/history.ts";
import { Icon } from "./Icon.tsx";
import styles from "./Stars.module.css";

const ALL: readonly StarCount[] = [1, 2, 3, 4, 5];

interface Props {
  /** `undefined` when it isn't rated yet. */
  readonly stars: StarCount | undefined;
  /** At once, with every tap. */
  readonly onRate: (stars: StarCount) => void;
}

export function Stars(props: Props) {
  const isFilled = (star: StarCount) => star <= (props.stars ?? 0);
  return (
    <div class={styles.stars} role="group" aria-label="Rating">
      <For each={ALL}>
        {(star) => (
          <button
            type="button"
            aria-label={star === 1 ? "1 star" : `${star} stars`}
            aria-pressed={star === props.stars ? "true" : "false"}
            data-filled={isFilled(star)}
            onClick={() => props.onRate(star)}
          >
            <Icon name="star" size={38} isFilled={isFilled(star)} />
          </button>
        )}
      </For>
    </div>
  );
}
