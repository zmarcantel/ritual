import type { JSX } from "@solidjs/web";
import { createMemo, For, Show, type Accessor } from "solid-js";
import type { Arranging, Known } from "../drink/arranging.ts";
import { useShelf } from "../drink/shelf.ts";
import type { Coffee } from "../station/coffees.ts";
import styles from "./CoffeeList.module.css";

/**
 * Coffees in the order that they're in wherever there's a list of them: what was brewed last, what's brewed the most, and then all by roaster, unless somebody
 * sorted or filtered them. What a row looks like is up to whoever shows it.
 */
export function CoffeeList(props: {
  readonly arranging: Arranging;
  readonly children: (known: Accessor<Known>) => JSX.Element;
}) {
  const shelf = useShelf();
  const isAsUsual = () =>
    props.arranging.isWorthIt && props.arranging.sort === "roaster" && props.arranging.chosen.length === 0;
  const knownOf = (coffees: readonly Coffee[]) =>
    isAsUsual() ? coffees.flatMap(({ id }) => props.arranging.all.find(({ coffee }) => coffee.id === id) ?? []) : [];
  const recently = createMemo(() => knownOf(shelf.brewedFirst.recently));
  const most = createMemo(() => knownOf(shelf.brewedFirst.most));
  return (
    <>
      <Group title="Recently brewed" coffees={recently()}>
        {props.children}
      </Group>
      <Group title="Most brewed" coffees={most()}>
        {props.children}
      </Group>
      <Show when={recently().length + most().length > 0}>
        <h3 class={styles.group}>All, by roaster</h3>
      </Show>
      <For
        each={props.arranging.shown}
        keyed={({ coffee }) => coffee.id}
        fallback={<p class={styles.group}>No coffee is like that any more</p>}
      >
        {props.children}
      </For>
    </>
  );
}

function Group(props: {
  readonly title: string;
  readonly coffees: readonly Known[];
  readonly children: (known: Accessor<Known>) => JSX.Element;
}) {
  return (
    <Show when={props.coffees.length > 0}>
      <h3 class={styles.group}>{props.title}</h3>
      <For each={props.coffees} keyed={({ coffee }) => coffee.id}>
        {props.children}
      </For>
    </Show>
  );
}
