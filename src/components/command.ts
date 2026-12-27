import { createSignal } from "solid-js";
import type { CommandResult } from "../station/command.ts";

export interface Command {
  readonly isBusy: () => boolean;
  /** What went wrong the last time, in words for whoever pressed it. */
  readonly problem: () => string | undefined;
  readonly run: () => void;
}

/**
 * Runs a command when asked, and knows whether it's busy and what went wrong. For anything that's pressed. A command that
 * can end in more ways than most needs a `describe` that knows them.
 */
export function createCommand(command: () => Promise<CommandResult>): Command;
export function createCommand<Result extends { readonly type: string }>(
  command: () => Promise<Result>,
  describe: (result: Result | CommandResult) => string | undefined,
): Command;
export function createCommand(
  command: () => Promise<CommandResult>,
  describe: (result: CommandResult) => string | undefined = describeResult,
): Command {
  const [isBusy, setIsBusy] = createSignal(false);
  const [problem, setProblem] = createSignal<string>();
  let lastRun = 0;

  async function run(): Promise<void> {
    const thisRun = ++lastRun;
    setIsBusy(true);
    setProblem(undefined);
    let result: CommandResult;
    try {
      result = await command();
    } catch (error) {
      // A mistake of ours. Whoever pressed it still has to know that it may not have worked.
      console.error("A command failed:", error);
      result = { type: "unconfirmed" };
    }
    if (result.type === "refused") console.error("Decaid refused:", result.reason);
    // Only the last one counts.
    if (thisRun !== lastRun) return;
    setIsBusy(false);
    setProblem(describe(result));
  }

  return { isBusy, problem, run: () => void run() };
}

export function describeResult(result: CommandResult): string | undefined {
  switch (result.type) {
    case "done":
      return undefined;
    case "refused":
      return "Decaid didn't allow it.";
    case "unreachable":
      return "No answer from Decaid. It may still have worked.";
    case "unconfirmed":
      return "It doesn't seem to have worked.";
  }
}
