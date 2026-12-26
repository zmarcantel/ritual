import { createSignal, Show, type ParentProps } from "solid-js";
import type { CommandResult } from "../station/command.ts";

interface Props extends ParentProps {
  /** What to do when it's pressed. */
  readonly command: () => Promise<CommandResult>;
  /** Whether it can be pressed again before it's done, as Stop must be. */
  readonly canRepeat?: boolean;
}

/** A button for a command, which always says when that didn't work. */
export function CommandButton(props: Props) {
  const [isBusy, setIsBusy] = createSignal(false);
  const [problem, setProblem] = createSignal<string>();
  let lastPress = 0;

  async function press(): Promise<void> {
    const thisPress = ++lastPress;
    setIsBusy(true);
    setProblem(undefined);
    let result: CommandResult;
    try {
      result = await props.command();
    } catch (error) {
      // A mistake of ours. Whoever pressed it still has to know that it may not have worked.
      console.error("A command failed:", error);
      result = { type: "unconfirmed" };
    }
    if (result.type === "refused") console.error("Decaid refused:", result.reason);
    // Only the last one counts.
    if (thisPress !== lastPress) return;
    setIsBusy(false);
    setProblem(describe(result));
  }

  return (
    <span class="command">
      <button
        type="button"
        disabled={isBusy() && !props.canRepeat}
        aria-busy={isBusy() ? "true" : "false"}
        onClick={() => void press()}
      >
        {props.children}
      </button>
      <Show when={problem()}>{(text) => <span role="alert">{text()}</span>}</Show>
    </span>
  );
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
