import { createEffect, createMemo, createSignal, Show, untrack, type Element as Content } from "solid-js";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink, type Drink, type Stage } from "../drink/drink.ts";
import { useTea } from "../drink/hot-water.ts";
import { createCommand } from "../components/command.ts";
import { Icon } from "../components/Icon.tsx";
import { useStation } from "../station/context.ts";
import type { Operation } from "../station/machine-state.ts";
import { CalibrationSheet } from "../screens/CalibrationSheet.tsx";
import { EspressoStopped } from "../screens/EspressoStopped.tsx";
import { GrinderSheet } from "../screens/GrinderSheet.tsx";
import { Settings, type SettingsPage } from "../screens/Settings.tsx";
import { comeIn } from "../theme/motion.ts";
import { toned } from "../theme/tone.ts";
import { createClock } from "./clock.ts";
import { contentWidth, PageWidthContext } from "./page-width.ts";
import { DevicePanel } from "./DevicePanel.tsx";
import type { Keyboard } from "./fit.ts";
import type { Fit } from "./screen-size.ts";
import styles from "./Shell.module.css";
import { OpenTabContext } from "./open-tab.ts";
import { createWeightOnPage, WeightOnPageContext } from "./weight-on-page.ts";
import { SideTabs } from "./SideTabs.tsx";
import { runningOn, waitsForStop } from "./status.ts";
import { StopNow } from "./StopNow.tsx";
import { TABS, type Tab, type TabName } from "./tabs.ts";
import { flashTapToPurge } from "./TapToPurge.tsx";
import { TopBar } from "./TopBar.tsx";

interface Props {
  readonly fit: Extract<Fit, { type: "tablet" }>;
  readonly keyboard?: Keyboard;
  /** While the screensaver is over it. Nothing on it can be reached then, also not with a keyboard or a screen reader. */
  readonly isCovered?: boolean;
  /** Something that Ritual says by itself, over the page. */
  readonly notice?: Content;
  /** What's on a tab. */
  readonly children: (tab: Tab) => Content;
}

/** The tabs that show each thing that the machine does. The first is for when another one is open. */
const SHOWN_ON: Readonly<Record<Operation, readonly [TabName, ...TabName[]]>> = {
  espresso: ["drinks", "brew"],
  steam: ["steam"],
  hotWater: ["hotWater"],
  flush: ["clean"],
};

/** Where the cog leads from each tab. A drink goes by its step. Coffee's is the AI that scans bags. Clean has nothing behind the cog, so its page is how things are shown. */
const SETTINGS_FOR: Readonly<Record<Exclude<TabName, "drinks">, SettingsPage>> = {
  brew: "brewing",
  steam: "milk",
  hotWater: "water",
  clean: "display",
  coffee: "ai",
};
const SETTINGS_FOR_STAGE: Readonly<Record<Stage, SettingsPage>> = {
  setup: "brewing",
  brew: "brewing",
  pouring: "brewing",
  settling: "brewing",
  dripping: "brewing",
  stoppedEarly: "brewing",
  milk: "milk",
  steaming: "milk",
  steamStopped: "milk",
  water: "water",
  pouringWater: "water",
  done: "brewing",
};
function settingsFor(tab: TabName, drink: Drink): SettingsPage {
  if (tab !== "drinks") return SETTINGS_FOR[tab];
  // Without coffee nothing is brewed, and milk is what comes next.
  const page = SETTINGS_FOR_STAGE[drink.looksAt ?? drink.stage];
  return page === "brewing" && !drink.about.hasCoffee ? "milk" : page;
}

const ALL: readonly Tab[] = [...TABS.left, ...TABS.right];
const tabCalled = (name: TabName): Tab => ALL.find(({ value }) => value === name) ?? ALL[0]!;

