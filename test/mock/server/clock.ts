import { millis, type Millis } from "./units.ts";

/** How often the simulation moves on. Decaid's own simulated machine uses the same. */
export const TICK = millis(100);

/** The date and time when the clock says zero. Fixed, so that every run gives the same timestamps. */
const START = Date.UTC(2026, 0, 1, 8);

interface Timer {
  readonly at: Millis;
  readonly run: () => void;
}

/**
 * The mock's time. It stands still until a test moves it with `advance`, so a 30-second shot takes no time, and always
 * goes the same way. `run` makes it move by itself instead.
 */
export class VirtualClock {
  #now = millis(0);
  /** Kept, not worked out from `#now`, because a timer can be due at the same moment as a tick, and runs before it. */
  #nextTick = TICK;
  #timers: Timer[] = [];
  readonly #onTick: (now: Millis) => void;

  constructor(onTick: (now: Millis) => void) {
    this.#onTick = onTick;
  }

  get now(): Millis {
    return this.#now;
  }

  /** The current time as Decaid writes it in its messages. */
  get timestamp(): string {
    return new Date(START + this.#now).toISOString();
  }

  /** Calls `run` once, after `delay`. */
  after(delay: Millis, run: () => void): void {
    if (!(delay >= 0)) throw new RangeError(`A timer can't be due in ${delay} ms.`);
    this.#timers.push({ at: millis(this.#now + delay), run });
  }

  /** Moves time forward, running every timer and tick on the way in the order they're due. */
  advance(duration: Millis): void {
    if (!(duration >= 0)) throw new RangeError(`The clock can't move by ${duration} ms.`);
    const end = this.#now + duration;
    for (;;) {
      const timer = this.#takeTimerDueBy(Math.min(this.#nextTick, end));
      if (timer) {
        this.#now = timer.at;
        timer.run();
      } else if (this.#nextTick <= end) {
        this.#now = this.#nextTick;
        this.#nextTick = millis(this.#now + TICK);
        this.#onTick(this.#now);
      } else {
        this.#now = millis(end);
        return;
      }
    }
  }

  /**
   * Moves with real time, `speed` times as fast, until the returned function is called. Errors stop it, and go to
   * `onError`.
   *
   * It goes one whole tick at a time, and lets the network have a turn in between. So the same things happen at the same
   * virtual times at any speed, and a client gets the chance to react to one tick before the next.
   */
  run(speed: number, onError: (error: unknown) => void): () => void {
    if (!(speed > 0 && speed < Infinity)) throw new RangeError(`The clock can't run ${speed} times as fast.`);
    const untilNextTick = () => millis(this.#nextTick - this.#now);
    let due = performance.now();
    let stopped = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      due += untilNextTick() / speed;
      const wait = due - performance.now();
      // A timeout takes at least 1 ms, so when it's behind, waiting for one would leave it further behind.
      if (wait > 0) timeout = setTimeout(step, wait);
      else setImmediate(step);
    };
    const step = () => {
      if (stopped) return;
      try {
        this.advance(untilNextTick());
      } catch (error) {
        stopped = true;
        onError(error);
      }
      if (!stopped) schedule();
    };
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timeout);
    };
  }

  /** The earliest timer due by then. Of two due together, the one that was set first. */
  #takeTimerDueBy(time: number): Timer | undefined {
    let first: Timer | undefined;
    for (const timer of this.#timers) if (timer.at <= time && (!first || timer.at < first.at)) first = timer;
    if (first) this.#timers.splice(this.#timers.indexOf(first), 1);
    return first;
  }
}
