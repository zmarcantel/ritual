import { createCommand, describeResult, type Command } from "../components/command.ts";
import { Pill } from "../components/Pill.tsx";
import { useStation } from "../station/context.ts";
import { ASLEEP, isAsleep } from "../shell/status.ts";
import type { Device } from "../station/devices.ts";

/** A scale that's known but not connected. There's none while another one is. */
export function useLostScale(): () => Device | undefined {
  const station = useStation();
  return () => station.devices.find(({ type, state }) => type === "scale" && state !== "connected" && !station.scale);
}

export function createReconnect(scale: () => Device): Command {
  const station = useStation();
  return createCommand(
    () => station.reconnect(scale().id),
    (result) => (result.type === "notFound" ? "Not found. Turn the scale on and try again." : describeResult(result)),
  );
}

/** Why there's no point in trying, or what came of it the last time. */
export function useWhyGone(command: Command): () => string | undefined {
  const station = useStation();
  return () => (isAsleep(station) ? ASLEEP : command.problem());
}

export function ReconnectPill(props: { readonly command: Command; readonly isUrgent?: boolean }) {
  const station = useStation();
  return (
    <Pill
      isUrgent={!!props.isUrgent && !isAsleep(station)}
      isDisabled={props.command.isBusy() || isAsleep(station)}
      onPress={props.command.run}
    >
      {props.command.isBusy() ? "Looking…" : "Reconnect"}
    </Pill>
  );
}
