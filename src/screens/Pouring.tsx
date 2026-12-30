import { Show, type ParentProps } from "solid-js";
import { Figure } from "../components/Figure.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { useUnits, type Kind } from "../components/units.ts";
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
  const units = useUnits();
  const width = usePageWidth();
  const readings = () => station.machine?.readings;
  const target = () => drink.shot?.targetYield ?? drink.recipe.targetYield;
  /** Before the first water, what's on the scale is still the cup. */
  const weight = () => (drink.shot ? drink.shot.weight : 0);
  const yields = () => units.written("weight", target());
  const isDripping = () => drink.stage === "dripping";
  const isUnseen = () => drink.shot?.phase === "unseen";
  /** What nobody would expect of a shot, and what happens now. */
  const warning = () => {
    if (isUnseen()) return `Lost the machine. Stop it there at ${yields()}.`;
    const { cup } = station.guard;
    if (cup === "onScale" || drink.stage === "settling" || isDripping()) return undefined;
    const what = cup === "lifted" ? "Cup off the scale." : "The weight isn't going up.";
    if (station.guard.stopped === "nothingLanded") return `${what} Stopping.`;
    return `${what} Stopping at about ${yields()}.`;
  };
  const caption = () => {
    if (warning()) return undefined;
    const { behind } = tasting;
    if (!behind) return undefined;
    const grind = behind.recipe?.grind;
    return grind === undefined ? "Faint: last shot" : `Faint: last shot, grind ${grind}`;
  };
  return (
    <Frame
      top={props.top}
      notices={
        <Show when={isDripping()}>
          <p class={styles.lift} role="status">
            Lift the cup when it's done dripping
          </p>
        </Show>
      }
      onward={
        isDripping() ? (
          <MainButton goesOn onPress={() => drink.open("milk")}>
            Next: Milk
          </MainButton>
        ) : undefined
      }
      next={
        <Show
          when={isUnseen()}
          fallback={
            <Show when={drink.stage === "settling"}>
              <p class={styles.settling} role="status">
                Settling
              </p>
            </Show>
          }
        >
          <MainButton onPress={() => drink.accept()}>It's finished</MainButton>
        </Show>
      }
    >
      <div class={styles.numbers}>
        <div class={styles.main}>
          <Show when={weight() !== undefined} fallback={<b class={styles.unavailable}>Unavailable</b>}>
            <Figure number={units.live("weight", weight() ?? 0)} kind="weight" size={80} />
          </Show>
          <small>of {yields()}</small>
        </div>
        <div class={styles.main}>
          <Figure number={units.live("s", drink.shot?.seconds ?? 0)} kind="s" size={80} />
          <small>
            <Show when={tasting.last?.seconds}>{(last) => <>last shot {secondsOf(last())}</>}</Show>
          </small>
        </div>
        <Measured label="Pressure" class={styles.pressure} value={readings()?.pressure} kind="pressure" />
        <Measured label="Flow" class={styles.flow} value={readings()?.flow} kind="ml/s" />
      </div>
      <div class={styles.chart}>
        <Show when={warning()}>
          {(text) => (
            <p role="alert" class={styles.warning}>
              {text()}
            </p>
          )}
        </Show>
        <ShotChart
          width={width()}
          height={props.chartHeight}
          shot={drink.shot}
          behind={tasting.behind}
          caption={caption()}
        />
      </div>
    </Frame>
  );
}

function Measured(props: {
  readonly label: string;
  readonly class: string | undefined;
  readonly value: number | undefined;
  readonly kind: Kind;
}) {
  const units = useUnits();
  return (
    <div class={styles.measured}>
      {/* There's no room for a word, and the top bar says what's wrong. */}
      <Show when={props.value !== undefined} fallback={<Figure number="–" kind="none" size={40} />}>
        <Figure number={units.live(props.kind, props.value ?? 0)} kind={props.kind} size={40} />
      </Show>
      <small class={props.class}>{props.label}</small>
    </div>
  );
}
