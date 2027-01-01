import { createEffect, createMemo, createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { CupPicture } from "../components/CupPicture.tsx";
import { Icon } from "../components/Icon.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { holdPage } from "../components/overlay.ts";
import { Pill } from "../components/Pill.tsx";
import { Scrolls } from "../components/Scrolls.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { ShotChart } from "../components/ShotChart.tsx";
import { Stars } from "../components/Stars.tsx";
import { Stat } from "../components/Stat.tsx";
import { inVolume, useUnits, type Kind } from "../components/units.ts";
import { useAgain, type Chance, type NotAgain } from "../drink/again.ts";
import { createArranging } from "../drink/arranging.ts";
import { useShelf } from "../drink/shelf.ts";
import { aboutDrink } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { minutesOf, timeOnClock } from "../shell/clock.ts";
import { usePageWidth } from "../shell/page-width.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import type { EarlierShot, ShotId } from "../station/saved-shot.ts";
import { CoffeeList } from "./CoffeeList.tsx";
import { SortAndFilter, SortButton, whyThere, withRoaster } from "./SortAndFilter.tsx";
import styles from "./Earlier.module.css";
import { Said } from "./Rating.tsx";
import { capital, dayOf, ratioOf, resultOf } from "./words.ts";

interface Props {
  /** Only its shots, until somebody chooses another one. */
  readonly coffee?: Coffee | undefined;
  /** Which one is open first. Without it, it's the latest. */
  readonly shot?: ShotId | undefined;
  readonly onClose: () => void;
  /** Its drink is at Setup by then. */
  readonly onAgain: () => void;
}

const NOT_AGAIN: Readonly<Record<NotAgain, string>> = {
  drinkUnderWay: "Finish your drink first, then you can make this one again.",
  cleaning: "Finish cleaning first, then you can make this one again.",
  coffeeIsGone: "Its coffee was removed, so it can't be made again.",
};
/** What the list has beside the chart: its own width, and the gap. */
const LIST_AND_GAP = 296 + 30;
/** In px. The next ones are there before somebody gets to the end. */
const ASK_BEFORE_END = 400;

/** Every drink from before, and what came of one of them. */
export function Earlier(props: Props) {
  const station = useStation();
  const { earlier } = station.history;
  // Beans that are taken off the scale would go on to Brew.
  holdPage();
  const [coffeeId, setCoffeeId] = createSignal<CoffeeId | undefined>(untrack(() => props.coffee?.id));
  const [shotId, setShotId] = createSignal<ShotId | undefined>(untrack(() => props.shot));
  const shelf = useShelf();
  const coffee = createMemo(() => shelf.all?.find(({ id }) => id === coffeeId()));
  createEffect(
    coffeeId,
    () =>
      void earlier.ask(
        untrack(() => {
          const now = coffee();
          return now && shelf.naming.asked(now);
        }),
      ),
  );
  const [isChoosing, setIsChoosing] = createSignal(false);
  const list = () => earlier.list;
  const shot = createMemo(() => list()?.shots.find(({ id }) => id === shotId()) ?? list()?.shots[0]);
  createEffect(
    () => shot()?.id,
    (id) => {
      if (id) void earlier.askCourse(id);
    },
  );
  let scrolling: HTMLElement | undefined;
  function askMoreNearEnd(): void {
    if (!scrolling || !untrack(list)?.hasMore) return;
    const { scrollHeight, scrollTop, clientHeight } = scrolling;
    if (scrollHeight - scrollTop - clientHeight < ASK_BEFORE_END) void earlier.askMore();
  }
  function choose(id: CoffeeId | undefined): void {
    setCoffeeId(id);
    setShotId(undefined);
    setIsChoosing(false);
    if (scrolling) scrolling.scrollTop = 0;
  }
  return (
    <>
      <div class={styles.columns}>
        <div class={styles.list}>
          <ChoiceButton
            label="Coffee"
            name={coffee()?.name ?? "All coffees"}
            icon="coffee"
            tone="coffee"
            onPress={() => setIsChoosing(true)}
          />
          <Scrolls class={styles.rows} ref={(element) => (scrolling = element)} onScroll={askMoreNearEnd}>
            <For each={list()?.shots ?? []} keyed={({ id }) => id}>
              {(each, index) => (
                <Row
                  shot={each()}
                  before={list()?.shots[index() - 1]}
                  isOpen={each().id === shot()?.id}
                  onPress={() => setShotId(each().id)}
                />
              )}
            </For>
          </Scrolls>
        </div>
        <Switch>
          <Match when={shot()}>
            {(now) => <About shot={now()} onClose={() => props.onClose()} onAgain={() => props.onAgain()} />}
          </Match>
          <Match when={true}>
            <section class={styles.about}>
              <p class={styles.none}>{list() ? "No drinks yet." : "Asking Decaid for your drinks…"}</p>
              <div class={styles.end}>
                <MainButton isQuiet onPress={() => props.onClose()}>
                  Close
                </MainButton>
              </div>
            </section>
          </Match>
        </Switch>
      </div>
      <Show when={isChoosing()}>
        <WhichCoffee chosen={coffeeId()} onChoose={choose} onClose={() => setIsChoosing(false)} />
      </Show>
    </>
  );
}

interface WhichProps {
  /** `undefined` for all of them. */
  readonly chosen: CoffeeId | undefined;
  readonly onChoose: (id: CoffeeId | undefined) => void;
  readonly onClose: () => void;
}

function WhichCoffee(props: WhichProps) {
  const shelf = useShelf();
  const arranging = createArranging();
  const [isSorting, setIsSorting] = createSignal(false);
  return (
    <>
      <Sheet title="Which coffee?" onClose={() => props.onClose()}>
        <SortButton arranging={arranging} onOpen={() => setIsSorting(true)} />
        <Show when={arranging.chosen.length === 0}>
          <SheetRow
            name="All coffees"
            isChosen={props.chosen === undefined}
            onPress={() => props.onChoose(undefined)}
          />
        </Show>
        <CoffeeList arranging={arranging}>
          {(each) => (
            <SheetRow
              name={shelf.nameOf(each().coffee)}
              detail={withRoaster(each().coffee, whyThere(arranging.sort, each(), Date.now()))}
              isChosen={each().coffee.id === props.chosen}
              onPress={() => props.onChoose(each().coffee.id)}
            />
          )}
        </CoffeeList>
      </Sheet>
      <Show when={isSorting()}>
        <SortAndFilter arranging={arranging} onClose={() => setIsSorting(false)} />
      </Show>
    </>
  );
}

/** What its coffee is called now, or was called then. */
function useCoffeeName(): (shot: EarlierShot) => string | undefined {
  const again = useAgain();
  const shelf = useShelf();
  return (shot) => {
    const coffee = again.coffeeOf(shot);
    return coffee ? shelf.nameOf(coffee) : shot.coffee && shelf.naming.now(shot.coffee).name;
  };
}

interface RowProps {
  readonly shot: EarlierShot;
  /** The one above it. */
  readonly before: EarlierShot | undefined;
  readonly isOpen: boolean;
  readonly onPress: () => void;
}

function Row(props: RowProps) {
  const units = useUnits();
  const again = useAgain();
  const { drinks } = useKitchen();
  const coffeeName = useCoffeeName();
  const day = (shot: EarlierShot) => capital(dayOf(shot.madeAt, Date.now()));
  const cup = () => {
    const kind = again.kindOf(props.shot);
    return kind && aboutDrink(drinks.now, kind).cup;
  };
  /** Nobody noted a drink with it, so its coffee says the most. */
  const name = () => props.shot.drink?.name ?? coffeeName(props.shot) ?? "Shot";
  const detail = () => {
    const first = props.shot.drink ? coffeeName(props.shot) : coffeeName(props.shot) && "Shot";
    return [first, resultOf(units, props.shot)].filter(Boolean).join(", ");
  };
  return (
    <>
      <Show when={!props.before || day(props.before) !== day(props.shot)}>
        <h2 class={styles.day}>{day(props.shot)}</h2>
      </Show>
      <button
        type="button"
        class={styles.row}
        aria-pressed={props.isOpen ? "true" : "false"}
        onClick={() => props.onPress()}
      >
        <Show
          when={cup()}
          fallback={
            <span class={styles.icon}>
              <Icon name="brew" size={24} />
            </span>
          }
        >
          {(its) => <CupPicture cup={its()} />}
        </Show>
        <span class={styles.words}>
          <b>{name()}</b>
          <small>{detail()}</small>
        </span>
        <Show when={props.shot.rating.stars}>
          {(stars) => (
            <span class={styles.stars} aria-label={stars() === 1 ? "1 star" : `${stars()} stars`}>
              {stars()}
              <Icon name="star" size={16} isFilled />
            </span>
          )}
        </Show>
      </button>
    </>
  );
}

interface AboutProps {
  readonly shot: EarlierShot;
  readonly onClose: () => void;
  readonly onAgain: () => void;
}

function About(props: AboutProps) {
  const station = useStation();
  const again = useAgain();
  const width = usePageWidth();
  const coffeeName = useCoffeeName();
  const course = () => {
    const now = station.history.earlier.course;
    return now?.id === props.shot.id ? { samples: now.samples, targetYield: props.shot.recipe.targetYield } : undefined;
  };
  const chance = () => again.chanceOf(props.shot);
  const whyNot = () => {
    const now = chance();
    return now.type === "not" ? now.why : undefined;
  };
  const [isAsking, setIsAsking] = createSignal(false);
  const otherCoffee = () => {
    const now = chance();
    return isAsking() && now.type === "otherCoffee" ? now : undefined;
  };
  function make(now: Exclude<Chance, { type: "not" }>): void {
    void now.make();
    props.onAgain();
  }
  function press(): void {
    const now = chance();
    switch (now.type) {
      case "ready":
        return make(now);
      case "otherCoffee":
        return void setIsAsking(true);
      case "not":
        return;
    }
  }
  const when = () => {
    const { madeAt } = props.shot;
    const time = `${dayOf(madeAt, Date.now())}, ${timeOnClock(minutesOf(new Date(madeAt)))}`;
    const coffee = props.shot.drink && coffeeName(props.shot);
    return coffee ? `${coffee}, ${time}` : capital(time);
  };
  const rate = (change: Parameters<typeof station.history.note>[1]) => void station.history.note(props.shot.id, change);
  return (
    <section class={styles.about} aria-label="Earlier drink">
      <header>
        <div>
          <h1>{props.shot.drink?.name ?? coffeeName(props.shot) ?? "Shot"}</h1>
          <p>{when()}</p>
        </div>
        <Stars stars={props.shot.rating.stars} onRate={(stars) => rate({ stars })} />
      </header>
      <Numbers shot={props.shot} lasted={course()?.samples.slice(-1)[0]?.seconds} />
      <ShotChart width={width() - LIST_AND_GAP} height={152} shot={course()} canBeRead />
      <div class={styles.said}>
        <Said rating={props.shot.rating} onRate={rate} />
      </div>
      <div class={styles.end}>
        <Show when={whyNot()}>{(why) => <p class={styles.none}>{NOT_AGAIN[why()]}</p>}</Show>
        <MainButton isQuiet onPress={() => props.onClose()}>
          Close
        </MainButton>
        <Show when={!whyNot()}>
          <MainButton goesOn onPress={press}>
            Make it again
          </MainButton>
        </Show>
      </div>
      <Show when={otherCoffee()}>
        {(now) => <OtherCoffee chance={now()} onClose={() => setIsAsking(false)} onAgree={() => make(now())} />}
      </Show>
    </section>
  );
}

interface OtherCoffeeProps {
  readonly chance: Extract<Chance, { type: "otherCoffee" }>;
  readonly onClose: () => void;
  readonly onAgree: () => void;
}

/** It won't taste as it did, so it asks first. */
function OtherCoffee(props: OtherCoffeeProps) {
  const shelf = useShelf();
  const name = () => shelf.nameOf(props.chance.instead);
  return (
    <Sheet
      title={`${props.chance.removed} was removed`}
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Pill isMain onPress={() => props.onAgree()}>
            Use {name()}
          </Pill>
        </>
      }
    >
      <p>Make it with {name()}, the coffee you're using now?</p>
    </Sheet>
  );
}

