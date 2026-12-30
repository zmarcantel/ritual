import { Scrolls } from "../components/Scrolls.tsx";
import { For, Show, type ParentProps } from "solid-js";
import { Battery } from "../components/Battery.tsx";
import { createCommand, describeResult } from "../components/command.ts";
import { Contained } from "../components/Contained.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { createOverlay } from "../components/overlay.ts";
import { Pill } from "../components/Pill.tsx";
import { useUnits } from "../components/units.ts";
import { useTea } from "../drink/hot-water.ts";
import { clockTime } from "../kitchen/teas.ts";
import { useTank } from "../drink/tank.ts";
import { useStation } from "../station/context.ts";
import { grinderName } from "../screens/words.ts";
import type { Device, DeviceType } from "../station/devices.ts";
import styles from "./DevicePanel.module.css";
import { ASLEEP, concernsOf, isAsleep, isBatteryLow, troubleOf } from "./status.ts";

const ICONS: Readonly<Record<DeviceType, IconName>> = {
  machine: "brew",
  scale: "scale",
  sensor: "thermometer",
  grinder: "coffee",
  other: "more",
};
/** The order they're in. Decaid's own changes when one connects. */
const ORDER: readonly DeviceType[] = ["machine", "scale", "sensor", "grinder", "other"];

interface Props {
  readonly onClose: () => void;
  readonly onGrinders: () => void;
}