/** What stays the same on a tablet while the middle of the page changes: the tabs, the top bar, and the scale of it all. */
export function Shell(props: Props) {
  const station = useStation();
  const drink = useDrink();
  const { hotWater, steeping } = useTea();
  const calibrating = useCalibrating();
  const time = createClock();
  const [open, setOpen] = createSignal<TabName>("drinks");
  const [areSettingsOpen, setAreSettingsOpen] = createSignal(false);
  /** `undefined` while the settings have the page. */
  const openTab = () => (areSettingsOpen() ? undefined : open());
  function openFromSide(name: TabName): void {
    // Whoever taps it wants to make a drink, and has seen the summary. After a flush, that comes back by itself.
    if (name === "drinks" && drink.stage === "done") drink.startNew();
    setAreSettingsOpen(false);
    setOpen(name);
  }
  const isOnSummary = () =>
    openTab() === "drinks" && drink.stage === "done" && !drink.isToPour && drink.looksAt === undefined;
  const [isPanelOpen, setIsPanelOpen] = createSignal(false);
  const [areGrindersOpen, setAreGrindersOpen] = createSignal(false);
  const tab = createMemo(() => tabCalled(open()));
  const running = createMemo(() => runningOn(station.machine));
  const isRunning = () => running() !== undefined;
  /** Whoever closes the panel has seen which teas are ready. */
  function closePanel(): void {
    setIsPanelOpen(false);
    steeping.seen();
  }
  /** The tab that made way for what's running, and comes back after it. */
  let cameFrom: TabName | undefined;
  // What's happening has the screen, whatever was on it.
  createEffect(
    () => ({ what: running(), hasMore: hotWater.isPartlyPoured }),
    ({ what, hasMore }) => {
      if (!what) {
        // An espresso stays, because it isn't over when the water stops. Neither is a mug that's half full.
        if (cameFrom !== undefined && !hasMore) setOpen(cameFrom);
        cameFrom = undefined;
        return;
      }
      setIsPanelOpen(false);
      // Its sheet stays over whatever was there, which can be the settings.
      if (what === "steam" && untrack(() => calibrating.milk) !== undefined) return;
      setAreSettingsOpen(false);
      setAreGrindersOpen(false);
      calibrating.close();
      // Cleaning runs as an espresso.
      const isCleaning = untrack(() => what === "espresso" && station.machine?.profile?.isForDrinking === false);
      const { waitsFor } = untrack(() => ({ waitsFor: drink.waitsFor }));
      const isForDrink = (what === "steam" && waitsFor === "milk") || (what === "hotWater" && waitsFor === "water");
      const tabs = isCleaning ? SHOWN_ON.flush : isForDrink ? (["drinks", ...SHOWN_ON[what]] as const) : SHOWN_ON[what];
      const before = untrack(open);
      if (tabs.includes(before)) return;
      // The summary comes after a drink.
      if (what !== "espresso" && !isForDrink) cameFrom = before;
      setOpen(tabs[0]);
    },
  );

  let content: HTMLElement | undefined;
  createEffect(
    () => openTab() ?? "settings",
    (now, before) => {
      // What the machine does is on screen at once.
      if (!content || before === undefined || untrack(isRunning)) return;
      comeIn(content, TABS.left.some(({ value }) => value === now) ? "left" : "right");
    },
  );

  return (
    <OpenTabContext value={openFromSide}>
      <WeightOnPageContext value={createWeightOnPage()}>
        <div
          class={styles.shell}
          data-shell
          data-covered={props.isCovered}
          data-typing={(props.keyboard?.covers ?? 0) > 0}
          style={{
            width: `${props.fit.width}px`,
            transform: `translate(-50%, -50%) scale(${props.fit.scale})`,
            // The middle of the window as it is without the keyboard, so that the page stays where it was.
            top: `calc(50% + ${(props.keyboard?.height ?? 0) / 2 - (props.keyboard?.lift ?? 0)}px)`,
            "--covered": `${props.keyboard?.covers ?? 0}px`,
          }}
        >
          <SideTabs side="left" tabs={TABS.left} open={openTab()} onOpen={openFromSide} isLocked={isRunning()} />
          <div
            class={styles.page}
            data-corner={cornerOf(openTab())}
            style={toned(areSettingsOpen() ? "home" : tab().tone)}
          >
            <header class={styles.header}>
              <Sleep isLocked={isRunning()} />
              <div class={styles.bar} data-open={isPanelOpen()}>
                <TopBar
                  time={time()}
                  isOpen={isPanelOpen()}
                  onPress={isRunning() ? undefined : () => (isPanelOpen() ? closePanel() : setIsPanelOpen(true))}
                />
              </div>
              <button
                type="button"
                class={[styles.button, styles.settings]}
                aria-label="Settings"
                aria-pressed={areSettingsOpen() ? "true" : "false"}
                disabled={isRunning()}
                onClick={() => {
                  closePanel();
                  setAreSettingsOpen((are) => !are);
                }}
              >
                <Icon name="settings" size={24} />
              </button>
            </header>
            <main class={styles.main}>
              <Show
                when={!areSettingsOpen()}
                fallback={
                  <div class={styles.content} ref={(element) => (content = element)}>
                    <Settings startsAt={settingsFor(open(), drink)} onDone={() => setAreSettingsOpen(false)} />
                  </div>
                }
              >
                <Show when={tab()} keyed>
                  {(now) => (
                    <div class={styles.content} ref={(element) => (content = element)}>
                      <PageWidthContext value={() => contentWidth(props.fit.width)}>
                        {props.children(now)}
                      </PageWidthContext>
                    </div>
                  )}
                </Show>
              </Show>
              {/* The sheet has its own. On the summary everything is done, and whatever runs has another page. */}
              <Show when={!calibrating.milk && !isOnSummary()}>
                <StopNow />
              </Show>
            </main>
          </div>
          <SideTabs side="right" tabs={TABS.right} open={openTab()} onOpen={openFromSide} isLocked={isRunning()} />
          <Show when={isPanelOpen()}>
            <DevicePanel
              onClose={closePanel}
              onGrinders={() => {
                closePanel();
                setAreGrindersOpen(true);
              }}
            />
          </Show>
          <Show when={areGrindersOpen()}>
            <GrinderSheet onClose={() => setAreGrindersOpen(false)} />
          </Show>
          <Show when={calibrating.milk}>
            <CalibrationSheet />
          </Show>
          <Show when={drink.mistake}>
            {(mistake) => <EspressoStopped mistake={mistake()} onMilk={() => setOpen("drinks")} />}
          </Show>
          {props.notice}
          {/* The sheet is locked by itself, and has its own Stop. */}
          <Show when={waitsForStop(station.machine) && !calibrating.milk}>
            <div class={styles.held} data-held onPointerDown={flashTapToPurge} />
          </Show>
        </div>
      </WeightOnPageContext>
    </OpenTabContext>
  );
}

/** The corner of the page that the open tab meets, which is square then. */
function cornerOf(open: TabName | undefined): string | undefined {
  const { left, right } = TABS;
  if (open === undefined) return undefined;
  if (open === left[0]?.value) return "top left";
  if (open === left[left.length - 1]?.value) return "bottom left";
  if (open === right[0]?.value) return "top right";
  if (open === right[right.length - 1]?.value) return "bottom right";
  return undefined;
}

function Sleep(props: { readonly isLocked: boolean }) {
  const station = useStation();
  const isAsleep = () => station.machine?.readings?.state.type === "sleeping";
  const command = createCommand(async () => {
    const { machine } = station;
    if (!machine) return { type: "unreachable" };
    return isAsleep() ? machine.wake() : machine.sleep();
  });
  return (
    <div class={styles.sleep}>
      <button
        type="button"
        class={styles.button}
        aria-label={isAsleep() ? "Wake the machine" : "Put the machine to sleep"}
        disabled={props.isLocked || command.isBusy() || !station.machine}
        onClick={command.run}
      >
        <Icon name="power" size={24} />
      </button>
      <Show when={command.problem()}>{(text) => <span role="alert">{text()}</span>}</Show>
    </div>
  );
}
