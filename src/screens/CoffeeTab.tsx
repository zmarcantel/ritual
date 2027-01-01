import { Scrolls } from "../components/Scrolls.tsx";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  onSettled,
  Show,
  Switch,
  useContext,
  type ParentProps,
} from "solid-js";
import { createCommand } from "../components/command.ts";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Switch as OnOff } from "../components/Switch.tsx";
import { useUnits, type Units } from "../components/units.ts";
import { createArranging, type Known } from "../drink/arranging.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import type { CoffeeSort } from "../kitchen/coffee-sort.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import { OpenTabContext } from "../shell/open-tab.ts";
import type { Bag, Coffee, CoffeeId } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import type { SavedShot, ShotId } from "../station/history.ts";
import { AddCoffee, CorrectBag, EditCoffee, NewBag } from "./CoffeeForms.tsx";
import { CoffeeList } from "./CoffeeList.tsx";
import { EditPicture } from "./EditPicture.tsx";
import { Earlier } from "./Earlier.tsx";
import { CoffeePictureButton, CoffeePictureInList, createPictures } from "./CoffeePicture.tsx";
import styles from "./CoffeeTab.module.css";
import { ShotList } from "./ShotList.tsx";
import { SortAndFilter, SortButton, whyThere } from "./SortAndFilter.tsx";
import { shotInWords, exactDaysAgo, resultOf } from "./words.ts";

type Open =
  | { readonly type: "sort" }
  | { readonly type: "add" }
  | { readonly type: "edit" }
  | { readonly type: "picture" }
  | { readonly type: "newBag" }
  | { readonly type: "correct"; readonly bag: Bag };

/** Every coffee that somebody has, and what's left of it. */
export function CoffeeTab() {
  const station = useStation();
  const shelf = useShelf();
  // Another skin may have changed them, and Decaid doesn't say so.
  onSettled(() => {
    void station.coffees.ask();
    void station.history.askBrewedLately();
  });
  const [looking, setLooking] = createSignal<CoffeeId>();
  const [open, setOpen] = createSignal<Open>();
  // Here, so that it's still the shots after somebody has looked at one.
  const [view, setView] = createSignal<View>("bags");
  /** The one that somebody tapped, or else the one in use. */
  const coffee = createMemo(() => {
    const { all } = shelf;
    return all?.find(({ id }) => id === looking()) ?? shelf.chosen ?? all?.[0];
  });
  createEffect(
    () => {
      const now = coffee();
      return now && shelf.naming.asked(now);
    },
    (now) => {
      if (now) void station.history.ask(now);
    },
  );
  const corrected = () => {
    const now = open();
    return now?.type === "correct" ? now.bag : undefined;
  };
  const close = () => setOpen(undefined);
  const openTab = useContext(OpenTabContext);
  const arranging = createArranging();
  /** A new one is always there to be seen. */
  const add = (id: CoffeeId) => {
    arranging.clear();
    setLooking(id);
  };
  const [shot, setShot] = createSignal<ShotId>();
  return (
    <Show
      when={!shot()}
      fallback={
        <Earlier coffee={coffee()} shot={shot()} onClose={() => setShot(undefined)} onAgain={() => openTab("drinks")} />
      }
    >
      <Switch>
        <Match when={shelf.all === undefined}>
          <p class={styles.none}>Asking Decaid for your coffees…</p>
        </Match>
        <Match when={coffee()}>
          {(now) => (
            <div class={styles.columns}>
              <div class={styles.list}>
                <SortButton arranging={arranging} onOpen={() => setOpen({ type: "sort" })} />
                <Scrolls class={styles.coffees}>
                  <CoffeeList arranging={arranging}>
                    {(each) => (
                      <Card
                        known={each()}
                        sort={arranging.sort}
                        isChosen={each().coffee.id === now().id}
                        onPress={() => setLooking(each().coffee.id)}
                      />
                    )}
                  </CoffeeList>
                </Scrolls>
                <MainButton isAdding onPress={() => setOpen({ type: "add" })}>
                  Add a coffee
                </MainButton>
              </div>
              <About coffee={now()} view={view()} onView={setView} onOpen={setOpen} onShot={setShot} />
            </div>
          )}
        </Match>
        <Match when={shelf.all?.length === 0}>
          <div class={styles.empty}>
            <h1>No coffees yet</h1>
            <p>Each one keeps its own recipe, and Ritual counts what's left in the bag.</p>
            <MainButton onPress={() => setOpen({ type: "add" })}>Add a coffee</MainButton>
            <Undo />
          </div>
        </Match>
      </Switch>
      <Show when={open()?.type === "add"}>
        <AddCoffee onClose={close} onAdded={add} />
      </Show>
      <Show when={open()?.type === "sort"}>
        <SortAndFilter arranging={arranging} onClose={close} />
      </Show>
      <Show when={open()?.type === "edit" && coffee()}>{(now) => <EditCoffee coffee={now()} onClose={close} />}</Show>
      <Show when={open()?.type === "picture" && coffee()}>
        {(now) => <EditPicture coffee={now()} onClose={close} />}
      </Show>
      <Show when={open()?.type === "newBag" && coffee()}>{(now) => <NewBag coffee={now()} onClose={close} />}</Show>
      <Show when={corrected()}>
        {(bag) => <Show when={coffee()}>{(now) => <CorrectBag coffee={now()} bag={bag()} onClose={close} />}</Show>}
      </Show>
    </Show>
  );
}

