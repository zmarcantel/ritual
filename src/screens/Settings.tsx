import { createSignal, For, Match, Switch, type ParentProps } from "solid-js";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { ScreenSettings } from "./ScreenSettings.tsx";
import styles from "./Settings.module.css";
import { SleepSettings } from "./SleepSettings.tsx";

type Group = "sleep" | "screen";
const GROUPS: readonly { readonly value: Group; readonly name: string; readonly icon: IconName }[] = [
  { value: "sleep", name: "Sleep and Wake", icon: "moon" },
  { value: "screen", name: "Screen", icon: "screen" },
];

/**
 * How somebody likes it, behind the cog. What's happening now is in the panel below the top bar, and what's changed while making
 * something is on the tab for that.
 */
export function Settings(props: { readonly onDone: () => void }) {
  const [open, setOpen] = createSignal<Group>("sleep");
  return (
    <div class={styles.settings}>
      <nav aria-label="Settings">
        <For each={GROUPS}>
          {(group) => (
            <button
              type="button"
              aria-current={open() === group.value ? "true" : undefined}
              onClick={() => setOpen(group.value)}
            >
              <Icon name={group.icon} size={24} />
              {group.name}
            </button>
          )}
        </For>
      </nav>
      <section class={styles.group}>
        <Switch>
          <Match when={open() === "sleep"}>
            <SleepSettings />
          </Match>
          <Match when={open() === "screen"}>
            <ScreenSettings />
          </Match>
        </Switch>
      </section>
      <div class={styles.done}>
        <Pill isMain onPress={() => props.onDone()}>
          Done
        </Pill>
      </div>
    </div>
  );
}

/** Settings that belong together. There's more room between two of these than within one. */
export function Part(props: ParentProps) {
  return <div class={styles.part}>{props.children}</div>;
}

/** One thing that can be set, with what sets it at the other end. */
export function Option(props: ParentProps<{ readonly name: string; readonly about?: string }>) {
  return (
    <div class={styles.option}>
      <span>
        <b>{props.name}</b>
        <small>{props.about}</small>
      </span>
      {props.children}
    </div>
  );
}
