import { createEffect, createMemo, createSignal, Show, untrack, type Element as Content } from "solid-js";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink } from "../drink/drink.ts";
import { useTea } from "../drink/hot-water.ts";
import { createCommand } from "../components/command.ts";
import { Icon } from "../components/Icon.tsx";
import { useStation } from "../station/context.ts";
import { isMaking, type Operation } from "../station/machine-state.ts";
import { CalibrationSheet } from "../screens/CalibrationSheet.tsx";
import { GrinderSheet } from "../screens/GrinderSheet.tsx";
import { useTheme } from "../theme/theme.ts";
import { toned } from "../theme/tone.ts";
import { createClock } from "./clock.ts";
import { contentWidth, PageWidthContext } from "./page-width.ts";
import { DevicePanel } from "./DevicePanel.tsx";
import type { Fit } from "./screen-size.ts";
import styles from "./Shell.module.css";
import { OpenTabContext, type AfterRun } from "./open-tab.ts";
import { createWeightOnPage, WeightOnPageContext } from "./weight-on-page.ts";
import { SideTabs } from "./SideTabs.tsx";
import { StopNow } from "./StopNow.tsx";
import { TABS, type Tab, type TabName } from "./tabs.ts";
import { TopBar } from "./TopBar.tsx";

interface Props {
  readonly fit: Extract<Fit, { type: "tablet" }>;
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
  const [isPanelOpen, setIsPanelOpen] = createSignal(false);
  const [areGrindersOpen, setAreGrindersOpen] = createSignal(false);
  const tab = createMemo(() => tabCalled(open()));
  const running = createMemo((): Operation | undefined => {
    const state = station.machine?.readings?.state;
    return state && isMaking(state) ? state.type : undefined;
  });
  const isRunning = () => running() !== undefined;
  /** Whoever closes the panel has seen which teas are ready. */
  function closePanel(): void {
    setIsPanelOpen(false);
    steeping.seen();
  }
  /** The tab that made way for what's running, and comes back after it. */
  let cameFrom: TabName | undefined;
  /** The tab whose button led to this one, if it comes back after the next run. */
  let ledFrom: TabName | undefined;
  function openTab(name: TabName, afterRun: AfterRun = "stay"): void {
    ledFrom = afterRun === "comeBack" ? untrack(open) : undefined;
    setOpen(name);
  }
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
      setAreGrindersOpen(false);
      // Its sheet stays over whatever was there.
      if (what === "steam" && untrack(() => calibrating.milk) !== undefined) return;
      calibrating.close();
      // Cleaning runs as an espresso.
      const isCleaning = untrack(() => what === "espresso" && station.machine?.profile?.isForDrinking === false);
      const { waitsFor } = untrack(() => ({ waitsFor: drink.waitsFor }));
      const isForDrink = (what === "steam" && waitsFor === "milk") || (what === "hotWater" && waitsFor === "water");
      const tabs = isCleaning ? SHOWN_ON.flush : isForDrink ? (["drinks", ...SHOWN_ON[what]] as const) : SHOWN_ON[what];
      const before = untrack(open);
      const back = ledFrom;
      ledFrom = undefined;
      if (tabs.includes(before)) {
        cameFrom = back;
        return;
      }
      // The summary comes after a drink.
      if (what !== "espresso" && !isForDrink) cameFrom = before;
      setOpen(tabs[0]);
    },
  );

  return (
    <OpenTabContext value={openTab}>
      <WeightOnPageContext value={createWeightOnPage()}>
        <div
          class={styles.shell}
          style={{ width: `${props.fit.width}px`, transform: `translate(-50%, -50%) scale(${props.fit.scale})` }}
        >
          <SideTabs
            side="left"
            tabs={TABS.left}
            open={open()}
            onOpen={(name) => openTab(name)}
            isLocked={isRunning()}
          />
          <div class={styles.page} data-corner={cornerOf(open())} style={toned(tab().tone)}>
            <header class={styles.header}>
              <Sleep isLocked={isRunning()} />
              <div class={styles.bar} data-open={isPanelOpen()}>
                <TopBar
                  time={time()}
                  isOpen={isPanelOpen()}
                  onPress={isRunning() ? undefined : () => (isPanelOpen() ? closePanel() : setIsPanelOpen(true))}
                />
              </div>
              <ThemeButton />
            </header>
            <main class={styles.main}>
              <Show when={tab()} keyed>
                {(now) => (
                  <div class={styles.content}>
                    <PageWidthContext value={() => contentWidth(props.fit.width)}>
                      {props.children(now)}
                    </PageWidthContext>
                  </div>
                )}
              </Show>
              {/* The sheet has its own. */}
              <Show when={!calibrating.milk}>
                <StopNow />
              </Show>
            </main>
          </div>
          <SideTabs
            side="right"
            tabs={TABS.right}
            open={open()}
            onOpen={(name) => openTab(name)}
            isLocked={isRunning()}
          />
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
        </div>
      </WeightOnPageContext>
    </OpenTabContext>
  );
}

/** The corner of the page that the open tab meets, which is square then. */
function cornerOf(open: TabName): string | undefined {
  const { left, right } = TABS;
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

function ThemeButton() {
  const theme = useTheme();
  return (
    <button
      type="button"
      class={`${styles.button} ${styles.theme}`}
      aria-label={theme.theme === "dark" ? "Light" : "Dark"}
      onClick={() => theme.toggle()}
    >
      <Icon name={theme.theme === "dark" ? "sun" : "moon"} size={24} />
    </button>
  );
}
