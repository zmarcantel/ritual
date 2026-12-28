import { createSignal, Show } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { settledNumber, written, type Unit } from "../components/quantity.ts";
import { ShotChart } from "../components/ShotChart.tsx";
import { Stat } from "../components/Stat.tsx";
import { useCleaning } from "../drink/cleaning.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTasting } from "../drink/tasting.ts";
import type { SavedShot } from "../station/history.ts";
import type { StopHabit } from "../drink/milk.ts";
import { usePageWidth } from "../shell/page-width.ts";
import { useStation } from "../station/context.ts";
import type { Shot } from "../station/shots.ts";
import { chocolateFor, settingsOf } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { volumeOf } from "../kitchen/volume.ts";
import { StopOffer } from "./StopOffer.tsx";
import { DrinkMenu } from "./DrinkMenu.tsx";
import { Frame } from "./Frame.tsx";
import { Rating } from "./Rating.tsx";
import styles from "./Summary.module.css";
import { ratioOf } from "./words.ts";
import { milliliters } from "../kitchen/units.ts";

/** What came of it. It stays until somebody goes on. */
export function Summary() {
  const drink = useDrink();
  const shelf = useShelf();
  const tasting = useTasting();
  const next = () => (shelf.next ? `, with ${shelf.nameOf(shelf.next)}` : "");
  const [isChoosing, setIsChoosing] = createSignal(false);
  return (
    <>
      <Frame
        notices={<Pill onPress={() => setIsChoosing(true)}>Another drink</Pill>}
        onward={
          <MainButton goesOn onPress={() => drink.startNew()}>
            Another {drink.about.name + next()}
          </MainButton>
        }
      >
        <Show when={drink.about.hasCoffee && drink.shot} fallback={<Chocolate />}>
          {(shot) => <About shot={shot()} last={tasting.last} />}
        </Show>
      </Frame>
      <Show when={isChoosing()}>
        <DrinkMenu onClose={() => setIsChoosing(false)} />
      </Show>
    </>
  );
}

/** What this shot and one from before both have. */
type Compared = Shot | SavedShot;

interface Props {
  readonly shot: Shot;
  readonly last: Compared | undefined;
}

function About(props: Props) {
  const cleaning = useCleaning();
  const shelf = useShelf();
  const tasting = useTasting();
  const station = useStation();
  const drink = useDrink();
  const width = usePageWidth();
  const habit = useHabit();
  /** The same number of this shot and of the last, in words. */
  const compared = (of: (shot: Compared) => number | undefined, unit: Unit) => {
    const now = of(props.shot);
    const before = props.last && of(props.last);
    if (now === undefined || before === undefined) return "";
    const text = written({ value: before, unit });
    return text === written({ value: now, unit }) ? "same as last" : `last ${text}`;
  };
  const seconds = (shot: Compared) => (shot.seconds === undefined ? undefined : Math.round(shot.seconds));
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
      <div class={styles.panels}>
        <section class={styles.panel} aria-label={drink.about.name}>
          <h1>
            {drink.about.name} <small>{shelf.chosen ? shelf.nameOf(shelf.chosen) : cleaning.coffeeProfile}</small>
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
                props.shot.recipe?.dose === undefined
                  ? ""
                  : `${written({ value: props.shot.recipe.dose, unit: "g" })} in`
              }
            />
            <Stat label="Time" number={number(seconds(props.shot))} unit="s" note={compared(seconds, "s")} />
            <AddedStats />
            <Stat label="Grind" number={props.shot.recipe?.grind ?? "–"} unit="none" note={lastGrind()} />
            <Show when={drink.added === 0 || drink.about.adds !== "milk" || !drink.milk.grams}>
              <Stat
                label="Temperature"
                number={number(props.shot.recipe?.temperature)}
                unit="°"
                note={compared((shot) => shot.recipe?.temperature, "°")}
              />
              <Show when={drink.added === 0}>
                <Stat
                  label="Dose"
                  number={number(props.shot.recipe?.dose)}
                  unit="g"
                  note={compared((shot) => shot.recipe?.dose, "g")}
                />
              </Show>
            </Show>
          </div>
          <FillTheCup />
          <Show when={station.guard.isScaleFlaky}>
            <p class={styles.flaky}>The scale fell silent. Weak battery?</p>
          </Show>
        </section>
        <Show when={tasting.rating}>{(rating) => <Rating rating={rating()} />}</Show>
      </div>
      <Show when={habit()}>{(now) => <StopOffer habit={now()} />}</Show>
      <ShotChart
        width={width()}
        height={habit() ? 100 : 170}
        shot={props.shot}
        behind={tasting.behind}
        caption="This shot"
      />
    </>
  );
}

/** The milk or water that went in, if any did. */
function AddedStats() {
  const drink = useDrink();
  const { drinks, preferences } = useKitchen();
  const water = () => volumeOf(milliliters(drink.added), preferences.now.volumeUnit);
  return (
    <Show when={drink.added > 0}>
      <Show
        when={drink.about.adds === "milk"}
        fallback={
          <Stat
            label="Water"
            number={settledNumber(water().value)}
            unit={water().unit}
            note={`${settingsOf(drinks.now, drink.kind).water.temperature}°`}
          />
        }
      >
        {/* As it was poured. What was only planned isn't what somebody steamed. */}
        <Show when={drink.milk.grams}>
          {(grams) => <Stat label="Milk" number={settledNumber(grams())} unit="g" note={drink.milk.milk.name} />}
        </Show>
        <Stat
          label="Steam time"
          number={String(Math.round(drink.added))}
          unit="s"
          note={drink.milk.grams ? "" : drink.milk.milk.name}
        />
      </Show>
    </Show>
  );
}

/** This page comes as soon as the wand is clean, and by then hardly anybody has poured. */
function FillTheCup() {
  const drink = useDrink();
  const hasMilk = () => drink.about.adds === "milk" && drink.added > 0;
  return (
    <Show when={hasMilk() && drink.milk.leftover > 0}>
      <p class={styles.advice}>Fill the cup. The rest is leftover</p>
    </Show>
  );
}

/** Only when milk was just steamed, because that's when somebody knows. */
function useHabit(): () => StopHabit | undefined {
  const drink = useDrink();
  return () => (drink.about.adds === "milk" && drink.added > 0 ? drink.milk.habit : undefined);
}

function Chocolate() {
  const drink = useDrink();
  const { drinks } = useKitchen();
  const habit = useHabit();
  return (
    <>
      <section class={styles.panel} aria-label={drink.about.name}>
        <h1>{drink.about.name}</h1>
        <div class={styles.stats}>
          <Stat label="Chocolate" number={settledNumber(chocolateFor(drinks.now, drink.kind))} unit="g" note="" />
          <AddedStats />
        </div>
        <FillTheCup />
      </section>
      <Show when={habit()}>{(now) => <StopOffer habit={now()} />}</Show>
    </>
  );
}
