import { Scrolls } from "./Scrolls.tsx";
import { children, Show, type ParentProps } from "solid-js";
import { Icon, type IconName } from "./Icon.tsx";
import { createOverlay } from "./overlay.ts";
import styles from "./Sheet.module.css";

interface Props extends ParentProps {
  readonly title: string;
  readonly onClose: () => void;
  /** For what Ritual says by itself: a yellow sign before the title, and no cross, because its one button closes it. */
  readonly sign?: IconName;
  /** While it can't be closed. */
  readonly isLocked?: boolean;
  /** As wide as the page, for a list with something beside it. */
  readonly isWide?: boolean;
  /** Between the title and the cross, such as a search field. */
  readonly tools?: ParentProps["children"];
  /** The buttons of a form, with the main one last. A list doesn't need any. */
  readonly actions?: ParentProps["children"];
}

/**
 * For choosing from a list, and small forms, over a darkened page. Only a tap opens one, on the tablet or on the machine. The one exception is
 * a notice that comes while nobody does anything, such as that the tank has to be filled before the machine sleeps.
 */
export function Sheet(props: Props) {
  // Reading a prop with elements in it makes them, so it's only read once.
  const actions = children(() => props.actions);
  const overlay = createOverlay(() => props.onClose(), "below");
  return (
    <div
      class={styles.scrim}
      data-wide={props.isWide}
      onClick={(event) => event.target === event.currentTarget && props.onClose()}
    >
      <div class={styles.sheet} role="dialog" aria-modal="true" aria-label={props.title} {...overlay}>
        <header>
          <h2>
            <Show when={props.sign}>{(sign) => <Icon name={sign()} size={26} isFilled />}</Show>
            {props.title}
          </h2>
          <div class={styles.tools}>{props.tools}</div>
          <Show when={!props.isLocked && !props.sign}>
            <button type="button" class={styles.close} aria-label="Close" onClick={() => props.onClose()}>
              <Icon name="close" size={22} />
            </button>
          </Show>
        </header>
        <Scrolls class={styles.body}>{props.children}</Scrolls>
        <Show when={actions()}>
          <footer>{actions()}</footer>
        </Show>
      </div>
    </div>
  );
}

interface RowProps {
  readonly name: string;
  /** One quiet line below it. */
  readonly detail?: string;
  /** Beside the name, such as "Your usual". */
  readonly caption?: string | undefined;
  /** What it looks like, before its name. */
  readonly picture?: ParentProps["children"];
  /** One number, at the right. */
  readonly figure?: string;
  readonly isChosen: boolean;
  readonly onPress: () => void;
}

/** A row with a button beside it, such as Edit. */
export function SheetLine(props: ParentProps) {
  return <div class={styles.line}>{props.children}</div>;
}

/** One of a list in a sheet. */
export function SheetRow(props: RowProps) {
  return (
    <button
      type="button"
      class={styles.row}
      aria-pressed={props.isChosen ? "true" : "false"}
      onClick={() => props.onPress()}
    >
      {props.picture}
      <span class={styles.about}>
        <span>
          <b>{props.name}</b>
          <Show when={props.caption}>{(caption) => <small class={styles.caption}>{caption()}</small>}</Show>
        </span>
        <Show when={props.detail}>{(detail) => <small>{detail()}</small>}</Show>
      </span>
      {props.figure}
    </button>
  );
}