/** Everything about the machine and what's connected, below the top bar. */
export function DevicePanel(props: Props) {
  const station = useStation();
  const { ref, ...overlay } = createOverlay(() => props.onClose(), "above");
  let panel!: HTMLElement;
  const devices = () => ORDER.flatMap((type) => station.devices.filter((device) => device.type === type));
  return (
    <div class={styles.scrim} onClick={(event) => event.target === event.currentTarget && props.onClose()}>
      <div
        class={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="Machine and devices"
        ref={(element) => {
          panel = element;
          ref(element);
        }}
        {...overlay}
      >
        <Scrolls class={styles.inside}>
          <For each={devices()} keyed={(device) => device.id} fallback={<p class={styles.none}>No devices found.</p>}>
            {(device) => (
              <Contained what={device().name}>
                <Show
                  when={device().state === "connected"}
                  // The button is about to go away, and the focus has to stay in the panel.
                  fallback={<GoneDevice device={device()} onReconnect={() => panel.focus()} />}
                >
                  <ConnectedDevice device={device()} />
                </Show>
              </Contained>
            )}
          </For>
          <Grinders onOpen={() => props.onGrinders()} />
          <Teas />
        </Scrolls>
      </div>
    </div>
  );
}

function ConnectedDevice(props: { readonly device: Device }) {
  const units = useUnits();
  const station = useStation();
  const tank = useTank();
  const machine = () => (props.device.type === "machine" ? station.machine : undefined);
  const scale = () => (props.device.type === "scale" && props.device.isShotScale ? station.scale : undefined);
  const about = () => {
    const firmware = machine()?.info?.firmware ?? scale()?.firmware;
    const serialNumber = machine()?.info?.serialNumber;
    return [firmware && `Firmware ${firmware}`, serialNumber && `Serial number ${serialNumber}`].filter(Boolean);
  };
  return (
    <div class={styles.device}>
      <About device={props.device} name={machine()?.info?.model} state="connected">
        <Show when={about().length > 0}>
          <small>{about().join(". ")}</small>
        </Show>
        <Show when={machine()?.update}>
          {(update) => <small>Firmware {update().version} is out. See Updates and About in the settings.</small>}
        </Show>
        <Show when={advice()}>{(text) => <strong>{text()}</strong>}</Show>
      </About>
      <Show when={machine()}>
        <MachineReadings />
      </Show>
      <Show when={scale()?.readings}>
        {(readings) => (
          <Show when={readings().battery !== undefined}>
            <Battery percent={readings().battery ?? 0} isLow={isBatteryLow(readings().battery)} />
          </Show>
        )}
      </Show>
    </div>
  );

  function advice(): string | undefined {
    if (machine()) {
      if (troubleOf(station) === "tankEmpty") return "Fill the water tank.";
      const { shortage, blockAt } = tank;
      if (shortage) {
        return `Needs about ${units.written("tank", shortage.needs)}, which goes below your ${units.written("tank", blockAt ?? 0)} limit.`;
      }
      if (tank.isLow) return "Water low. Refill it soon.";
      const target = station.machine?.readings?.targetGroupTemperature;
      if (concernsOf(station).has("heating") && target)
        return `Heating to ${units.writtenLive("temperature", target)}.`;
    }
    if (scale() && concernsOf(station).has("battery")) return "Battery low. Charge it soon.";
    return undefined;
  }
}

/** One that Decaid lists, but isn't connected to. It's a new one each time, so an old "Not found" is never still there. */
function GoneDevice(props: { readonly device: Device; readonly onReconnect: () => void }) {
  const station = useStation();
  /** A scale is needed, and so is a machine. A thermometer isn't. */
  const isMissed = () => props.device.type === "machine" || props.device.type === "scale";
  const battery = () => (props.device.type === "scale" ? station.lastBattery[props.device.id] : undefined);
  const command = createCommand(
    () => station.reconnect(props.device.id),
    (result) => (result.type === "notFound" ? `Not found. ${whatToDo()} try again.` : describeResult(result)),
  );
  /** A scale with an empty battery can't be turned on. */
  const whatToDo = () =>
    isBatteryLow(battery())
      ? "Charge it, then"
      : props.device.type === "scale"
        ? "Turn the scale on and"
        : "Turn it on and";
  const advice = () =>
    isAsleep(station)
      ? `${ASLEEP}.${isBatteryLow(battery()) ? " Charge it meanwhile." : ""}`
      : command.isBusy()
        ? undefined
        : (command.problem() ?? (isBatteryLow(battery()) ? "Charge it, then reconnect." : undefined));
  return (
    <div class={[styles.device, styles.gone]}>
      <About
        device={props.device}
        state={command.isBusy() ? "looking" : isMissed() && !isAsleep(station) ? "missed" : "notConnected"}
      >
        <Show when={battery() !== undefined}>
          <small>Battery was {battery()}% when it was last here</small>
        </Show>
        <strong role="status">{advice()}</strong>
      </About>
      <Pill
        isUrgent={props.device.type === "scale" && !isAsleep(station)}
        isDisabled={command.isBusy() || isAsleep(station)}
        onPress={() => {
          props.onReconnect();
          command.run();
        }}
      >
        {command.isBusy() ? "Looking…" : "Reconnect"}
      </Pill>
    </div>
  );
}

const STATES = {
  connected: "Connected",
  looking: "Looking…",
  missed: "Unavailable",
  notConnected: "Not connected",
} as const;

interface AboutProps extends ParentProps {
  readonly device: Device;
  /** When there's a better one than Decaid's list has. */
  readonly name?: string | undefined;
  readonly state: keyof typeof STATES;
}

function About(props: AboutProps) {
  return (
    <>
      <span class={styles.icon}>
        <Icon name={ICONS[props.device.type]} size={28} />
      </span>
      <span class={styles.about}>
        <span>
          <b>{props.name ?? props.device.name}</b>
          <span class={styles.state} data-state={props.state}>
            {STATES[props.state]}
          </span>
        </span>
        {props.children}
      </span>
    </>
  );
}

/** Most aren't connected to anything, so they're only what somebody wrote down. That's rarely done, so it's not on a page. */
function Grinders(props: { readonly onOpen: () => void }) {
  const station = useStation();
  const names = () => station.grinder.records.map((grinder) => grinderName(grinder)).join(", ");
  return (
    <div class={styles.device}>
      <span class={styles.icon}>
        <Icon name="coffee" size={28} />
      </span>
      <span class={styles.about}>
        <b>Grinders</b>
        <small>{names() || "Each keeps its own grind for each coffee"}</small>
      </span>
      <Pill onPress={() => props.onOpen()}>{names() ? "Change" : "Add a grinder"}</Pill>
    </div>
  );
}

/** Every tea, below the devices, so that those are always in the same place. */
function Teas() {
  const { steeping } = useTea();
  return (
    <Show when={steeping.ready.length + steeping.running.length > 0}>
      <ul class={styles.teas}>
        <For each={steeping.ready} keyed={({ id }) => id}>
          {(tea) => (
            <li data-ready="true">
              <Icon name="leaf" size={24} />
              <b>{tea().name}</b>
              <strong>Ready</strong>
            </li>
          )}
        </For>
        <For each={steeping.running} keyed={({ id }) => id}>
          {(tea) => (
            <li>
              <Icon name="leaf" size={24} />
              <b>{tea().name}</b>
              <strong>{clockTime(tea().left)}</strong>
              <Pill onPress={() => steeping.takeOut(tea().id)}>Take it out now</Pill>
            </li>
          )}
        </For>
      </ul>
    </Show>
  );
}

function MachineReadings() {
  const units = useUnits();
  const station = useStation();
  const tank = useTank();
  const isHeating = () => concernsOf(station).has("heating");
  return (
    <span class={styles.readings}>
      <Show when={station.machine?.readings}>
        {(readings) => (
          <Reading isConcern={isHeating()}>Group {units.writtenReached(readings().groupTemperature)}</Reading>
        )}
      </Show>
      <Show when={station.machine?.water}>
        {(water) => (
          <Reading isConcern={troubleOf(station) === "tankEmpty" || concernsOf(station, tank).has("water")}>
            Water {units.writtenLive("tank", water().level)}
          </Reading>
        )}
      </Show>
    </span>
  );
}

function Reading(props: ParentProps<{ readonly isConcern: boolean }>) {
  return <span class={props.isConcern ? styles.concern : undefined}>{props.children}</span>;
}
