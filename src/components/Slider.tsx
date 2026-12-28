import { partOf, valueAt, within, type Range } from "./range.ts";
import styles from "./Slider.module.css";

interface Props {
  readonly label: string;
  readonly value: number;
  readonly range: Range;
  /** The usual value, which is in the middle, however far it is to either end. */
  readonly middle: number;
  /** The value in words, for a screen reader. */
  readonly text: string;
  readonly onChange: (value: number) => void;
}

/** For something that's set by feel, and not by its number. */
export function Slider(props: Props) {
  const halves = () => {
    const { min, max, step } = props.range;
    return [
      { min, max: props.middle, step },
      { min: props.middle, max, step },
    ] as const;
  };
  const place = () => {
    const [low, high] = halves();
    return props.value < props.middle ? partOf(low, props.value) / 2 : 0.5 + partOf(high, props.value) / 2;
  };
  const valueOf = (part: number) => {
    const [low, high] = halves();
    return within(props.range, part < 0.5 ? valueAt(low, part * 2) : valueAt(high, part * 2 - 1));
  };
  return (
    <input
      type="range"
      class={styles.slider}
      min="0"
      max="1"
      step="0.02"
      aria-label={props.label}
      aria-valuetext={props.text}
      value={place()}
      onInput={(event) => props.onChange(valueOf(event.currentTarget.valueAsNumber))}
    />
  );
}
