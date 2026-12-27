import { createMemo, createSignal, onCleanup } from "solid-js";

const LOOK_EVERY_MS = 250;
/** After one is taken out, the next moves up to where the finger is. A double tap would take out both. */
const IGNORES_TAPS_MS = 500;

/** A tea that's steeping. */
export interface Steep {
  readonly id: number;
  readonly name: string;
  /** All of it, in seconds, and what's left. */
  readonly seconds: number;
  readonly left: number;
}

export interface Steeping {
  /** The soonest first. */
  readonly running: readonly Steep[];
  /** Those that are ready, until somebody has seen them. */
  readonly ready: readonly { readonly id: number; readonly name: string }[];
  start(name: string, seconds: number): void;
  takeOut(id: number): void;
  /** Somebody has looked at the ones that are ready. */
  seen(): void;
}

type Timer = Omit<Steep, "left"> & { readonly endsAt: number };

/** Timers for tea. They go by the time of day, so one that's asleep with its tablet is still right afterward. */
export function createSteeping(chime: () => void): Steeping {
  let timers: readonly Timer[] = [];
  let last = 0;
  let tookOutAt = Number.NEGATIVE_INFINITY;
  const [now, setNow] = createSignal<{ readonly at: number; readonly timers: readonly Timer[] }>({ at: 0, timers });
  const [ready, setReady] = createSignal<Steeping["ready"]>([]);
  let ticking: ReturnType<typeof setInterval> | undefined;

  function look(): void {
    const at = Date.now();
    const done = timers.filter(({ endsAt }) => endsAt <= at);
    if (done.length > 0) {
      timers = timers.filter(({ endsAt }) => endsAt > at);
      setReady((before) => [...before, ...done]);
      chime();
    }
    setNow({ at, timers });
    if (timers.length === 0) {
      clearInterval(ticking);
      ticking = undefined;
    } else ticking ??= setInterval(look, LOOK_EVERY_MS);
  }
  onCleanup(() => clearInterval(ticking));

  const running = createMemo(() =>
    now().timers.map(({ id, name, seconds, endsAt }) => ({
      id,
      name,
      seconds,
      left: Math.ceil((endsAt - now().at) / 1_000),
    })),
  );

  return {
    get running() {
      return running();
    },
    get ready() {
      return ready();
    },
    start(name, seconds) {
      const timer = { id: ++last, name, seconds, endsAt: Date.now() + seconds * 1_000 };
      timers = [...timers, timer].sort((a, b) => a.endsAt - b.endsAt);
      look();
    },
    takeOut(id) {
      if (Date.now() - tookOutAt < IGNORES_TAPS_MS) return;
      tookOutAt = Date.now();
      timers = timers.filter((timer) => timer.id !== id);
      look();
    },
    seen() {
      setReady([]);
    },
  };
}
