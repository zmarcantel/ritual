import { createSignal, Show } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { useUnits, type Kind } from "../components/units.ts";
import { ShotChart } from "../components/ShotChart.tsx";
import { Stat } from "../components/Stat.tsx";
import { useCleaning } from "../drink/cleaning.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTasting } from "../drink/tasting.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import type { SavedShot } from "../station/history.ts";
import type { StopHabit } from "../drink/milk.ts";
import { usePageWidth } from "../shell/page-width.ts";
import { toStop } from "../shell/StopNow.tsx";
import { useStation } from "../station/context.ts";
import type { Shot } from "../station/shots.ts";
import { EditDrink } from "./EditDrink.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { StopOffer } from "./StopOffer.tsx";
import { Frame } from "./Frame.tsx";
import { Rating } from "./Rating.tsx";
import styles from "./Summary.module.css";
import { SummaryBox } from "./SummaryBox.tsx";
import { UploadNote } from "./UploadNote.tsx";
import { ratioOf } from "./words.ts";

/** What came of it. It stays until somebody goes on. */
export function Summary() {
  const drink = useDrink();
  const tasting = useTasting();
  const unsaved = useUnsaved();
  const [isEditing, setIsEditing] = createSignal(false);
  return (
    <>
      <Frame
        top={<DrinkSteps />}
        notices={<UploadNote shot={drink.shot?.id} />}
        onward={
          <>
            <Show when={unsaved.editable.length > 0}>
              <MainButton isQuiet onPress={() => setIsEditing(true)}>
                Changes?
              </MainButton>
            </Show>
            <MainButton goesOn onPress={() => drink.startNew()}>
              Next drink
            </MainButton>
          </>
        }
      >
        <Show when={drink.about.hasCoffee && drink.shot} fallback={<Chocolate />}>
          {(shot) => <About shot={shot()} last={tasting.last} />}
        </Show>
      </Frame>
      <Show when={isEditing()}>
        <EditDrink onClose={() => setIsEditing(false)} />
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
  const units = useUnits();
  const tasting = useTasting();
  const station = useStation();
  const drink = useDrink();
  const width = usePageWidth();
  const habit = useHabit();
  const detail = () => {
    const made = shelf.chosen ? shelf.nameOf(shelf.chosen) : cleaning.coffeeProfile;
    return [drink.turned.style?.name, made].filter((each) => each !== undefined).join(", ");
  };
  /** The same number of this shot and of the last, in words. */
  const compared = (of: (shot: Compared) => number | undefined, kind: Kind) => {
    const now = of(props.shot);
    const before = props.last && of(props.last);
    if (now === undefined || before === undefined) return "";
    const text = units.written(kind, before);
    return text === units.written(kind, now) ? "same as last" : `last ${text}`;
  };
  const seconds = (shot: Compared) => (shot.seconds === undefined ? undefined : Math.round(shot.seconds));
  const number = (value: number | undefined, kind: Kind) => (value === undefined ? "–" : units.number(kind, value));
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
        <SummaryBox name={drink.about.name} detail={detail()}>
          <div class={styles.stats}>
            <Stat
              label="In the cup"
              number={number(props.shot.weight, "weight")}
              kind="weight"
              note={compared((shot) => shot.weight, "weight")}
            />
            <Stat
              label="Ratio"
              number={ratio()}
              kind="none"
              note={
                props.shot.recipe?.dose === undefined ? "" : `${units.written("weight", props.shot.recipe.dose)} in`
              }
            />
            <Stat label="Time" number={number(seconds(props.shot), "s")} kind="s" note={compared(seconds, "s")} />
            <AddedStats />
            <Stat label="Grind" number={props.shot.recipe?.grind ?? "–"} kind="none" note={lastGrind()} />
            <Show when={drink.added === 0 || drink.about.adds !== "milk" || !drink.milk.grams}>
              <Stat
                label="Temperature"
                number={number(props.shot.recipe?.temperature, "temperature")}
                kind="temperature"
                note={compared((shot) => shot.recipe?.temperature, "temperature")}
              />
              <Show when={drink.added === 0}>
                <Stat
                  label="Dose"
                  number={number(props.shot.recipe?.dose, "weight")}
                  kind="weight"
                  note={compared((shot) => shot.recipe?.dose, "weight")}
                />
              </Show>
            </Show>
          </div>
          <Show when={station.guard.isScaleFlaky}>
            <p class={styles.flaky}>The scale fell silent. Weak battery?</p>
          </Show>
        </SummaryBox>
        <Show when={tasting.rating}>{(rating) => <Rating rating={rating()} />}</Show>
      </div>
      {/* There's no room for both, or for Stop, which comes when nobody knows what the machine does. And the chart is on Brew too, one tap away. */}
      <Show
        when={habit()}
        fallback={
          <Show when={!toStop(station)}>
            <ShotChart width={width()} height={140} shot={props.shot} behind={tasting.behind} caption="This shot" />
          </Show>
        }
      >
        {(now) => <StopOffer habit={now()} />}
      </Show>
    </>
  );
}

/** The milk or water that went in, if any did. */
function AddedStats() {
  const drink = useDrink();
  const units = useUnits();
  return (
    <Show when={drink.added > 0}>
      <Show
        when={drink.about.adds === "milk"}
        fallback={
          <Stat
            label="Water"
            number={units.number("water", drink.added)}
            kind="water"
            note={units.written("temperature", drink.turned.settings.water.temperature)}
          />
        }
      >
        {/* As it was poured. What was only planned isn't what somebody steamed. */}
        <Show when={drink.milk.grams}>
          {(grams) => (
            <Stat
              label="Milk"
              number={units.number(drink.milk.milk, grams())}
              kind={drink.milk.milk}
              note={drink.milk.milk.name}
            />
          )}
        </Show>
        <Stat
          label="Steam time"
          number={String(Math.floor(drink.added))}
          kind="s"
          note={drink.milk.grams ? "" : drink.milk.milk.name}
        />
      </Show>
    </Show>
  );
}

/** Only when milk was just steamed, because that's when somebody knows. */
function useHabit(): () => StopHabit | undefined {
  const drink = useDrink();
  return () => (drink.about.adds === "milk" && drink.added > 0 ? drink.milk.habit : undefined);
}

function Chocolate() {
  const units = useUnits();
  const drink = useDrink();
  const habit = useHabit();
  return (
    <>
      <div class={styles.panels}>
        <SummaryBox name={drink.about.name} detail={drink.turned.style?.name}>
          <div class={styles.stats}>
            <Stat label="Chocolate" number={units.number("weight", drink.chocolate)} kind="weight" note="" />
            <AddedStats />
          </div>
        </SummaryBox>
      </div>
      <Show when={habit()}>{(now) => <StopOffer habit={now()} />}</Show>
    </>
  );
}
