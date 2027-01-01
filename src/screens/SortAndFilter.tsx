import { For, Show } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { settledNumber } from "../components/quantity.ts";
import { FILTERS, type Arranging, type Filter, type Known } from "../drink/arranging.ts";
import type { CoffeeSort } from "../kitchen/coffee-sort.ts";
import type { Coffee } from "../station/coffees.ts";
import styles from "./SortAndFilter.module.css";
import { exactDaysAgo } from "./words.ts";

const SORTS: Readonly<Record<CoffeeSort, { readonly name: string; readonly inWords: string }>> = {
  roaster: { name: "Roaster", inWords: "By roaster" },
  name: { name: "Name", inWords: "By name" },
  lastBrewed: { name: "Last brewed", inWords: "Last brewed" },
  mostBrewed: { name: "Most brewed", inWords: "Most brewed" },
  bestRated: { name: "Best rated", inWords: "Best rated" },
  roastDate: { name: "Roast date", inWords: "By roast date" },
  leastLeft: { name: "Least left", inWords: "Least left" },
};
const NAMES: Readonly<Record<Filter, string>> = {
  stock: "In stock",
  roast: "Roast",
  process: "Process",
  rating: "Rating",
  roaster: "Roaster",
  country: "Country",
};

const coffees = (count: number) => `${count} ${count === 1 ? "coffee" : "coffees"}`;

/** In the middle of a line. Roasters and countries are names. */
const inText = ({ filter, name }: Arranging["chosen"][number]) =>
  filter === "roaster" || filter === "country" ? name : name.toLowerCase();

/** Above a list of coffees: how it's arranged, and the way to change that. */
export function SortButton(props: { readonly arranging: Arranging; readonly onOpen: () => void }) {
  const chosen = () => props.arranging.chosen;
  const sort = () => SORTS[props.arranging.sort].inWords;
  return (
    <Show when={props.arranging.isWorthIt}>
      <div class={styles.bar}>
        <button type="button" class={styles.button} data-on={chosen().length > 0} onClick={() => props.onOpen()}>
          <span>
            <b>
              {chosen().length > 0
                ? `${props.arranging.shown.length} of ${coffees(props.arranging.all.length)}`
                : "Sort and filter"}
            </b>
            <small>{[sort(), ...chosen().map(inText)].join(", ")}</small>
          </span>
          <Icon name="more" size={18} />
        </button>
        <Show when={chosen().length > 0}>
          <button type="button" class={styles.clear} aria-label="Clear filters" onClick={() => props.arranging.clear()}>
            <Icon name="close" size={20} />
          </button>
        </Show>
      </div>
    </Show>
  );
}

/** Each tap counts at once, so closing it is all that's left to do. */
export function SortAndFilter(props: { readonly arranging: Arranging; readonly onClose: () => void }) {
  return (
    <Sheet
      isWide
      title="Sort and filter"
      onClose={() => props.onClose()}
      actions={
        <div class={styles.actions}>
          <Pill isDisabled={props.arranging.chosen.length === 0} onPress={() => props.arranging.clear()}>
            Clear filters
          </Pill>
          <Pill isMain onPress={() => props.onClose()}>
            {`Show ${coffees(props.arranging.shown.length)}`}
          </Pill>
        </div>
      }
    >
      <div>
        <div class={styles.row} role="group" aria-label="Sort by">
          <span>Sort by</span>
          <div class={styles.choices}>
            <For each={props.arranging.sorts}>
              {(sort) => (
                <button
                  type="button"
                  class={styles.choice}
                  aria-pressed={props.arranging.sort === sort ? "true" : "false"}
                  onClick={() => props.arranging.sortBy(sort)}
                >
                  {SORTS[sort].name}
                </button>
              )}
            </For>
          </div>
        </div>
        <For each={FILTERS}>{(filter) => <FilterRow arranging={props.arranging} filter={filter} />}</For>
      </div>
    </Sheet>
  );
}

function FilterRow(props: { readonly arranging: Arranging; readonly filter: Filter }) {
  const choices = () => props.arranging.choicesFor(props.filter);
  return (
    <Show when={choices().length > 0}>
      <div class={styles.row} role="group" aria-label={NAMES[props.filter]}>
        <span>{NAMES[props.filter]}</span>
        <div class={styles.choices}>
          <For each={choices()} keyed={({ name }) => name}>
            {(choice) => (
              <button
                type="button"
                class={styles.choice}
                aria-pressed={choice().isChosen ? "true" : "false"}
                disabled={choice().count === 0 && !choice().isChosen}
                onClick={() => props.arranging.toggle(props.filter, choice().name)}
              >
                {choice().name}
                <small>{choice().count}</small>
              </button>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}

/** Why a coffee is where it is, if the list doesn't show that anyway: "4.8 stars from 4 shots". */
export function whyThere(sort: CoffeeSort, { brewed }: Known, now: number): string | undefined {
  if (!brewed) return undefined;
  const shots = (count: number) => `${count} ${count === 1 ? "shot" : "shots"}`;
  switch (sort) {
    case "lastBrewed":
      return brewed.times === 0 ? "Not brewed yet" : `Brewed ${exactDaysAgo(brewed.lastAt, now)}`;
    case "mostBrewed":
      return brewed.times === 0 ? "Not brewed yet" : shots(brewed.times);
    case "bestRated": {
      if (brewed.stars === undefined) return "Not rated";
      const stars = settledNumber(brewed.stars);
      return `${stars} ${stars === "1" ? "star" : "stars"} from ${shots(brewed.rated)}`;
    }
    default:
      return undefined;
  }
}

/** "Harbor, 4.8 stars from 4 shots". */
export const withRoaster = ({ roaster }: Coffee, why: string | undefined): string => {
  if (roaster === "" || why === undefined) return why ?? roaster;
  return `${roaster}, ${why.charAt(0).toLowerCase()}${why.slice(1)}`;
};
