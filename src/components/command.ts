import { createSignal } from "solid-js";
import type { CommandResult } from "../station/command.ts";

/** Runs a command when asked, and knows whether it's busy and what went wrong. For anything that's pressed. */
export function createCommand(command: () => Promise<CommandResult>) {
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

function describe(result: CommandResult): string | undefined {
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
