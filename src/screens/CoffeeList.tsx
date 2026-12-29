import type { JSX } from "@solidjs/web";
import { For, Show, type Accessor } from "solid-js";
import { useShelf } from "../drink/shelf.ts";
import type { Coffee } from "../station/coffees.ts";
import styles from "./CoffeeList.module.css";

/** With no more than this many, each is found at a glance, and none is worth showing twice. */
const FEW = 6;

/**
 * Every coffee, in the order that it's in wherever there's a list of them: what's brewed the most, and then all by roaster. What a row
 * looks like is up to whoever shows it.
 */
export function CoffeeList(props: {
  /** Which ones belong in this list. Without it, all do. */
  readonly only?: ((coffee: Coffee) => boolean) | undefined;
  readonly children: (coffee: Accessor<Coffee>) => JSX.Element;
}) {
  const shelf = useShelf();
  const listed = (coffees: readonly Coffee[]) => (props.only ? coffees.filter(props.only) : coffees);
  const all = () => listed(shelf.all ?? []);
  const most = () => (all().length > FEW ? listed(shelf.mostBrewed) : []);
  return (
    <>
      <Show when={most().length > 0}>
        <h3 class={styles.group}>Most brewed</h3>
        <For each={most()} keyed={({ id }) => id}>
          {props.children}
        </For>
        <h3 class={styles.group}>All, by roaster</h3>
      </Show>
      <For each={all()} keyed={({ id }) => id}>
        {props.children}
      </For>
    </>
  );
}
