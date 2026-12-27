import { Show, type ParentProps } from "solid-js";
import { Figure } from "../components/Figure.tsx";
import { liveNumber, written, type Unit } from "../components/quantity.ts";
import { ShotChart } from "../components/ShotChart.tsx";
import { useDrink } from "../drink/drink.ts";
import { useTasting } from "../drink/tasting.ts";
import { usePageWidth } from "../shell/page-width.ts";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";
import { Frame } from "./Frame.tsx";
import styles from "./Pouring.module.css";
import { secondsOf } from "./words.ts";

interface Props {
  readonly top?: ParentProps["children"];
  readonly chartHeight: number;
}

/** The shot while it runs, with the last one behind it, and until the last drops have fallen. */
export function Pouring(props: Props) {
  showsWeight();
  const station = useStation();
  const drink = useDrink();
  const tasting = useTasting();
  const width = usePageWidth();
  const readings = () => station.machine?.readings;
  const target = () => drink.shot?.targetYield ?? drink.recipe.targetYield;
  /** Before the first water, what's on the scale is still the cup. */
  const weight = () => (drink.shot ? drink.shot.weight : 0);
  const caption = () => {
    const { behind } = tasting;
    if (!behind) return undefined;
    const grind = behind.recipe?.grind;
    return grind === undefined ? "Faint: last shot" : `Faint: last shot, grind ${grind}`;
  };
  return (
    <Frame
      top={props.top}
      next={
        <Show when={drink.stage === "settling"}>
          <p class={styles.settling} role="status">
            Settling
          </p>
        </Show>
      }
    >
      <div class={styles.numbers}>
        <div class={styles.main}>
          <Show when={weight() !== undefined} fallback={<b class={styles.unavailable}>Unavailable</b>}>
            <Figure number={liveNumber(weight() ?? 0)} unit="g" size={80} />
          </Show>
          <small>of {written({ value: target(), unit: "g" })}</small>
        </div>
        <div class={styles.main}>
          <Figure number={liveNumber(drink.shot?.seconds ?? 0, 0)} unit="s" size={80} />
          <small>
            <Show when={tasting.last?.seconds}>{(last) => <>last shot {secondsOf(last())}</>}</Show>
          </small>
        </div>
        <Measured label="Pressure" class={styles.pressure} value={readings()?.pressure} unit="bar" />
        <Measured label="Flow" class={styles.flow} value={readings()?.flow} unit="ml/s" />
      </div>
      <ShotChart
        width={width()}
        height={props.chartHeight}
        shot={drink.shot}
        behind={tasting.behind}
        caption={caption()}
      />
    </Frame>
  );
}

function Measured(props: {
  readonly label: string;
  readonly class: string | undefined;
  readonly value: number | undefined;
  readonly unit: Unit;
}) {
  return (
    <div class={styles.measured}>
      <Show when={props.value !== undefined} fallback={<b class={styles.unavailable}>Unavailable</b>}>
        <Figure number={liveNumber(props.value ?? 0)} unit={props.unit} size={40} />
      </Show>
      <small class={props.class}>{props.label}</small>
    </div>
  );
}
