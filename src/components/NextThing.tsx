// The one thing to do next, at the bottom of the page, in the middle. It's always one of these.

import { Show, type ParentProps } from "solid-js";
import type { CommandResult } from "../station/command.ts";
import type { Operation } from "../station/machine-state.ts";
import { toned, type Tone } from "../theme/tone.ts";
import { createCommand } from "./command.ts";
import { Icon, type IconName } from "./Icon.tsx";
import styles from "./NextThing.module.css";

interface MainButtonProps extends ParentProps {
  readonly onPress: () => void;
  /** For a second choice beside the main one, and for Done. */
  readonly isQuiet?: boolean;
  /** It adds one more to a list. It's green, so that it's found at once, but isn't taken for the main one beside it. */
  readonly isAdding?: boolean;
  /** When it goes to something of another kind, such as Milk. */
  readonly tone?: Tone;
  /** It goes to the next step or page, so it has an arrow. */
  readonly goesOn?: boolean;
  /** It starts the machine, or says that something is done, by hands that are busy. It's where Stop is, and as wide. */
  readonly isWide?: boolean;
  readonly icon?: IconName;
  /** In how many seconds this happens by itself, so that nobody is surprised by another page. */
  readonly secondsLeft?: number | undefined;
}

/** When the next thing happens on the tablet. */
export function MainButton(props: MainButtonProps) {
  return (
    <button
      type="button"
      class={styles.main}
      style={props.tone && toned(props.tone)}
      data-quiet={props.isQuiet}
      data-adding={props.isAdding}
      data-wide={props.isWide}
      onClick={() => props.onPress()}
    >
      <Show when={props.isAdding}>
        <Icon name="add" size={22} />
      </Show>
      <Show when={props.icon}>{(icon) => <Icon name={icon()} size={26} />}</Show>
      <span class={styles.label}>{props.children}</span>
      <Show when={props.secondsLeft !== undefined}>
        {/* Not a part of its name, or a screen reader would say another one every second. */}
        <span class={styles.left} aria-hidden="true">
          <Icon name="clock" size={24} />
          <span>{props.secondsLeft}s</span>
        </span>
      </Show>
      <Show when={props.goesOn}>
        <Icon name="next" size={22} />
      </Show>
    </button>
  );
}

/** What the group head's buttons are called, and look like. */
const AT_GROUP_HEAD: Readonly<Record<Operation, { readonly name: string; readonly icon: IconName }>> = {
  espresso: { name: "Espresso", icon: "brew" },
  steam: { name: "Steam", icon: "steam" },
  hotWater: { name: "Hot Water", icon: "water" },
  flush: { name: "Flush", icon: "clean" },
};

/** When the next thing happens at the machine. It mustn't look like a button, because it isn't one. */
export function TapPrompt(props: { readonly what: Operation }) {
  return (
    <p class={[styles.line, styles.tap]}>
      <TapWords {...props} />
    </p>
  );
}

/** The same as words, for a page that has them in its headline. */
export function TapWords(props: { readonly what: Operation }) {
  return (
    <>
      Tap
      <span class={styles.toned}>
        <Icon name={AT_GROUP_HEAD[props.what].icon} size={26} />
      </span>
      {AT_GROUP_HEAD[props.what].name} <span class={styles.where}>on the group head</span>
    </>
  );
}

/** Why it can't start. What can be done about it, such as Reconnect, goes in `action`. */
export function InTheWay(props: ParentProps<{ readonly action?: ParentProps["children"] }>) {
  return (
    <p class={styles.line} data-blocked>
      <Icon name="warning" size={30} />
      <span>{props.children}</span>
      {props.action}
    </p>
  );
}

/** `later` while there's nothing to stop yet, and `purge` for the second one, that cleans the steam wand. */
export type StopLook = "now" | "later" | "purge";

/**
 * While the machine runs. It acts as soon as it's touched, because every tenth of a second is coffee in the cup, and it can
 * be pressed again at once if that didn't help.
 */
export function StopButton(props: { readonly command: () => Promise<CommandResult>; readonly look?: StopLook }) {
  const command = createCommand(() => props.command());
  return (
    <div class={styles.stopping}>
      <Show when={command.problem()}>
        {(text) => (
          <span role="alert" class={styles.problem}>
            {text()}
          </span>
        )}
      </Show>
      <button
        type="button"
        class={styles.stop}
        data-look={props.look}
        aria-busy={command.isBusy() ? "true" : "false"}
        onPointerDown={(event) => event.button === 0 && command.run()}
        // From a keyboard or a screen reader. A finger has already stopped it.
        onClick={(event) => event.detail === 0 && command.run()}
      >
        {props.look === "purge" ? "Stop to purge" : "Stop"}
      </button>
    </div>
  );
}
