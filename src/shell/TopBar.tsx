import { Show, useContext } from "solid-js";
import { useTea } from "../drink/hot-water.ts";
import { clockTime } from "../kitchen/teas.ts";
import { Contained } from "../components/Contained.tsx";
import { Icon } from "../components/Icon.tsx";
import { useUnits } from "../components/units.ts";
import { useTank } from "../drink/tank.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { useStation } from "../station/context.ts";
import type { MachineState } from "../station/machine-state.ts";
import { WeightOnPageContext } from "./weight-on-page.ts";
import { createSaveNotice } from "./save-notice.ts";
import { concernsOf, doing, troubleOf, TROUBLES, type Concern, type Trouble } from "./status.ts";
import { TapToPurge } from "./TapToPurge.tsx";
import styles from "./TopBar.module.css";

interface Props {
  readonly time: string;
  readonly isOpen: boolean;
  /** Left out while the machine runs, because then there's nothing to open. */
  readonly onPress?: (() => void) | undefined;
}

/** What's happening, and what's measured. All of it is a button, for the panel with the machine and devices. */
export function TopBar(props: Props) {
  const station = useStation();
  const { steeping } = useTea();
  /** What's running has the screen, so a tea waits until it's done. */
  const isTeaReady = () => steeping.ready.length > 0 && props.onPress !== undefined && trouble() === undefined;
  /** Tea can be taken out without a scale, so that's no reason to hide that it's ready. */
  const trouble = () => {
    const now = troubleOf(station);
    return now === "noScale" && steeping.ready.length > 0 ? undefined : now;
  };
  const saving = createSaveNotice(useKitchen());
  /** Everything else has more need of the space, and this has gone back by itself. */
  const isRefused = () => saving.isRefused && props.onPress !== undefined && trouble() === undefined && !isTeaReady();
  const problem = (): Problem | undefined => trouble() ?? (isRefused() ? "notSaved" : undefined);
  return (
    <Contained what="The top bar">
      <button
        type="button"
        class={styles.bar}
        data-trouble={problem() !== undefined}
        data-ready={isTeaReady()}
        aria-expanded={props.isOpen ? "true" : "false"}
        aria-haspopup="dialog"
        disabled={!props.onPress}
        onClick={() => props.onPress?.()}
      >
        <Show
          when={problem()}
          fallback={
            <Show
              when={isTeaReady()}
              fallback={
                <Readings time={props.time} isWaiting={saving.isWaiting} isIdle={props.onPress !== undefined} />
              }
            >
              <TeaReady time={props.time} />
            </Show>
          }
        >
          {(now) => <InTrouble problem={now()} time={props.time} isWaiting={saving.isWaiting} />}
        </Show>
        <Show when={props.onPress}>
          <span class={styles.more}>
            <Icon name="more" size={16} />
          </span>
        </Show>
      </button>
    </Contained>
  );
}

/** What the whole bar can be about. */
type Problem = Trouble | "notSaved";
const PROBLEMS: Readonly<Record<Problem, string>> = { ...TROUBLES, notSaved: "Not saved. Decaid refused it." };
const NOT_YET = "Not saved yet";

/** The whole bar says what's wrong. What else needs attention is a small label in it, so that nothing hides another. */
function InTrouble(props: { readonly problem: Problem; readonly time: string; readonly isWaiting: boolean }) {
  const station = useStation();
  const tank = useTank();
  const has = (concern: Concern) => concernsOf(station, tank).has(concern);
  const isScaleGone = () =>
    props.problem !== "noScale" &&
    props.problem !== "noMachine" &&
    props.problem !== "notSaved" &&
    !station.scale?.readings;
  return (
    <>
      <Icon name="warning" size={22} />
      <b>{PROBLEMS[props.problem]}</b>
      <Show when={props.isWaiting}>
        <span class={styles.concern}>{NOT_YET}</span>
      </Show>
      <Show when={has("purge")}>
        <TapToPurge class={styles.concern} />
      </Show>
      <Show when={has("battery") || isScaleGone()}>
        <span class={styles.concern}>Scale</span>
      </Show>
      <Show when={has("heating")}>
        <span class={styles.concern}>Group</span>
      </Show>
      <Show when={has("water")}>
        <span class={styles.concern}>Water</span>
      </Show>
      <Show when={useTea().steeping.ready.length > 0}>
        <span class={styles.concern}>Tea ready</span>
      </Show>
      <b>{props.time}</b>
    </>
  );
}

