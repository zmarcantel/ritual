import { Scrolls } from "../components/Scrolls.tsx";
import { createSignal, For, Match, Switch, untrack, type ParentProps } from "solid-js";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { AboutSettings } from "./AboutSettings.tsx";
import { AppearanceSettings } from "./AppearanceSettings.tsx";
import { BatterySettings } from "./BatterySettings.tsx";
import { BrewingSettings } from "./BrewingSettings.tsx";
import { MilkSettings } from "./MilkSettings.tsx";
import { PluginSettings } from "./PluginSettings.tsx";
import { ScanSettings } from "./ScanSettings.tsx";
import { ScreensaverSettings } from "./ScreensaverSettings.tsx";
import styles from "./Settings.module.css";
import { SleepSettings } from "./SleepSettings.tsx";
import { Totals } from "./Totals.tsx";
import { UnitSettings } from "./UnitSettings.tsx";
import { WaterSettings } from "./WaterSettings.tsx";

export type SettingsPage =
  | "brewing"
  | "milk"
  | "water"
  | "appearance"
  | "units"
  | "sleep"
  | "screensaver"
  | "scanning"
  | "totals"
  | "battery"
  | "plugins"
  | "about";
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
      { value: "appearance", name: "Appearance", icon: "sun" },
      { value: "units", name: "Units", icon: "ruler" },
      { value: "sleep", name: "Sleep and Wake", icon: "moon" },
      { value: "screensaver", name: "Screensaver", icon: "screen" },
      { value: "scanning", name: "Bag Scanning", icon: "scan" },
      { value: "totals", name: "Totals", icon: "totals" },
    ],
  },
  {
    name: "Decaid",
    pages: [
      { value: "battery", name: "Battery", icon: "battery" },
      { value: "plugins", name: "Plugins", icon: "plug" },
      { value: "about", name: "Updates and About", icon: "about" },
    ],
  },
];

/**
 * How somebody likes it, behind the cog. What's happening now is in the panel below the top bar, and what's changed while making
 * something is on the tab for that.
 */
export function Settings(props: { readonly startsAt: SettingsPage; readonly onDone: () => void }) {
  const [open, setOpen] = createSignal(untrack(() => props.startsAt));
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
                    onClick={() => setOpen(page.value)}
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
          <Match when={open() === "appearance"}>
            <AppearanceSettings />
          </Match>
          <Match when={open() === "units"}>
            <UnitSettings />
          </Match>
          <Match when={open() === "sleep"}>
            <SleepSettings />
          </Match>
          <Match when={open() === "screensaver"}>
            <ScreensaverSettings />
          </Match>
          <Match when={open() === "scanning"}>
            <ScanSettings />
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
          <Match when={open() === "battery"}>
            <BatterySettings />
          </Match>
          <Match when={open() === "plugins"}>
            <PluginSettings />
          </Match>
          <Match when={open() === "about"}>
            <AboutSettings />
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
