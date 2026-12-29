import { Show, type ParentProps } from "solid-js";
import styles from "./Dial.module.css";
import { Figure } from "./Figure.tsx";
import { settledNumber, written } from "./quantity.ts";
import { partOf, stepped, valueAt } from "./range.ts";
import { partToward, pointAt } from "./ring-shape.ts";
import { Ring } from "./Ring.tsx";
import { Stepper, type Setting } from "./Stepper.tsx";
import { Typable } from "./Typable.tsx";
import { UnsavedDot } from "./UnsavedDot.tsx";

interface FaceProps extends Setting {
  readonly size: number;
  /** How much longer than the value it goes on, such as extra steam time. */
  readonly extra?: number | undefined;
  /** Where the usual value is, when this one is different for a reason. */
  readonly usual?: number | undefined;
  /** How far it's filled, when that isn't the value but something on its way there, such as the milk in the pitcher. */
  readonly filledTo?: number | undefined;
}

interface Props extends FaceProps {
  /** What to call it on screen, if that's more than its label, such as "Yield, 1:2". */
  readonly title?: string;
  /** Where minus and plus are. */
  readonly steps?: "below" | "beside";
}

/** Keys that change it, and by how many steps. */
const KEYS: Readonly<Record<string, number>> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
  PageUp: 10,
  PageDown: -10,
};
/** Further than this at once is the handle slipping over the opening, from one end to the other. */
const LARGEST_MOVE = 0.5;

/** Only the ring and its handle. What's in the middle is the value, unless there's something else to say. */
export function DialFace(props: ParentProps<FaceProps>) {
  let ring!: HTMLDivElement;
  let isHeld = false;

  const part = () => partOf(props.range, props.value);
  const handle = () => pointAt(props.size, part());
  const set = (value: number) => {
    if (value !== props.value) props.onChange(value);
  };

  function drag(event: PointerEvent): void {
    if (!isHeld) return;
    const { left, top, width, height } = ring.getBoundingClientRect();
    // Only the direction counts, so it doesn't matter that the page may be scaled.
    const next = partToward({ x: event.clientX - left - width / 2, y: event.clientY - top - height / 2 });
    if (Math.abs(next - part()) <= LARGEST_MOVE) set(valueAt(props.range, next));
  }

  function press(event: KeyboardEvent): void {
    const steps = KEYS[event.key];
    const end = event.key === "Home" ? props.range.min : event.key === "End" ? props.range.max : undefined;
    if (steps === undefined && end === undefined) return;
    event.preventDefault();
    set(end ?? stepped(props.range, props.value, steps ?? 0));
  }

  return (
    <div class={styles.ring} ref={ring}>
      <Ring
        size={props.size}
        part={props.filledTo === undefined ? part() : partOf(props.range, props.filledTo)}
        extraTo={props.extra === undefined ? undefined : partOf(props.range, props.value + props.extra)}
        markAt={props.usual === undefined ? undefined : partOf(props.range, props.usual)}
      >
        {props.children ?? (
          <Typable {...props} size={numberSize(props.size, props.value)}>
            <Figure
              number={props.write?.(props.value) ?? settledNumber(props.value)}
              unit={props.unit}
              size={numberSize(props.size, props.value)}
            />
          </Typable>
        )}
      </Ring>
      <div
        class={styles.handle}
        role="slider"
        tabindex="0"
        aria-label={props.label}
        aria-valuemin={props.range.min}
        aria-valuemax={props.range.max}
        aria-valuenow={props.value}
        aria-valuetext={props.write?.(props.value) ?? written(props)}
        style={{ left: `${handle().x}px`, top: `${handle().y}px` }}
        onPointerDown={(event) => {
          isHeld = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={drag}
        onPointerUp={() => (isHeld = false)}
        onPointerCancel={() => (isHeld = false)}
        onKeyDown={press}
      />
    </div>
  );
}

/** A ring that can be set, by its handle, or with minus and plus. */
export function Dial(props: Props) {
  const face = () => <DialFace {...props} />;
  return (
    <div class={styles.dial}>
      <div class={styles.title}>
        {props.title ?? props.label}
        <Show when={props.isUnsaved}>
          <UnsavedDot />
        </Show>
      </div>
      <Show
        when={props.steps === "beside"}
        fallback={
          <>
            {face()}
            <Stepper {...props} />
          </>
        }
      >
        <Stepper {...props}>{face()}</Stepper>
      </Show>
    </div>
  );
}

/** A number with a decimal and two digits before it is too wide for the ring at its usual size. */
const numberSize = (ring: number, value: number) => ring * (settledNumber(value).length > 3 ? 0.22 : 0.27);
