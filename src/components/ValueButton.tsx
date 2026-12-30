import { createSignal, Show, type ParentProps } from "solid-js";
import { createOverlay } from "./overlay.ts";
import { Pill } from "./Pill.tsx";
import { useShown } from "./shown.ts";
import { Stepper, type Setting } from "./Stepper.tsx";
import { Typable } from "./Typable.tsx";
import { UnsavedDot } from "./UnsavedDot.tsx";
import styles from "./ValueButton.module.css";

interface Props extends Setting {
  /** On the button, where there's no room for all of it: "Temp". */
  readonly shortName?: string;
  /** After the value, and quieter, such as the ratio. */
  readonly note?: string | undefined;
  /** Goes back to what it was. Without it, that's a change like any other. */
  readonly onReset?: () => void;
}

/** In px, as in the style sheet. */
const PANEL = { width: 292, height: 186 };
const GAP = 10;
/** How tall the shell is, and what's kept free at its bottom. */
const LOWEST = 732;

interface Place {
  readonly left: number;
  readonly top: number;
}

/** Below the button and level with its left side, unless there's no room there. */
function placeFor(button: HTMLElement): Place {
  const row = button.parentElement ?? button;
  const right = row.offsetLeft + row.offsetWidth - PANEL.width;
  const below = button.offsetTop + button.offsetHeight + GAP;
  return {
    left: Math.max(row.offsetLeft, Math.min(button.offsetLeft, right)),
    top: below + PANEL.height > LOWEST ? button.offsetTop - GAP - PANEL.height : below,
  };
}

/** A value on a button. A tap opens a small panel beside it, to change it. So a page can show many without a minus and a plus for each. */
export function ValueButton(props: Props) {
  let button!: HTMLButtonElement;
  const shown = useShown(props);
  const [place, setPlace] = createSignal<Place>();
  const isUnsaved = () => props.isUnsaved === true;
  return (
    <>
      <button
        type="button"
        class={styles.button}
        ref={button}
        data-open={place() !== undefined}
        aria-haspopup="dialog"
        aria-label={`${props.label}: ${shown.written(props.value)}. Change`}
        onClick={() => setPlace((now) => (now ? undefined : placeFor(button)))}
      >
        <span>{props.shortName ?? props.label}</span>
        <b>{shown.written(props.value)}</b>
        <Show when={props.note}>{(note) => <span>{note()}</span>}</Show>
        <Show when={isUnsaved()}>
          <UnsavedDot />
        </Show>
      </button>
      <Show when={place()}>{(at) => <Panel {...props} place={at()} onClose={() => setPlace(undefined)} />}</Show>
    </>
  );
}

function Panel(props: Props & { readonly place: Place; readonly onClose: () => void }) {
  const shown = useShown(props);
  const overlay = createOverlay(() => props.onClose(), "above");
  const isChanged = () => props.was !== undefined && props.was !== props.value;
  return (
    <div class={styles.scrim} onClick={(event) => event.target === event.currentTarget && props.onClose()}>
      <div
        class={styles.panel}
        style={{ left: `${props.place.left}px`, top: `${props.place.top}px` }}
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
        {...overlay}
      >
        <h2>{props.label}</h2>
        <Stepper
          label={props.label}
          value={props.value}
          kind={props.kind}
          range={props.range}
          was={props.was}
          onChange={(value) => props.onChange(value)}
        >
          <span class={styles.value}>
            <Typable
              label={props.label}
              typedAs={props.typedAs}
              value={shown.value}
              range={shown.range}
              size={40}
              onChange={shown.set}
            >
              <b>{shown.written(props.value)}</b>
            </Typable>
          </span>
        </Stepper>
        <div class={styles.was}>
          <Show when={isChanged()} fallback="As saved">
            <span>Was {shown.written(props.was ?? 0)}</span>
            <Pill onPress={() => (props.onReset ? props.onReset() : props.onChange(props.was ?? props.value))}>
              Reset
            </Pill>
          </Show>
        </div>
      </div>
    </div>
  );
}

/** Several of them beside each other. A panel stays between the row's ends. */
export function ValueRow(props: ParentProps) {
  return <div class={styles.row}>{props.children}</div>;
}
