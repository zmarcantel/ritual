import { Scrolls } from "../components/Scrolls.tsx";
import { createSignal, For, Match, Switch, untrack, type ParentProps } from "solid-js";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { AiSettings } from "./AiSettings.tsx";
import { BrewingSettings } from "./BrewingSettings.tsx";
import { DisplaySettings } from "./DisplaySettings.tsx";
import { MilkSettings } from "./MilkSettings.tsx";
import { PluginSettings } from "./PluginSettings.tsx";
import { ScreensaverSettings } from "./ScreensaverSettings.tsx";
import styles from "./Settings.module.css";
import { SleepSettings } from "./SleepSettings.tsx";
import { SystemSettings } from "./SystemSettings.tsx";
import { Totals } from "./Totals.tsx";
import { WaterSettings } from "./WaterSettings.tsx";

export type SettingsPage =
  "brewing" | "milk" | "water" | "display" | "sleep" | "screensaver" | "ai" | "totals" | "plugins" | "system";
interface Section {
  readonly name: string;
  readonly pages: readonly { readonly value: SettingsPage; readonly name: string; readonly icon: IconName }[];
}
/** Making a drink comes first, in the order of its steps. Sleep and the screensaver belong together, so they stay next to each other. */
const SECTIONS: readonly Section[] = [
  {
    name: "Making drinks",
    pages: [
      { value: "brewing", name: "Brewing", icon: "brew" },
      { value: "milk", name: "Milk and Steam", icon: "steam" },
      { value: "water", name: "Water", icon: "water" },
    ],
  },
  {
    name: "Ritual",
    pages: [
      { value: "display", name: "Display", icon: "sun" },
      { value: "sleep", name: "Sleep and Wake", icon: "moon" },
      { value: "screensaver", name: "Screensaver", icon: "screen" },
      { value: "ai", name: "AI", icon: "sparkles" },
      { value: "totals", name: "Totals", icon: "totals" },
    ],
  },
  {
    name: "Decaid",
    pages: [
      { value: "plugins", name: "Plugins", icon: "plug" },
      { value: "system", name: "System", icon: "about" },
    ],
  },
];

/**
 * How somebody likes it, behind the cog. What's happening now is in the panel below the top bar, and what's changed while making
 * something is on the tab for that.
 */
export function Settings(props: { readonly startsAt: SettingsPage; readonly onDone: () => void }) {
  const [open, setOpen] = createSignal(untrack(() => props.startsAt));
  /** The hours of the night are at the end of their page, and the screensaver leads to them. */
  const [isForNight, setIsForNight] = createSignal(false);
  function show(page: SettingsPage, forNight = false): void {
    setIsForNight(forNight);
    setOpen(page);
  }
  return (
    <div class={styles.settings}>
      <nav aria-label="Settings">
        <For each={SECTIONS}>
          {(section) => (
            <div role="group" aria-label={section.name}>
              <h2>{section.name}</h2>
              <For each={section.pages}>
                {(page) => (
                  <button
                    type="button"
                    aria-current={open() === page.value ? "true" : undefined}
                    onClick={() => show(page.value)}
                  >
                    <Icon name={page.icon} size={24} />
                    {page.name}
                  </button>
                )}
              </For>
            </div>
          )}
        </For>
      </nav>
      <Scrolls class={styles.group}>
        <Switch>
          <Match when={open() === "display"}>
            <DisplaySettings />
          </Match>
          <Match when={open() === "sleep"}>
            <SleepSettings startsAtNight={isForNight()} />
          </Match>
          <Match when={open() === "screensaver"}>
            <ScreensaverSettings onNight={() => show("sleep", true)} />
          </Match>
          <Match when={open() === "ai"}>
            <AiSettings />
          </Match>
          <Match when={open() === "totals"}>
            <Totals />
          </Match>
          <Match when={open() === "brewing"}>
            <BrewingSettings />
          </Match>
          <Match when={open() === "milk"}>
            <MilkSettings />
          </Match>
          <Match when={open() === "water"}>
            <WaterSettings />
          </Match>
          <Match when={open() === "plugins"}>
            <PluginSettings />
          </Match>
          <Match when={open() === "system"}>
            <SystemSettings />
          </Match>
        </Switch>
      </Scrolls>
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
