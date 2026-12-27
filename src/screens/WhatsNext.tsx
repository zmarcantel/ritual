import { Match, Show, Switch } from "solid-js";
import { createCommand, describeResult } from "../components/command.ts";
import { InTheWay, MainButton, TapPrompt } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { liveNumber } from "../components/quantity.ts";
import { inTheWayOf, type Obstacle } from "../drink/in-the-way.ts";
import type { CommandResult } from "../station/command.ts";
import { useStation } from "../station/context.ts";
import type { Device } from "../station/devices.ts";
import { isMaking, type Operation } from "../station/machine-state.ts";

/** What to do to start: what's in the way, or where to tap, or a button on a machine that can be started from here. */
export function WhatsNext(props: { readonly what: Operation }) {
  const station = useStation();
  const state = () => station.machine?.readings?.state;
  /** Then there's a Stop button instead. */
  const isRunning = () => {
    const now = state();
    return now !== undefined && isMaking(now);
  };
  const fromScreen = () => {
    const starting = station.machine?.starting;
    return starting?.type === "fromScreen" ? starting : undefined;
  };
  return (
    <Show when={!isRunning()}>
      <Switch fallback={<TapPrompt what={props.what} />}>
        <Match when={inTheWayOf(props.what, station)}>{(obstacle) => <Blocked obstacle={obstacle()} />}</Match>
        <Match when={fromScreen()}>{(starting) => <Start command={() => starting().start(props.what)} />}</Match>
      </Switch>
    </Show>
  );
}

function Start(props: { readonly command: () => Promise<CommandResult> }) {
  const command = createCommand(() => props.command());
  return (
    <Show when={command.problem()} fallback={<MainButton onPress={command.run}>Start</MainButton>}>
      {(problem) => <InTheWay action={<Pill onPress={command.run}>Try again</Pill>}>{problem()}</InTheWay>}
    </Show>
  );
}

function Blocked(props: { readonly obstacle: Obstacle }) {
  const station = useStation();
  const lostScale = () =>
    station.devices.find(({ type, state }) => type === "scale" && state !== "connected" && !station.scale);
  return (
    <Switch fallback={<InTheWay>{describe(props.obstacle)}</InTheWay>}>
      <Match when={props.obstacle.type === "asleep"}>
        <Wake />
      </Match>
      <Match when={props.obstacle.type === "noScale" ? lostScale() : undefined}>
        {(scale) => <ReconnectScale scale={scale()} />}
      </Match>
    </Switch>
  );
}

function Wake() {
  const station = useStation();
  const command = createCommand(async () => (await station.machine?.wake()) ?? { type: "unreachable" });
  return (
    <Show when={command.problem()} fallback={<MainButton onPress={command.run}>Wake the machine</MainButton>}>
      {(problem) => <InTheWay action={<Pill onPress={command.run}>Try again</Pill>}>{problem()}</InTheWay>}
    </Show>
  );
}

function ReconnectScale(props: { readonly scale: Device }) {
  const station = useStation();
  const command = createCommand(
    () => station.reconnect(props.scale.id),
    (result) => (result.type === "notFound" ? "Not found. Turn the scale on and try again." : describeResult(result)),
  );
  return (
    <InTheWay
      action={
        <Pill isUrgent isDisabled={command.isBusy()} onPress={command.run}>
          {command.isBusy() ? "Looking…" : "Reconnect"}
        </Pill>
      }
    >
      {command.problem() ?? "Scale unavailable"}
    </InTheWay>
  );
}

function describe(obstacle: Obstacle): string {
  switch (obstacle.type) {
    case "noMachine":
      return "Machine unavailable";
    case "machineError":
      return "The machine has a problem";
    case "tankEmpty":
      return "Fill the water tank";
    case "asleep":
      return "The machine is asleep";
    case "busy":
      return "The machine is busy";
    case "noScale":
      return "Scale unavailable";
    case "settling":
      return "The last shot is still settling";
    case "heating":
      return `Heating, ${liveNumber(obstacle.now, 0)}° of ${liveNumber(obstacle.target, 0)}°`;
  }
}
