import { Show, type ParentProps } from "solid-js";
import type { CommandResult } from "../station/command.ts";
import { createCommand } from "./command.ts";

interface Props extends ParentProps {
  /** What to do when it's pressed. */
  readonly command: () => Promise<CommandResult>;
  /** Whether it can be pressed again before it's done, as Stop must be. */
  readonly canRepeat?: boolean;
}

/** A button for a command, which always says when that didn't work. */
export function CommandButton(props: Props) {
  const command = createCommand(() => props.command());
  return (
    <span class="command">
      <button
        type="button"
        disabled={command.isBusy() && !props.canRepeat}
        aria-busy={command.isBusy() ? "true" : "false"}
        onClick={command.run}
      >
        {props.children}
      </button>
      <Show when={command.problem()}>{(text) => <span role="alert">{text()}</span>}</Show>
    </span>
  );
}
