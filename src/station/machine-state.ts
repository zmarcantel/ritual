import type { MachineSnapshotState } from "../../.decaid/websocket-schemas.ts";
import { isOneOf } from "./one-of.ts";

/** What a machine can make. */
export type Operation = "espresso" | "steam" | "hotWater" | "flush";
/** How far along it is. */
export type Phase =
  | "preparing"
  | "preinfusion"
  | "pouring"
  | "paused"
  /** Steam that ran out of time. It's off, and the wand is only purged once somebody stops it. */
  | "waitsForStop"
  | "ending";

/** What the machine is doing. */
export type MachineState =
  | { readonly type: "sleeping" }
  /** It's on, and still too cold to brew. */
  | { readonly type: "heating" }
  | { readonly type: "ready" }
  | { readonly type: Operation; readonly phase: Phase }
  | { readonly type: "needsWater" }
  /** The reason is Decaid's name for it, such as `errorNoAC`. */
  | { readonly type: "error"; readonly reason: string }
  /** Anything else, such as descaling or an update. This is Decaid's name for it. */
  | { readonly type: "busy"; readonly task: string };

const OPERATIONS: Readonly<Record<Operation, true>> = { espresso: true, steam: true, hotWater: true, flush: true };
/** Every other substate is before anything flows. */
const PHASES = {
  preinfusion: "preinfusion",
  pouring: "pouring",
  pausedSteam: "paused",
  pouringDone: "ending",
  puffing: "waitsForStop",
} as const satisfies Readonly<Record<string, Phase>>;

/** Decaid's state and substate, as one. They're text, because Decaid has some that aren't in its API files. */
export function toState({ state, substate }: MachineSnapshotState): MachineState | undefined {
  const [name, detail]: (string | undefined)[] = [state, substate];
  if (typeof name !== "string" || typeof detail !== "string") return undefined;

  if (name === "error" || detail.startsWith("error")) return { type: "error", reason: detail };
  if (isOneOf(OPERATIONS, name)) {
    return { type: name, phase: isOneOf(PHASES, detail) ? PHASES[detail] : "preparing" };
  }
  switch (name) {
    case "idle":
    // Awake because of a schedule, with nobody there yet.
    case "schedIdle":
      // Decaid never says `heating`, although it's in its API files.
      return { type: detail === "preparingForShot" ? "heating" : "ready" };
    case "heating":
    case "preheating":
      return { type: "heating" };
    case "sleeping":
    case "needsWater":
      return { type: name };
    default:
      return { type: "busy", task: name };
  }
}

/** Whether it's making something, and hasn't stopped. */
export function isMaking(state: MachineState): state is Extract<MachineState, { phase: Phase }> {
  return "phase" in state && state.phase !== "ending" && state.phase !== "waitsForStop";
}
