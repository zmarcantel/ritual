import { Show, type ParentProps } from "solid-js";
import { createOverlay } from "./overlay.ts";
import styles from "./Panel.module.css";
import { Pill } from "./Pill.tsx";
import { useShown } from "./shown.ts";
import type { Setting } from "./Stepper.tsx";

/** In px, as in the style sheet. */
export const PANEL_WIDTH = 292;
/** With what it was below the value, and room for minus, plus and a number, or for wheels. */
export const PANEL_HEIGHT = { number: 186, wheels: 286, wheelsOnly: 232 } as const;
/** How far down the shell something can be. */
export const LOWEST = 732;

/** In px of the shell. */
export interface Place {
  readonly left: number;
  readonly top: number;
}

interface Props extends ParentProps<Setting> {
  readonly place: Place;
  readonly height: keyof typeof PANEL_HEIGHT;
  /** Goes back to what it was. Without it, that's a change like any other. */
  readonly onReset?: (() => void) | undefined;
  readonly onClose: () => void;
}

/** A small panel to change one value in, which is what's inside. It counts at once, and a tap beside it closes it. */
export function Panel(props: Props) {
  const shown = useShown(props);
  const overlay = createOverlay(() => props.onClose(), "above");
  let title!: HTMLHeadingElement;
  function reset(): void {
    if (props.onReset) props.onReset();
    else props.onChange(props.was ?? props.value);
    // Its button goes, and the focus with it. Then Escape wouldn't close the panel.
    title.parentElement?.focus();
  }
  const isChanged = () => props.was !== undefined && props.was !== props.value;
  return (
    <div class={styles.scrim} onClick={(event) => event.target === event.currentTarget && props.onClose()}>
      <div
        class={styles.panel}
        style={{
          left: `${props.place.left}px`,
          top: `${props.place.top}px`,
          height: `${PANEL_HEIGHT[props.height]}px`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
        {...overlay}
      >
        <h2 ref={title}>{props.label}</h2>
        {props.children}
        <Show when={props.height !== "wheelsOnly"}>
          <div class={styles.was}>
            <Show when={isChanged()} fallback="As saved">
              <span>Was {shown.written(props.was ?? 0)}</span>
              <Pill onPress={reset}>Reset</Pill>
            </Show>
          </div>
        </Show>
      </div>
    </div>
  );
}
