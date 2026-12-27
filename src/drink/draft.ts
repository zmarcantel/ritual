import { createSignal } from "solid-js";
import { describeResult } from "../components/command.ts";
import type { CommandResult } from "../station/command.ts";

/** Changing a value goes through many others on the way. Decaid gets the one that's still there after this long. */
export const SEND_AFTER_MS = 300;

/** What's being changed of something that Decaid has. It shows at once, and Decaid hears of it a moment later. */
export interface Draft<T extends object> {
  /** For what's shown. */
  readonly shown: Partial<T>;
  /** The same, but up to date at once, for what the code decides by. Solid applies a change a moment later. */
  readonly latest: Partial<T>;
  change(changes: Partial<T>): void;
  /** Why a change didn't get to Decaid. It's undone then. */
  readonly problem: string | undefined;
}

export function createDraft<T extends object>(tell: (changes: Partial<T>) => Promise<CommandResult>): Draft<T> {
  let latest: Partial<T> = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isSending = false;
  // Solid would take a function for a way to work out the value, so it needs to be told that this isn't one.
  const [shown, setShown] = createSignal<{ readonly changes: Partial<T> }>({ changes: {} });
  const [problem, setProblem] = createSignal<string>();

  function show(next: Partial<T>): void {
    latest = next;
    setShown({ changes: next });
  }

  function sendSoon(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void send(), SEND_AFTER_MS);
  }

  async function send(): Promise<void> {
    // One at a time, so that an older one can't come last.
    if (isSending) return;
    isSending = true;
    const sent = latest;
    const result = await tell(sent);
    isSending = false;
    if (result.type !== "done") {
      setProblem(describeResult(result));
      return show({});
    }
    // What was changed while it was on its way still has to go.
    const isNew = ([field, value]: [string, unknown]) => sent[field as keyof T] !== value;
    show(Object.fromEntries(Object.entries(latest).filter(isNew)) as Partial<T>);
    if (Object.keys(latest).length > 0) sendSoon();
  }

  return {
    get shown() {
      return shown().changes;
    },
    get latest() {
      return latest;
    },
    change(changes) {
      show({ ...latest, ...changes });
      setProblem(undefined);
      sendSoon();
    },
    get problem() {
      return problem();
    },
  };
}
