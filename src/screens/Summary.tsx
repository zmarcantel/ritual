import { Show } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { settledNumber, written, type Unit } from "../components/quantity.ts";
import { ShotChart } from "../components/ShotChart.tsx";
import { Stat } from "../components/Stat.tsx";
import { useDrink } from "../drink/drink.ts";
import { usePageWidth } from "../shell/page-width.ts";
import { useStation } from "../station/context.ts";
import type { Shot } from "../station/shots.ts";
import { Frame } from "./Frame.tsx";
import styles from "./Summary.module.css";
import { ratioOf } from "./words.ts";

/** What came of it. It stays until somebody goes on. */
export function Summary() {
  const drink = useDrink();
  return (
    <Frame next={<MainButton onPress={() => drink.startNew()}>Another Espresso</MainButton>}>
      <Show when={drink.shot}>{(shot) => <About shot={shot()} last={drink.lastShot} />}</Show>
    </Frame>
  );
}

interface Props {
  readonly shot: Shot;
  readonly last: Shot | undefined;
}

function About(props: Props) {
  const station = useStation();
  const width = usePageWidth();
  /** The same number of this shot and of the last, in words. */
  const compared = (of: (shot: Shot) => number | undefined, unit: Unit) => {
    const now = of(props.shot);
    const before = props.last && of(props.last);
    if (now === undefined || before === undefined) return "";
    const text = written({ value: before, unit });
    return text === written({ value: now, unit }) ? "same as last" : `last ${text}`;
  };
  const seconds = (shot: Shot) => Math.round(shot.seconds);
  const number = (value: number | undefined) => (value === undefined ? "–" : settledNumber(value));
  const ratio = () => {
    const { weight, recipe } = props.shot;
    return weight === undefined || recipe?.dose === undefined ? "–" : ratioOf(recipe.dose, weight);
  };
  const lastGrind = () => {
    const grind = props.last?.recipe?.grind;
    if (grind === undefined || !props.last) return "";
    return grind === props.shot.recipe?.grind ? "same as last" : `last ${grind}`;
  };
  return (
    <>
      <section class={styles.panel} aria-label="Espresso">
        <h1>
          Espresso <small>{station.machine?.profile?.title}</small>
        </h1>
        <div class={styles.stats}>
          <Stat
            label="In the cup"
            number={number(props.shot.weight)}
            unit="g"
            note={compared((shot) => shot.weight, "g")}
          />
          <Stat
            label="Ratio"
            number={ratio()}
            unit="none"
            note={
              props.shot.recipe?.dose === undefined ? "" : `${written({ value: props.shot.recipe.dose, unit: "g" })} in`
            }
          />
          <Stat label="Time" number={String(seconds(props.shot))} unit="s" note={compared(seconds, "s")} />
          <Stat label="Grind" number={props.shot.recipe?.grind ?? "–"} unit="none" note={lastGrind()} />
          <Stat
            label="Temperature"
            number={number(props.shot.recipe?.temperature)}
            unit="°"
            note={compared((shot) => shot.recipe?.temperature, "°")}
          />
        </div>
        <Show when={station.guard.isScaleFlaky}>
          <p class={styles.flaky}>The scale was silent for a moment. Its battery may be weak.</p>
        </Show>
      </section>
      <ShotChart width={width()} height={280} shot={props.shot} behind={props.last} caption="This shot" />
    </>
  );
}
