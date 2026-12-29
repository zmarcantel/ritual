import { onCleanup, Show } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import type { Adjusted } from "../drink/adjusted.ts";
import type { Tone } from "../theme/tone.ts";
import styles from "./SaveAdjusted.module.css";

interface Props<T extends object> {
  readonly of: Adjusted<T>;
  /** Where it's saved, if there's more than one: "Green Tea". */
  readonly to?: string;
  /** Of the dials that it saves, so that it's noticed when it comes, and isn't taken for one of the buttons that are always there. */
  readonly tone: Tone;
}

/** At the right of the next thing to do. */
export function SaveAdjusted<T extends object>(props: Props<T>) {
  onCleanup(() => props.of.keepSaved());
  return (
    <Show
      when={props.of.isChanged}
      fallback={
        <Show when={props.of.undo}>
          <span class={styles.saved} role="status">
            <Icon name="check" size={20} />
            Saved
          </span>
        </Show>
      }
    >
      <Pill tone={props.tone} onPress={() => props.of.save()}>
        {props.to ? `Save to ${props.to}` : "Save"}
      </Pill>
    </Show>
  );
}

/** In the other corner, so that a double tap on Save can't hit it. */
export function UndoAdjusted<T extends object>(props: Pick<Props<T>, "of">) {
  return <Show when={props.of.undo}>{(undo) => <Pill onPress={() => undo()()}>Undo</Pill>}</Show>;
}