interface CardProps {
  readonly known: Known;
  readonly sort: CoffeeSort;
  readonly isChosen: boolean;
  readonly onPress: () => void;
}

function Card(props: CardProps) {
  const pictures = createPictures();
  const shelf = useShelf();
  const coffee = () => props.known.coffee;
  const bag = () => shelf.bagsOf(coffee())[0];
  const badge = () =>
    coffee().id === shelf.chosen?.id ? "In use" : coffee().id === shelf.next?.id ? "Next" : undefined;
  const level = () => {
    const { size, left } = bag() ?? {};
    return shelf.countsBags && size && left !== undefined ? Math.min(1, left / size) : undefined;
  };
  const about = () => {
    const why = whyThere(props.sort, props.known, Date.now());
    if (why !== undefined) return why;
    const now = bag();
    if (!shelf.countsBags) return now?.roastedAt === undefined ? "" : bagWords(now, false);
    return now ? bagWords(now, true) : "No open bag";
  };
  return (
    <button
      type="button"
      class={styles.card}
      data-pictured={pictures.hasAny()}
      aria-pressed={props.isChosen ? "true" : "false"}
      onClick={() => props.onPress()}
    >
      <CoffeePictureInList coffee={coffee()} width={44} />
      <span class={styles.words}>
        <small>{coffee().roaster}</small>
        <span class={styles.name}>
          <b>{coffee().name}</b>
          <Show when={badge()}>{(text) => <span class={styles.badge}>{text()}</span>}</Show>
        </span>
        <small>{about()}</small>
        <Show when={level() !== undefined}>
          <span class={styles.level}>
            <span style={{ width: `${(level() ?? 0) * 100}%` }} />
          </span>
        </Show>
      </span>
    </button>
  );
}

/** "162g left, roasted 12 days ago". */
function bagWords({ left, roastedAt }: Bag, hasGrams: boolean): string {
  const units = useUnits();
  const grams = hasGrams && left !== undefined ? `${units.written("heap", left)} left` : undefined;
  const roasted = roastedAt === undefined ? undefined : `roasted ${exactDaysAgo(roastedAt, Date.now())}`;
  const words = [grams, roasted].filter((part) => part !== undefined).join(", ");
  return words === "" ? "An open bag" : words[0]!.toUpperCase() + words.slice(1);
}

type View = "bags" | "shots";

/** "Last shot: 36g in 28s at 2.4". */
function lastShotWords(shot: SavedShot | undefined): string {
  const units = useUnits();
  if (!shot) return "";
  const result = resultOf(units, shot);
  return `Last shot: ${shot.recipe.grind === undefined ? result : `${result} at ${shot.recipe.grind}`}`;
}

interface AboutProps {
  readonly coffee: Coffee;
  readonly view: View;
  readonly onView: (view: View) => void;
  readonly onOpen: (what: Open) => void;
  readonly onShot: (id: ShotId) => void;
}