/** The whole bar is green. What needs attention is still in it. */
function TeaReady(props: { readonly time: string }) {
  const station = useStation();
  const tank = useTank();
  const { steeping } = useTea();
  const isScaleGone = () => troubleOf(station) === "noScale";
  const needsAttention = () => isScaleGone() || concernsOf(station, tank).size > 0;
  return (
    <>
      <b>{readyText(steeping.ready.length)}</b>
      <Show when={concernsOf(station, tank).has("purge")}>
        <TapToPurge class={styles.concern} />
      </Show>
      <Show when={!needsAttention()}>
        <TeaTimer />
      </Show>
      <Show when={isScaleGone() || concernsOf(station, tank).has("battery")}>
        <span class={styles.concern}>Scale</span>
      </Show>
      <Show when={concernsOf(station, tank).has("heating")}>
        <span class={styles.concern}>Group</span>
      </Show>
      <Show when={concernsOf(station, tank).has("water")}>
        <span class={styles.concern}>Water</span>
      </Show>
      <b>{props.time}</b>
    </>
  );
}

const readyText = (count: number) => (count > 1 ? `${count} teas ready` : "Tea ready");

/** The next tea, and how many come after it. Its name could be any length, so it's in the panel. */
function TeaTimer() {
  const { steeping } = useTea();
  return (
    <Show when={steeping.running[0]}>
      {(next) => (
        <span class={styles.timer}>
          <Icon name="leaf" size={20} />
          <b>{clockTime(next().left)}</b>
          <Show when={steeping.running.length > 1}>
            <small>+{steeping.running.length - 1}</small>
          </Show>
        </span>
      )}
    </Show>
  );
}

function Readings(props: { readonly time: string; readonly isWaiting: boolean; readonly isIdle: boolean }) {
  const units = useUnits();
  const station = useStation();
  const tank = useTank();
  const { steeping } = useTea();
  const weight = useContext(WeightOnPageContext);
  const isSteeping = () => steeping.running.length > 0;
  const has = (concern: Concern) => concernsOf(station, tank).has(concern);
  const state = (): MachineState | undefined => station.machine?.readings?.state;
  /** It can wait for weeks, so it's only here when nothing else needs the space. */
  const hasUpdate = () =>
    station.machine?.update !== undefined &&
    props.isIdle &&
    !props.isWaiting &&
    !isSteeping() &&
    !weight.isShown &&
    concernsOf(station, tank).size === 0;
  return (
    <>
      <Show when={state()}>
        {(now) => (
          <Show when={!has("purge")} fallback={<TapToPurge class={styles.concern} />}>
            <span class={styles.doing} data-heating={has("heating")}>
              {doing(now(), station.machine?.profile?.isForDrinking === false)}
            </span>
          </Show>
        )}
      </Show>
      <TeaTimer />
      <Show when={hasUpdate()}>
        <span class={styles.news}>Firmware update</span>
      </Show>
      <Show when={props.isWaiting}>
        <span class={styles.concern}>{NOT_YET}</span>
      </Show>
      {/* There isn't room for that and everything else. */}
      <Show when={((!weight.isShown && !props.isWaiting) || has("battery")) && station.scale?.readings}>
        {(scale) => (
          <span class={has("battery") ? styles.concern : undefined}>
            Scale {units.writtenLive("weight", scale().weight)}
            <Show when={has("battery")}>
              <span class={styles.unseen}>, battery low</span>
            </Show>
          </span>
        )}
      </Show>
      <b>{props.time}</b>
      <Show when={(!(isSteeping() && has("heating")) || has("water")) && station.machine?.water}>
        {(water) => (
          <span class={has("water") ? styles.concern : undefined}>
            Water {units.writtenLive("tank", water().level)}
          </span>
        )}
      </Show>
      <Show when={(!isSteeping() || has("heating")) && station.machine?.readings}>
        {(readings) => (
          <span class={has("heating") ? styles.concern : undefined}>
            {/* Rounded down, because 93° has to mean that it's there. */}
            Group {units.writtenReached(readings().groupTemperature)}
          </span>
        )}
      </Show>
    </>
  );
}
