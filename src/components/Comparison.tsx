import { For, Show } from "solid-js";
import type { CommandResult } from "../station/command.ts";
import { createCommand } from "./command.ts";
import styles from "./Comparison.module.css";
import { Pill } from "./Pill.tsx";
import { Sheet } from "./Sheet.tsx";

export type Side = "ritual" | "other";

/** One thing that's different, in words, such as "29" and "27". */
export interface Difference {
  readonly name: string;
  readonly ritual: string;
  readonly other: string;
}

interface Props {
  /** What was changed, by its own name. */
  readonly title: string;
  /** Only what differs. It shouldn't change while somebody is choosing. */
  readonly differences: readonly Difference[];
  /** Makes both apps have that side's. It closes once that's done. */
  readonly use: (side: Side) => Promise<CommandResult>;
  /** Also for "Not now". Nothing changes then, in either app. */
  readonly onClose: () => void;
}

/**
 * For something that another app changed: Ritual's beside the other app's. One side is chosen as a whole. It never says "yours", because
 * the same person often made both changes.
 */
export function Comparison(props: Props) {
  const using = (side: Side) =>
    createCommand(async () => {
      const result = await props.use(side);
      if (result.type === "done") props.onClose();
      return result;
    });
  const commands = { ritual: using("ritual"), other: using("other") };
  const isBusy = () => commands.ritual.isBusy() || commands.other.isBusy();
  const problem = () => commands.ritual.problem() ?? commands.other.problem();
  /** With one difference, the button can say the value itself. */
  const only = () => (props.differences.length === 1 ? props.differences[0] : undefined);
  return (
    <Sheet
      title={props.title}
      onClose={() => props.onClose()}
      actions={<Pill onPress={() => props.onClose()}>Not now</Pill>}
    >
      <table class={styles.table} data-single={only() !== undefined}>
        <thead>
          <tr>
            <td />
            <th scope="col">Ritual</th>
            <th scope="col">Other app</th>
          </tr>
        </thead>
        <tbody>
          <For each={props.differences}>
            {(difference) => (
              <tr>
                <th scope="row">{difference.name}</th>
                <td class={styles.ritual}>{difference.ritual}</td>
                <td class={styles.other}>{difference.other}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
      <div class={styles.buttons}>
        <Pill isDisabled={isBusy()} onPress={commands.ritual.run}>
          Use {only()?.ritual ?? "Ritual's"}
        </Pill>
        <Pill isMain isDisabled={isBusy()} onPress={commands.other.run}>
          Use {only()?.other ?? "the other app's"}
        </Pill>
        <Show when={problem()} fallback={<p class={styles.after}>Both apps will have the same.</p>}>
          {(text) => (
            <p class={styles.problem} role="alert">
              {text()}
            </p>
          )}
        </Show>
      </div>
    </Sheet>
  );
}
