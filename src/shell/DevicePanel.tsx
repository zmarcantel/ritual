import { For, Show, type ParentProps } from "solid-js";
import { Battery } from "../components/Battery.tsx";
import { Contained } from "../components/Contained.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { createOverlay } from "../components/overlay.ts";
import { liveNumber } from "../components/quantity.ts";
import { useStation } from "../station/context.ts";
import type { Device, DeviceType } from "../station/devices.ts";
import styles from "./DevicePanel.module.css";
import { concernsOf, isBatteryLow, troubleOf } from "./status.ts";

const ICONS: Readonly<Record<DeviceType, IconName>> = {
  machine: "brew",
  scale: "scale",
  sensor: "thermometer",
  grinder: "coffee",
  other: "more",
};
/** The order they're in. Decaid's own changes when one connects. */
const ORDER: readonly DeviceType[] = ["machine", "scale", "sensor", "grinder", "other"];

/** Everything about the machine and what's connected, below the top bar. */
export function DevicePanel(props: { readonly onClose: () => void }) {
  const station = useStation();
  const overlay = createOverlay(() => props.onClose());
  const devices = () => ORDER.flatMap((type) => station.devices.filter((device) => device.type === type));
  return (
    <div class={styles.scrim} onClick={(event) => event.target === event.currentTarget && props.onClose()}>
      <div class={styles.panel} role="dialog" aria-modal="true" aria-label="Machine and devices" {...overlay}>
        <For each={devices()} keyed={(device) => device.id} fallback={<p class={styles.none}>No devices found.</p>}>
          {(device) => (
            <Contained what={device().name}>
              <DeviceRow device={device()} />
            </Contained>
          )}
        </For>
      </div>
    </div>
  );
}

function DeviceRow(props: { readonly device: Device }) {
  const station = useStation();
  const isConnected = () => props.device.state === "connected";
  /** A scale is needed, and so is a machine. A thermometer isn't. */
  const isMissed = () => !isConnected() && (props.device.type === "machine" || props.device.type === "scale");
  return (
    <div class={styles.device}>
      <span class={styles.icon}>
        <Icon name={ICONS[props.device.type]} size={28} />
      </span>
      <span class={styles.about}>
        <span>
          <b>{props.device.name}</b>
          <span class={styles.state} data-state={isConnected() ? "connected" : isMissed() ? "missed" : undefined}>
            {isConnected() ? "Connected" : isMissed() ? "Unavailable" : "Not connected"}
          </span>
        </span>
        <Show when={isConnected() && adviceFor(props.device)}>{(text) => <strong>{text()}</strong>}</Show>
      </span>
      <Show when={isConnected()}>
        <Show when={props.device.type === "machine"}>
          <MachineReadings />
        </Show>
        <Show when={props.device.isShotScale && props.device.type === "scale" ? station.scale?.readings : undefined}>
          {(readings) => (
            <Show when={readings().battery !== undefined}>
              <Battery percent={readings().battery ?? 0} isLow={isBatteryLow(readings().battery)} />
            </Show>
          )}
        </Show>
      </Show>
    </div>
  );

  function adviceFor(device: Device): string | undefined {
    if (device.type === "machine") {
      if (troubleOf(station) === "tankEmpty") return "Fill the water tank.";
      const target = station.machine?.readings?.targetGroupTemperature;
      if (concernsOf(station).has("heating") && target) return `Heating to ${liveNumber(target, 0)}°.`;
    }
    if (device.type === "scale" && device.isShotScale && concernsOf(station).has("battery")) {
      return "Battery low. Charge it soon.";
    }
    return undefined;
  }
}

function MachineReadings() {
  const station = useStation();
  const isHeating = () => concernsOf(station).has("heating");
  return (
    <span class={styles.readings}>
      <Show when={station.machine?.readings}>
        {(readings) => (
          <Reading isConcern={isHeating()}>Group {liveNumber(Math.floor(readings().groupTemperature), 0)}°</Reading>
        )}
      </Show>
      <Show when={station.machine?.water}>
        {(water) => (
          <Reading isConcern={troubleOf(station) === "tankEmpty"}>Water {liveNumber(water().level, 0)}mm</Reading>
        )}
      </Show>
    </span>
  );
}

function Reading(props: ParentProps<{ readonly isConcern: boolean }>) {
  return <span class={props.isConcern ? styles.concern : undefined}>{props.children}</span>;
}
