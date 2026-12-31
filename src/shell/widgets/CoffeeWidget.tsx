import { createMemo, For, onSettled, Show } from "solid-js";
import { useUnits } from "../../components/units.ts";
import { useShelf } from "../../drink/shelf.ts";
import { daysBetween } from "../../kitchen/days.ts";
import { useStation } from "../../station/context.ts";
import type { Bag, Coffee } from "../../station/coffees.ts";
import { BagMoon } from "./BagMoon.tsx";
import styles from "./CoffeeWidget.module.css";
import { Round } from "./Round.tsx";

const MOST = 3;
const roastedAgo = (days: string) => (days === "0 days" ? "roasted today" : `roasted ${days} ago`);

interface Open {
  readonly coffee: Coffee;
  readonly bag: Bag;
}

/** The bag in use, or up to three open ones where there's room. */
export function CoffeeWidget(props: { readonly isWide: boolean; readonly now: Date }) {
  const station = useStation();
  const shelf = useShelf();
  const units = useUnits();
  onSettled(() => {
    void station.coffees.ask();
    void station.history.askBrewedLately();
  });
  const open = createMemo((): readonly Open[] => {
    const { chosen, mostBrewed, all = [] } = shelf;
    const inOrder = [...new Set([...(chosen ? [chosen] : []), ...mostBrewed, ...all])];
    return inOrder
      .flatMap((coffee) =>
        shelf
          .bagsOf(coffee)
          .slice(0, 1)
          .map((bag) => ({ coffee, bag })),
      )
      .slice(0, props.isWide ? MOST : 1);
  });
  const left = ({ bag }: Open) => (shelf.countsBags ? bag.left : undefined);
  const age = ({ bag }: Open) => {
    if (bag.roastedAt === undefined) return undefined;
    const days = daysBetween(bag.roastedAt, props.now.getTime());
    return days === 1 ? "1 day" : `${days} days`;
  };
  function said(one: Open): { readonly number: string | undefined; readonly lines: readonly string[] } {
    const { name } = one.coffee;
    const [grams, days] = [left(one), age(one)];
    // Without the grams, how old it is is what there is to know.
    if (grams === undefined) return { number: days, lines: days ? [name, "since the roast"] : [name] };
    return { number: units.written("heap", grams), lines: days && !props.isWide ? [name, roastedAgo(days)] : [name] };
  }
  return (
    <div class={styles.bags}>
      <Show when={shelf.all !== undefined && open().length === 0}>
        <Round number={undefined} lines={["No open bag"]}>
          <BagMoon left={0} size={undefined} />
        </Round>
      </Show>
      <For each={open()} keyed={({ coffee }) => coffee.id}>
        {(one) => (
          <Round {...said(one())}>
            <BagMoon left={left(one())} size={one().bag.size} />
          </Round>
        )}
      </For>
    </div>
  );
}
