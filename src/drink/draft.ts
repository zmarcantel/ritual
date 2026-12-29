import { createSignal } from "solid-js";
import { describeResult } from "../components/command.ts";
import type { CommandResult } from "../station/command.ts";
import { createLimited } from "../station/limited.ts";

/** What's being changed of something that Decaid has. It shows at once, and Decaid follows. */
export interface Draft<T extends object> {
  /** For what's shown. */
  readonly shown: Partial<T>;
  /** The same, but up to date at once, for what the code decides by. Solid applies a change a moment later. */
  readonly latest: Partial<T>;
  change(changes: Partial<T>): void;
  /** Why a change didn't get to Decaid. It's undone then, and shows what Decaid really has. */
  readonly problem: string | undefined;
}

export function createDraft<T extends object>(tell: (changes: Partial<T>) => Promise<CommandResult>): Draft<T> {
  let latest: Partial<T> = {};
  // Solid would take a function for a way to work out the value, so it needs to be told that this isn't one.
  const [shown, setShown] = createSignal<{ readonly changes: Partial<T> }>({ changes: {} });
  const [problem, setProblem] = createSignal<string>();

  function show(next: Partial<T>): void {
    latest = next;
    setShown({ changes: next });
  }

  const sendSoon = createLimited(() => (Object.keys(latest).length > 0 ? send(latest) : undefined));
  async function send(sent: Partial<T>): Promise<void> {
    const result = await tell(sent);
    // Either Decaid has it now, or it won't. What was changed meanwhile still has to go.
    const isNew = ([field, value]: [string, unknown]) => sent[field as keyof T] !== value;
    show(Object.fromEntries(Object.entries(latest).filter(isNew)) as Partial<T>);
    if (result.type !== "done") setProblem(describeResult(result));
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
