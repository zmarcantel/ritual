import { createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { CupPicture } from "../components/CupPicture.tsx";
import { Icon } from "../components/Icon.tsx";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { settledNumber } from "../components/quantity.ts";
import { Sheet } from "../components/Sheet.tsx";
import { inVolume, useUnits } from "../components/units.ts";
import { useDrink } from "../drink/drink.ts";
import {
  aboutDrink,
  allDrinks,
  likeOrNot,
  settingsOf,
  type Addition,
  type DrinkKind,
  type Section,
} from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { chosenMilk } from "../kitchen/milks.ts";
import { DrinkForm } from "./DrinkForm.tsx";
import styles from "./DrinkMenu.module.css";

const NAMES: Readonly<Record<Section, string>> = {
  espresso: "Espresso",
  strong: "Strong",
  mild: "Mild",
  withoutCoffee: "Without Coffee",
};
/** Beside each other, as on the board in a café. */
const COLUMNS: readonly (readonly Section[])[] = [["espresso"], ["strong"], ["mild", "withoutCoffee"]];
/** One line of large ones. Favorites come first, and can take more than one. */
const ON_TOP = 5;

interface Props {
  /** The shot is made, so only a drink that adds the same to it can still be chosen. Otherwise it's any. */
  readonly withOnly?: Addition | undefined;
  readonly onClose: () => void;
}

/** Everything that can be made. The ones that somebody usually makes are at the top, one tap away. */
export function DrinkMenu(props: Props) {
  const units = useUnits();
  const drink = useDrink();
  const { drinks, milks } = useKitchen();
  const [form, setForm] = createSignal<{ readonly kind: DrinkKind | undefined }>();
  const about = (kind: DrinkKind) => aboutDrink(drinks.now, kind);
  const byName = createMemo(() =>
    [...allDrinks(drinks.now)].sort((a, b) =>
      about(a).name.localeCompare(about(b).name, "en", { sensitivity: "base", numeric: true }),
    ),
  );
  const favorites = createMemo(() => byName().filter((kind) => drinks.now.favorites.includes(kind)));
  const lately = createMemo(() =>
    drinks.now.lately
      .filter((kind) => !drinks.now.favorites.includes(kind))
      .slice(0, Math.max(0, ON_TOP - favorites().length)),
  );
  function choose(kind: DrinkKind): void {
    drink.become(kind);
    props.onClose();
  }
  const isTooLate = (kind: DrinkKind) =>
    props.withOnly !== undefined && (!about(kind).hasCoffee || about(kind).adds !== props.withOnly);
  const details = (kind: DrinkKind): string => {
    const { milk, water, shot } = settingsOf(drinks.now, kind);
    switch (about(kind).adds) {
      case "milk":
        return `${units.written(inVolume(chosenMilk(milks.now)), milk)} of milk`;
      case "water":
        return `${units.written("water", water.amount)} of water`;
      case undefined:
        return shot.ratio === undefined ? "As the coffee is made" : `1:${settledNumber(shot.ratio)}`;
    }
  };

  const tile = (kind: DrinkKind) => (
    <button
      type="button"
      class={styles.tile}
      disabled={isTooLate(kind)}
      aria-pressed={kind === drink.kind ? "true" : "false"}
      onClick={() => choose(kind)}
    >
      <CupPicture cup={about(kind).cup} />
      <span>{about(kind).name}</span>
    </button>
  );
  const row = (kind: DrinkKind) => (
    <li class={styles.row}>
      <button
        type="button"
        class={styles.choose}
        disabled={isTooLate(kind)}
        aria-pressed={kind === drink.kind ? "true" : "false"}
        onClick={() => choose(kind)}
      >
        <CupPicture cup={about(kind).cup} />
        <span class={styles.about}>
          <b>{about(kind).name}</b>
          <small>{details(kind)}</small>
        </span>
      </button>
      <button
        type="button"
        class={styles.heart}
        aria-label={`${about(kind).name} is a favorite`}
        aria-pressed={drinks.now.favorites.includes(kind) ? "true" : "false"}
        onClick={() => drinks.change((now) => likeOrNot(now, kind))}
      >
        <Icon name="heart" size={22} />
      </button>
    </li>
  );
  const inSection = (section: Section) => byName().filter((kind) => about(kind).section === section);

  return (
    <Switch>
      <Match when={form()}>
        {(now) => <DrinkForm kind={now().kind} onBack={() => setForm(undefined)} onDone={() => props.onClose()} />}
      </Match>
      <Match when={!form()}>
        <Sheet
          title="Drink"
          isWide
          onClose={() => props.onClose()}
          tools={
            <div class={styles.tools}>
              <Pill onPress={() => setForm({ kind: drink.kind })}>Edit {drink.about.name}</Pill>
              <Show when={!props.withOnly}>
                <Pill onPress={() => setForm({ kind: undefined })}>Add a drink</Pill>
              </Show>
            </div>
          }
        >
          <Show when={favorites().length + lately().length > 0}>
            <div class={styles.top}>
              <Show when={favorites().length > 0}>
                <div class={styles.group} data-count={Math.min(ON_TOP, favorites().length)}>
                  <Part title="Favorites">
                    <div class={styles.tiles}>
                      <For each={favorites()}>{tile}</For>
                    </div>
                  </Part>
                </div>
              </Show>
              <Show when={lately().length > 0}>
                <div class={styles.group} data-count={lately().length}>
                  <Part title="Used lately">
                    <div class={styles.tiles}>
                      <For each={lately()}>{tile}</For>
                    </div>
                  </Part>
                </div>
              </Show>
            </div>
          </Show>
          <div class={styles.columns}>
            <For each={COLUMNS}>
              {(sections) => (
                <div>
                  <For each={sections}>
                    {(section) => (
                      <Part title={NAMES[section]}>
                        <ul>
                          <For each={inSection(section)}>{row}</For>
                        </ul>
                      </Part>
                    )}
                  </For>
                </div>
              )}
            </For>
          </div>
        </Sheet>
      </Match>
    </Switch>
  );
}
