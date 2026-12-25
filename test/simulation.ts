import { until } from "solid-js";
import { vi } from "vitest";
import type { MockDecaid } from "./mock/server/server.ts";
import { millis } from "./mock/server/units.ts";

/**
 * Stops the clock that Ritual itself goes by, until `vi.useRealTimers()`. Otherwise a slow computer could take so long
 * between two messages that Ritual takes the machine for gone. A connection that's lost isn't made again either.
 */
export function stopRitualsClock(): void {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

/** Moves the simulation on, a tick at a time, until the promise is settled. */
export async function whileMoving<T>(mock: MockDecaid, promise: Promise<T>): Promise<T> {
  let isSettled = false;
  void promise.finally(() => (isSettled = true));
  while (!isSettled) {
    mock.advance(millis(100));
    // Lets the network have a turn.
    await new Promise((resolve) => setImmediate(resolve));
  }
  return promise;
}

/** Moves the simulation on until something is true, and returns it. */
export const reach = <T>(mock: MockDecaid, isTrue: () => T) => whileMoving(mock, until(isTrue));

/** Moves the simulation on until something is true of the page. `reach` can't see that: Solid only notices its own values. */
export async function reachOnPage(mock: MockDecaid, isTrue: () => boolean): Promise<void> {
  while (!isTrue()) {
    mock.advance(millis(100));
    // Lets the network have a turn.
    await new Promise((resolve) => setImmediate(resolve));
  }
}
