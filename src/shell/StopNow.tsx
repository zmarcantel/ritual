import { createEffect, Show } from "solid-js";
import { StopButton } from "../components/NextThing.tsx";
import { useStation } from "../station/context.ts";
import { isMaking } from "../station/machine-state.ts";
import type { Machine } from "../station/machine.ts";
import type { Station } from "../station/station.ts";
import { waitsForStop } from "./status.ts";
import { isStopLater } from "./stop-later.ts";
import styles from "./StopNow.module.css";
import { pointOut } from "./TapToPurge.tsx";

/** The machine, if there may be something to stop. */
export function toStop({ machine }: Station): Machine | undefined {
  // Also when it isn't responding, because it may still be making something.
  return machine && (!machine.readings || isMaking(machine.readings.state) || waitsForStop(machine))
    ? machine
    : undefined;
}

/** Stop, at the bottom of whatever is on screen while the machine runs. */
export function StopNow() {
  const station = useStation();
  return <Show when={toStop(station)}>{(machine) => <Stop machine={machine()} />}</Show>;
}

function Stop(props: { readonly machine: Machine }) {
  let element: HTMLElement | undefined;
  const isToPurge = () => waitsForStop(props.machine);
  createEffect(isToPurge, (is) => (is && element ? pointOut(element) : undefined));
  return (
    <div class={styles.stop} ref={(created) => (element = created)}>
      <StopButton look={isToPurge() ? "purge" : isStopLater() ? "later" : "now"} command={() => props.machine.stop()} />
    </div>
  );
}
