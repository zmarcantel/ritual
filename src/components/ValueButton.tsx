import { createSignal, Show, type ParentProps } from "solid-js";
import { LOWEST, Panel, PANEL_HEIGHT, PANEL_WIDTH, type Place } from "./Panel.tsx";
import { useShown } from "./shown.ts";
import { Stepper, type Setting } from "./Stepper.tsx";
import { Typable } from "./Typable.tsx";
import { UnsavedDot } from "./UnsavedDot.tsx";
import styles from "./ValueButton.module.css";
import { Wheels } from "./Wheels.tsx";

interface Props extends Setting {
  /** On the button, where there's no room for all of it: "Temp". */
  readonly shortName?: string;
  /** After the value, and quieter, such as the ratio. */
  readonly note?: string | undefined;
  /** Goes back to what it was. Without it, that's a change like any other. */
  readonly onReset?: (() => void) | undefined;
}

const GAP = 10;

/** Below the button and level with its left side, unless there's no room there. */
function placeFor(button: HTMLElement, height: number): Place {
  const row = button.parentElement ?? button;
  const right = row.offsetLeft + row.offsetWidth - PANEL_WIDTH;
  const below = button.offsetTop + button.offsetHeight + GAP;
  return {
    left: Math.max(row.offsetLeft, Math.min(button.offsetLeft, right)),
    top: below + height > LOWEST ? button.offsetTop - GAP - height : below,
  };
}

/** A value on a button. A tap opens a small panel beside it, to change it. So a page can show many without a minus and a plus for each. */
export function ValueButton(props: Props) {
  let button!: HTMLButtonElement;
  const shown = useShown(props);
  const [place, setPlace] = createSignal<Place>();
  const isUnsaved = () => props.isUnsaved === true;
  /** A few seconds more are a tap, and many are a turn. */
  const isTime = () => props.kind === "s";
  const height = () => (isTime() ? "wheels" : "number");
  return (
    <>
      <button
        type="button"
        class={styles.button}
        ref={button}
        data-open={place() !== undefined}
        aria-haspopup="dialog"
        aria-label={`${props.label}: ${shown.written(props.value)}. Change`}
        onClick={() => setPlace((now) => (now ? undefined : placeFor(button, PANEL_HEIGHT[height()])))}
      >
        <span>{props.shortName ?? props.label}</span>
        <b>{shown.written(props.value)}</b>
        <Show when={props.note}>{(note) => <span>{note()}</span>}</Show>
        <Show when={isUnsaved()}>
          <UnsavedDot />
        </Show>
      </button>
      <Show when={place()}>
        {(at) => (
          <Panel {...props} place={at()} height={height()} onClose={() => setPlace(undefined)}>
            <Stepper
              label={props.label}
              value={props.value}
              kind={props.kind}
              range={props.range}
              was={props.was}
              onChange={(value) => props.onChange(value)}
            >
              <span class={styles.value}>
                <Show
                  when={isTime()}
                  fallback={
                    <Typable label={props.label} value={shown.value} range={shown.range} size={40} onChange={shown.set}>
                      <b>{shown.written(props.value)}</b>
                    </Typable>
                  }
                >
                  <Wheels
                    kind="seconds"
                    label={props.label}
                    value={props.value}
                    range={props.range}
                    onChange={(value) => props.onChange(value)}
                  />
                </Show>
              </span>
            </Stepper>
          </Panel>
        )}
      </Show>
    </>
  );
}

/** Several of them beside each other. A panel stays between the row's ends. */
export function ValueRow(props: ParentProps) {
  return <div class={styles.row}>{props.children}</div>;
}
