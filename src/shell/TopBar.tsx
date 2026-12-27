import { Show } from "solid-js";
import { Contained } from "../components/Contained.tsx";
import { Icon } from "../components/Icon.tsx";
import { liveNumber } from "../components/quantity.ts";
import { useStation } from "../station/context.ts";
import type { MachineState } from "../station/machine-state.ts";
import { concernsOf, doing, troubleOf, TROUBLES, type Concern, type Trouble } from "./status.ts";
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
  return (
    <Contained what="The top bar">
      <button
        type="button"
        class={styles.bar}
        data-trouble={troubleOf(station) !== undefined}
        aria-expanded={props.isOpen ? "true" : "false"}
        aria-haspopup="dialog"
        disabled={!props.onPress}
        onClick={() => props.onPress?.()}
      >
        <Show when={troubleOf(station)} fallback={<Readings time={props.time} />}>
          {(trouble) => <InTrouble trouble={trouble()} time={props.time} />}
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

/** The whole bar says what's wrong. What else needs attention is a small label in it, so that nothing hides another. */
function InTrouble(props: { readonly trouble: Trouble; readonly time: string }) {
  const station = useStation();
  const has = (concern: Concern) => concernsOf(station).has(concern);
  const isScaleGone = () => props.trouble !== "noScale" && props.trouble !== "noMachine" && !station.scale?.readings;
  return (
    <>
      <Icon name="warning" size={22} />
      <b>{TROUBLES[props.trouble]}</b>
      <Show when={has("battery") || isScaleGone()}>
        <span class={styles.concern}>Scale</span>
      </Show>
      <Show when={has("heating")}>
        <span class={styles.concern}>Group</span>
      </Show>
      <b>{props.time}</b>
    </>
  );
}

function Readings(props: { readonly time: string }) {
  const station = useStation();
  const has = (concern: Concern) => concernsOf(station).has(concern);
  const state = (): MachineState | undefined => station.machine?.readings?.state;
  return (
    <>
      <Show when={state()}>
        {(now) => (
          <span class={styles.doing} data-heating={has("heating")}>
            {doing(now())}
          </span>
        )}
      </Show>
      <Show when={station.scale?.readings}>
        {(scale) => (
          <span class={has("battery") ? styles.concern : undefined}>
            Scale {liveNumber(scale().weight)}g
            <Show when={has("battery")}>
              <span class={styles.unseen}>, battery low</span>
            </Show>
          </span>
        )}
      </Show>
      <b>{props.time}</b>
      <Show when={station.machine?.water}>{(water) => <span>Water {liveNumber(water().level, 0)}mm</span>}</Show>
      <Show when={station.machine?.readings}>
        {(readings) => (
          <span class={has("heating") ? styles.concern : undefined}>
            {/* Rounded down, because 93° has to mean that it's there. */}
            Group {liveNumber(Math.floor(readings().groupTemperature), 0)}°
          </span>
        )}
      </Show>
    </>
  );
}
