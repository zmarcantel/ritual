import type { MachineState as RestState, MachineSubstate as RestSubstate } from "../../../.decaid/rest.ts";
import type {
  MachineState as ChannelState,
  MachineSubstate as ChannelSubstate,
} from "../../../.decaid/websocket-schemas.ts";

// The states that Decaid really has. Its two specs each leave some out, and both misspell `cleaningGroup`.

type Misspelled = "cleaingGroup";
export type MachineState = RestState | "schedIdle";
export type MachineSubstate = Exclude<RestSubstate, Misspelled> | "cleaningGroup";
export interface MachineStatus {
  readonly state: MachineState;
  readonly substate: MachineSubstate;
}

type Listed<State, Substate> = { readonly state: State; readonly substate: Exclude<Substate, Misspelled> };
type ListedInRest = Listed<RestState, RestSubstate>;
type ListedForChannels = Listed<Exclude<ChannelState, "transportMode">, ChannelSubstate>;

// Each has to name every state that isn't listed, and no other, or it doesn't compile.
const NOT_FOR_CHANNELS: Record<Exclude<MachineState, ChannelState>, true> = {
  airPurge: true,
  busy: true,
  calibration: true,
  fwUpgrade: true,
  schedIdle: true,
  selfTest: true,
  steamRinse: true,
};
const SUBSTATES_FOR_CHANNELS: Record<Exclude<ChannelSubstate, Misspelled>, true> = {
  cleanSoaking: true,
  cleaningStart: true,
  cleaningSteam: true,
  idle: true,
  pausedSteam: true,
  pouring: true,
  pouringDone: true,
  preinfusion: true,
  preparingForShot: true,
  puffing: true,
  refillStopped: true,
};

export function isInRestSpec(status: MachineStatus): status is ListedInRest {
  return status.state !== "schedIdle" && status.substate !== "cleaningGroup";
}
export function isInChannelSpec(status: MachineStatus): status is ListedForChannels {
  return !(status.state in NOT_FOR_CHANNELS) && status.substate in SUBSTATES_FOR_CHANNELS;
}