function About(props: AboutProps) {
  const units = useUnits();
  const station = useStation();
  const shelf = useShelf();
  const drink = useDrink();
  const shots = () => station.history.of[props.coffee.id] ?? [];
  const openTab = useContext(OpenTabContext);
  const bags = () => shelf.bagsOf(props.coffee);
  const recipe = () => shelf.recipeOf(props.coffee.id);
  const origin = () =>
    [
      props.coffee.roaster,
      props.coffee.country,
      props.coffee.region,
      props.coffee.processing?.toLowerCase(),
      ...props.coffee.variety,
    ]
      .filter(Boolean)
      .join(", ");
  const canChoose = () => props.coffee.id !== (shelf.next ?? shelf.chosen)?.id;
  return (
    <section class={styles.about} aria-label={props.coffee.name}>
      <Scrolls class={styles.scrolls}>
        <div class={styles.top}>
          <CoffeePictureButton coffee={props.coffee} width={104} onPress={() => props.onOpen({ type: "picture" })} />
          <div>
            <header>
              <h1>{props.coffee.name}</h1>
              <Pill onPress={() => props.onOpen({ type: "edit" })}>Edit</Pill>
            </header>
            <p class={styles.origin}>{origin()}</p>
            <p class={styles.origin}>{props.coffee.notes}</p>
          </div>
        </div>
        <Row label="Recipe">
          <div class={styles.facts}>
            <Show when={recipe()} fallback={<b>None yet</b>}>
              {(now) => (
                <>
                  <b>{recipeWords(units, now())}</b>
                  <small>{now().profile?.title}</small>
                  <small>{lastShotWords(shots()[0])}</small>
                </>
              )}
            </Show>
            <Show when={!recipe()}>
              <small>It starts as what's set when you first brew with it.</small>
            </Show>
          </div>
          <Segments
            label="Show"
            choices={[
              { value: "bags", name: "Bags" },
              { value: "shots", name: "Shots" },
            ]}
            chosen={props.view}
            onChoose={(view) => props.onView(view)}
          />
        </Row>
        <Show when={props.view === "bags"} fallback={<ShotList shots={shots()} onOpen={(id) => props.onShot(id)} />}>
          <Row label={bags().length > 1 ? "Bags" : "Bag"}>
            <div class={styles.bags}>
              <Show when={shelf.countsBags}>
                <For
                  each={bags()}
                  keyed={({ id }) => id}
                  fallback={
                    <div class={styles.facts}>
                      <b>No open bag</b>
                    </div>
                  }
                >
                  {(bag, index) => (
                    <BagRow
                      coffee={props.coffee}
                      bag={bag()}
                      isInUse={index() === 0}
                      onCorrect={() => props.onOpen({ type: "correct", bag: bag() })}
                    />
                  )}
                </For>
              </Show>
              <div class={styles.bag}>
                <OnOff
                  label="Keep track of bags"
                  isOn={shelf.countsBags}
                  onChange={(counts) => shelf.countBags(counts)}
                />
                <Show when={shelf.countsBags}>
                  <Pill onPress={() => props.onOpen({ type: "newBag" })}>New bag</Pill>
                </Show>
              </div>
            </div>
          </Row>
          <Row label="Usual">
            <Show
              when={props.coffee.id !== shelf.usual?.id}
              fallback={<span class={styles.facts}>Drinks start with it after a break</span>}
            >
              <Pill onPress={() => shelf.makeUsual(props.coffee.id)}>Make it my usual</Pill>
            </Show>
          </Row>
        </Show>
      </Scrolls>
      <Undo />
      <div class={styles.next}>
        <Show
          when={canChoose()}
          fallback={
            <MainButton isQuiet onPress={() => openTab("drinks")}>
              Go to Drinks
            </MainButton>
          }
        >
          <Show
            when={drink.shot === undefined}
            fallback={<MainButton onPress={() => shelf.choose(props.coffee.id)}>Use for the next drink</MainButton>}
          >
            <MainButton
              onPress={() => {
                shelf.choose(props.coffee.id);
                openTab("drinks");
              }}
            >
              Brew with it
            </MainButton>
          </Show>
        </Show>
      </div>
    </section>
  );
}

/** "18g at 2.4, 36g out, 93°". */
function recipeWords(units: Units, recipe: CoffeeRecipe): string {
  const { temperature } = recipe;
  const heat = temperature === undefined ? "" : `, ${units.written("temperature", temperature)}`;
  return shotInWords(units, recipe) + heat;
}

function Row(props: ParentProps<{ readonly label: string }>) {
  return (
    <div class={styles.row}>
      <span class={styles.label}>{props.label}</span>
      {props.children}
    </div>
  );
}

interface BagProps {
  readonly coffee: Coffee;
  readonly bag: Bag;
  readonly isInUse: boolean;
  readonly onCorrect: () => void;
}

function BagRow(props: BagProps) {
  const units = useUnits();
  const shelf = useShelf();
  const finishing = createCommand(() => shelf.finishBag(props.coffee, props.bag));
  const roasted = () =>
    props.bag.roastedAt === undefined ? undefined : `Roasted ${exactDaysAgo(props.bag.roastedAt, Date.now())}`;
  const about = () => {
    const text = [roasted(), props.bag.roastLevel?.toLowerCase(), props.isInUse ? "in use" : undefined]
      .filter(Boolean)
      .join(", ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  return (
    <div class={styles.bag}>
      <span class={styles.facts}>
        <b>{props.bag.left === undefined ? "An open bag" : `${units.written("heap", props.bag.left)} left`}</b>
        <small>{finishing.problem() ?? about()}</small>
      </span>
      <Pill onPress={() => props.onCorrect()}>Edit</Pill>
      <Show
        when={props.isInUse}
        fallback={<Pill onPress={() => shelf.useBag(props.coffee.id, props.bag.id)}>Use this bag</Pill>}
      >
        <Pill isDisabled={finishing.isBusy()} onPress={finishing.run}>
          Finished
        </Pill>
      </Show>
    </div>
  );
}

function Undo() {
  const shelf = useShelf();
  return (
    <Show when={shelf.undo}>
      {(undo) => (
        <div class={styles.undo} role="status">
          <span>{undo().text}</span>
          <Pill onPress={() => undo().run()}>Undo</Pill>
        </div>
      )}
    </Show>
  );
}
