import { Match, Show, Switch, useContext } from "solid-js";
import { createCommand } from "../components/command.ts";
import type { IconName } from "../components/Icon.tsx";
import { InTheWay, MainButton, TapPrompt } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { useUnits } from "../components/units.ts";
import { useCleaning } from "../drink/cleaning.ts";
import { OpenTabContext } from "../shell/open-tab.ts";
import { useTank } from "../drink/tank.ts";
import { inTheWayOf, isTankEmpty, type Obstacle } from "../drink/in-the-way.ts";
import type { CommandResult } from "../station/command.ts";
import { useStation } from "../station/context.ts";
import type { Device } from "../station/devices.ts";
import { createReconnect, ReconnectPill, useLostScale, useWhyGone } from "./reconnect.tsx";
import { isMaking, type Operation } from "../station/machine-state.ts";

/** Whether something is in the way, and if not, where it's started. */
export type WayToStart = "blocked" | "atGroupHead" | "onTablet";

/** For a page that says it in its headline. */
export function useWayToStart(what: Operation): () => WayToStart {
  const station = useStation();
  const obstacle = useObstacle(() => what);
  return () => {
    if (obstacle()) return "blocked";
    return station.machine?.starting?.type === "fromScreen" ? "onTablet" : "atGroupHead";
  };
}

function useObstacle(what: () => Operation | "cleaning"): () => Obstacle | undefined {
  const station = useStation();
  const cleaning = useCleaning();
  const tank = useTank();
  return () => inTheWayOf(what(), station, cleaning.hasDetergent, tank.shortageFor(what()));
}

interface Props {
  readonly what: Operation | "cleaning";
  /** When the page's headline says where to tap. */
  readonly isSaidAbove?: boolean;
}

/** What to do to start: what's in the way, or where to tap, or a button on a machine that can be started from here. */
export function WhatsNext(props: Props) {
  const station = useStation();
  const obstacle = useObstacle(() => props.what);
  /** What it's called on the group head. */
  const operation = () => (props.what === "cleaning" ? "espresso" : props.what);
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
      <Switch
        fallback={
          // Something has to be there, or the page would take the room of a button that comes later.
          <Show when={!props.isSaidAbove} fallback={<span />}>
            <TapPrompt what={operation()} />
          </Show>
        }
      >
        <Match when={obstacle()}>{(now) => <Blocked obstacle={now()} />}</Match>
        <Match when={fromScreen()}>
          {(starting) => <Start what={props.what} command={() => starting().start(operation())} />}
        </Match>
      </Switch>
    </Show>
  );
}

/** Each says what comes out of the machine. */
const STARTS: Readonly<Record<Operation | "cleaning", { readonly name: string; readonly icon: IconName }>> = {
  espresso: { name: "Start espresso", icon: "brew" },
  steam: { name: "Start steam", icon: "steam" },
  hotWater: { name: "Start hot water", icon: "water" },
  flush: { name: "Start flush", icon: "clean" },
  cleaning: { name: "Start cleaning", icon: "clean" },
};

function Start(props: { readonly what: Operation | "cleaning"; readonly command: () => Promise<CommandResult> }) {
  const command = createCommand(() => props.command());
  return (
    <Show
      when={command.problem()}
      fallback={
        <MainButton isWide icon={STARTS[props.what].icon} onPress={command.run}>
          {STARTS[props.what].name}
        </MainButton>
      }
    >
      {(problem) => <InTheWay action={<Pill onPress={command.run}>Try again</Pill>}>{problem()}</InTheWay>}
    </Show>
  );
}

function Blocked(props: { readonly obstacle: Obstacle }) {
  const lostScale = useLostScale();
  return (
    <Switch fallback={<InTheWay>{describe(props.obstacle)}</InTheWay>}>
      <Match when={props.obstacle.type === "asleep"}>
        <Wake />
      </Match>
      <Match when={props.obstacle.type === "detergent"}>
        <RinseFirst />
      </Match>
      <Match when={props.obstacle.type === "noScale" ? lostScale() : undefined}>
        {(scale) => <ReconnectScale scale={scale()} />}
      </Match>
    </Switch>
  );
}

const FILL_TANK = "Fill the water tank";
const notEnoughFor = (what: string) => `Add water. Not enough for this ${what}`;

/** In the place of going on from Setup, so that it's there before the beans are ground. `undefined` when there's enough. */
export function useWaterProblem(): () => string | undefined {
  const station = useStation();
  const tank = useTank();
  return () => (isTankEmpty(station) ? FILL_TANK : tank.shortage && notEnoughFor(tank.shortage.what));
}

/** After a cleaning that was stopped, there's no coffee until it's rinsed. */
export function RinseFirst() {
  const cleaning = useCleaning();
  const openTab = useContext(OpenTabContext);
  return (
    <InTheWay
      action={
        <>
          <Pill isUrgent onPress={() => openTab("clean")}>
            Rinse
          </Pill>
          <Pill isRisky onPress={() => cleaning.skipRinse()}>
            Ignore
          </Pill>
        </>
      }
    >
      Detergent inside: rinse first
    </InTheWay>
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
  const command = createReconnect(() => props.scale);
  const why = useWhyGone(command);
  return <InTheWay action={<ReconnectPill isUrgent command={command} />}>{why() ?? "Scale unavailable"}</InTheWay>;
}

function describe(obstacle: Obstacle): string {
  const units = useUnits();
  switch (obstacle.type) {
    case "noMachine":
      return "Machine unavailable";
    case "machineError":
      return "The machine has a problem";
    case "tankEmpty":
      return FILL_TANK;
    case "notEnoughWater":
      return notEnoughFor(obstacle.what);
    case "asleep":
      return "The machine is asleep";
    case "busy":
      return "The machine is busy";
    case "noScale":
      return "Scale unavailable";
    case "detergent":
      return "Detergent inside: rinse first";
    case "settling":
      return "The last shot is still settling";
    case "heating":
      return `Heating, ${units.writtenLive("temperature", obstacle.now)} of ${units.writtenLive("temperature", obstacle.target)}`;
  }
}