/** `lasted` is how long it ran by its chart, for one that has no time noted. */
function Numbers(props: { readonly shot: EarlierShot; readonly lasted: number | undefined }) {
  const units = useUnits();
  const number = (value: number | undefined, kind: Kind) => (value === undefined ? "–" : units.number(kind, value));
  const seconds = () => {
    const now = props.shot.seconds ?? props.lasted;
    return now === undefined ? undefined : Math.round(now);
  };
  const dose = () => {
    const { recipe, weight } = props.shot;
    if (!recipe.dose) return "";
    const text = `${units.written("weight", recipe.dose)} in`;
    return weight === undefined ? text : `${text}, ${ratioOf(recipe.dose, weight)}`;
  };
  return (
    <div class={styles.stats}>
      <Stat label="In the cup" number={number(props.shot.weight, "weight")} kind="weight" note={dose()} />
      <Stat label="Time" number={number(seconds(), "s")} kind="s" note="" />
      <Stat label="Grind" number={props.shot.recipe.grind ?? "–"} kind="none" note={props.shot.grinder?.name ?? ""} />
      <Show when={props.shot.drink?.milk}>
        {(milk) => (
          <>
            <Stat
              label="Milk"
              number={units.number(inVolume(milk()), milk().poured ?? milk().inDrink)}
              kind={inVolume(milk())}
              note={milk().name}
            />
            <Stat label="Steam time" number={String(milk().seconds)} kind="s" note="" />
          </>
        )}
      </Show>
      <Show when={props.shot.drink?.water}>
        {(water) => (
          <Stat
            label="Water"
            number={units.number("water", water().amount)}
            kind="water"
            note={units.written("temperature", water().temperature)}
          />
        )}
      </Show>
      <Stat
        label="Temperature"
        number={number(props.shot.recipe.temperature, "temperature")}
        kind="temperature"
        note={props.shot.profile?.title ?? ""}
      />
    </div>
  );
}
