import type { WakeSchedule } from "../../../.decaid/rest.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import { millis, type Millis } from "../server/units.ts";
import type { MockMachine } from "./machine.ts";

type R =
  | "POST /api/v1/machine/heartbeat"
  | "GET /api/v1/presence/settings"
  | "POST /api/v1/presence/settings"
  | "GET /api/v1/presence/schedules"
  | "POST /api/v1/presence/schedules"
  | "PUT /api/v1/presence/schedules/{id}"
  | "DELETE /api/v1/presence/schedules/{id}";

const CHECKS_EVERY = millis(30_000);
const MINUTE = 60_000;

/**
 * How Decaid wakes a machine and lets it sleep. It's Decaid that does it, not the machine, so nothing happens while Decaid isn't
 * running. It goes by the time of day here, in the time zone of whoever runs the tests.
 */
export class MockPresence implements Service<R, never> {
  readonly state = { isOn: true, sleepsAfter: 30, schedules: [] as WakeSchedule[], lastUse: millis(0) };
  readonly channels = {};
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;
  #wasAwake = true;
  #lastId = 0;

  constructor(clock: VirtualClock, machine: MockMachine) {
    this.#clock = clock;
    this.#machine = machine;
  }

  readonly routes: Service<R, never>["routes"] = {
    "POST /api/v1/machine/heartbeat": () => {
      this.state.lastUse = this.#clock.now;
      const { isOn, sleepsAfter } = this.state;
      return { status: 200, body: { timeout: isOn && sleepsAfter > 0 ? sleepsAfter * 60 : -1 } };
    },
    "GET /api/v1/presence/settings": () => ({
      status: 200,
      body: {
        userPresenceEnabled: this.state.isOn,
        sleepTimeoutMinutes: this.state.sleepsAfter,
        schedules: this.state.schedules,
        keepAwakeUntil: null,
      },
    }),
    "POST /api/v1/presence/settings": ({ body: { userPresenceEnabled, sleepTimeoutMinutes } }) => {
      if (userPresenceEnabled !== undefined) this.state.isOn = userPresenceEnabled;
      if (sleepTimeoutMinutes !== undefined) this.state.sleepsAfter = Math.min(240, Math.max(0, sleepTimeoutMinutes));
      return {
        status: 200,
        body: { userPresenceEnabled: this.state.isOn, sleepTimeoutMinutes: this.state.sleepsAfter },
      };
    },
    "GET /api/v1/presence/schedules": () => ({ status: 200, body: this.state.schedules }),
    "POST /api/v1/presence/schedules": ({ body: { time, daysOfWeek = [], enabled = true, keepAwakeFor } }) => {
      if (time === undefined) throw new Error("The mock only knows a time as text.");
      const id = `schedule-${++this.#lastId}`;
      const schedule: WakeSchedule = { id, time, daysOfWeek, enabled, ...(keepAwakeFor ? { keepAwakeFor } : {}) };
      this.state.schedules.push(schedule);
      return { status: 201, body: schedule };
    },
    "PUT /api/v1/presence/schedules/{id}": ({ params: { id }, body }) => {
      const schedule = this.state.schedules.find((each) => each.id === id);
      if (!schedule) return { status: 404, body: { error: "Schedule not found", id } };
      const { time, daysOfWeek, enabled, keepAwakeFor } = body;
      if (time !== undefined) schedule.time = time;
      if (daysOfWeek !== undefined) schedule.daysOfWeek = daysOfWeek;
      if (enabled !== undefined) schedule.enabled = enabled;
      if (keepAwakeFor) schedule.keepAwakeFor = keepAwakeFor;
      else if (keepAwakeFor === null) delete schedule.keepAwakeFor;
      return { status: 200, body: schedule };
    },
    "DELETE /api/v1/presence/schedules/{id}": ({ params: { id } }) => {
      const at = this.state.schedules.findIndex((each) => each.id === id);
      if (at < 0) return { status: 404, body: { error: "Schedule not found", id } };
      this.state.schedules.splice(at, 1);
      return { status: 200, body: { deleted: id } };
    },
  };

  tick(now: Millis): void {
    if (!this.#machine.state.connected) return;
    const { state } = this.#machine.status;
    const isAsleep = state === "sleeping";
    const isBusy = !isAsleep && state !== "idle" && state !== "heating";
    if (isBusy || (!isAsleep && !this.#wasAwake)) this.state.lastUse = now;
    this.#wasAwake = !isAsleep;
    if (isAsleep && now % CHECKS_EVERY === 0 && this.state.schedules.some((each) => this.#isDue(each))) {
      // Decaid says `schedIdle`, which is the same to Ritual.
      this.#machine.stop();
    }
    const { isOn, sleepsAfter } = this.state;
    if (isAsleep || isBusy || !isOn || sleepsAfter === 0 || now - this.state.lastUse < sleepsAfter * MINUTE) return;
    // It starts counting again, so the machine can stay on for longer than a schedule says.
    if (this.state.schedules.some((each) => this.#keepsOn(each))) this.state.lastUse = now;
    else this.#machine.request("sleeping");
  }

  #isDue({ enabled, time, daysOfWeek }: WakeSchedule): boolean {
    const now = new Date(this.#clock.timestamp);
    const isDay = daysOfWeek.length === 0 || daysOfWeek.includes(now.getDay() || 7);
    return enabled && isDay && minutesIn(time) === now.getHours() * 60 + now.getMinutes();
  }

  /** Only for one that began today. That's enough here. */
  #keepsOn({ enabled, time, daysOfWeek, keepAwakeFor }: WakeSchedule): boolean {
    const now = new Date(this.#clock.timestamp);
    const since = now.getHours() * 60 + now.getMinutes() - minutesIn(time);
    const isDay = daysOfWeek.length === 0 || daysOfWeek.includes(now.getDay() || 7);
    return enabled && isDay && since >= 0 && since < (keepAwakeFor ?? 0);
  }
}

function minutesIn(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}
