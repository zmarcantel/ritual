import { createSignal, For, Match, Switch, type ParentProps } from "solid-js";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { AppearanceSettings } from "./AppearanceSettings.tsx";
import { ScreensaverSettings } from "./ScreensaverSettings.tsx";
import styles from "./Settings.module.css";
import { SleepSettings } from "./SleepSettings.tsx";

type Group = "appearance" | "sleep" | "screensaver";
/** What's about Ritual itself comes first. Sleep and the screensaver belong together, so they stay next to each other. */
const GROUPS: readonly { readonly value: Group; readonly name: string; readonly icon: IconName }[] = [
  { value: "appearance", name: "Appearance", icon: "sun" },
  { value: "sleep", name: "Sleep and Wake", icon: "moon" },
  { value: "screensaver", name: "Screensaver", icon: "screen" },
];

/**
 * How somebody likes it, behind the cog. What's happening now is in the panel below the top bar, and what's changed while making
 * something is on the tab for that.
 */
export function Settings(props: { readonly onDone: () => void }) {
  const [open, setOpen] = createSignal<Group>("appearance");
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
          <Match when={open() === "appearance"}>
            <AppearanceSettings />
          </Match>
          <Match when={open() === "sleep"}>
            <SleepSettings />
          </Match>
          <Match when={open() === "screensaver"}>
            <ScreensaverSettings />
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
