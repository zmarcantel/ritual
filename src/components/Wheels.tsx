import { createEffect, createMemo, For, onCleanup, Show, untrack } from "solid-js";
import { isStill } from "../theme/motion.ts";
import { is12Hour } from "./hour-cycle.ts";
import type { Range } from "./range.ts";
import { wheelsFor, type WheelKind, type WheelPart } from "./wheel-parts.ts";
import styles from "./Wheels.module.css";

/** How tall one item is, in px, as in the style sheet. */
const ITEM = 56;
/** Without a scroll for this long, a wheel has come to rest. A browser reports one with every frame. */
const AT_REST_MS = 150;
/** What the items beside the middle one lose. The style sheet has the same for those further away. */
const FADES = 0.62;
const SHRINKS = 0.32;

/** Keys that turn it, and by how many. */
const KEYS: Readonly<Record<string, number>> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };

interface Props {
  readonly kind: WheelKind;
  /** What they're for, for a screen reader: "Steep". */
  readonly label: string;
  readonly value: number;
  readonly range: Range;
  /** At once, also while a wheel still turns. */
  readonly onChange: (value: number) => void;
}

/** Wheels to turn to a time, instead of typing it. */
export function Wheels(props: Props) {
  // A range can be a new object each time, and then there would be new wheels while one turns.
  const min = createMemo(() => props.range.min);
  const max = createMemo(() => props.range.max);
  const wheels = createMemo(() => wheelsFor(props.kind, { min: min(), max: max() }, is12Hour()));
  return (
    <div class={styles.wheels} role="group" aria-label={props.label}>
      <For each={wheels()}>
        {(part) => (
          <>
            <Wheel
              part={part}
              value={props.value}
              onTurn={(value) => {
                const allowed = Math.min(max(), Math.max(min(), value));
                if (allowed !== props.value) props.onChange(allowed);
              }}
            />
            <Show when={part.unit}>{(unit) => <span class={styles.unit}>{unit()}</span>}</Show>
          </>
        )}
      </For>
    </div>
  );
}

interface WheelProps {
  readonly part: WheelPart;
  readonly value: number;
  readonly onTurn: (value: number) => void;
}

/** It's a list that scrolls and snaps, so it turns as everything else on the tablet does. */
function Wheel(props: WheelProps) {
  let element!: HTMLDivElement;
  /** Where Ritual is turning it to. What it passes on the way isn't chosen. */
  let heading: number | undefined;
  let resting: ReturnType<typeof setTimeout> | undefined;
  /** The items that don't look as in the style sheet. */
  let near: readonly HTMLElement[] = [];

  const at = createMemo(() => props.part.of(props.value));
  const last = () => props.part.items.length - 1;
  const here = () => Math.min(last(), Math.max(0, Math.round(element.scrollTop / ITEM)));
  const turnTo = (index: number) => props.onTurn(props.part.to(props.value, Math.min(last(), Math.max(0, index))));

  function go(index: number): void {
    heading = index;
    element.scrollTo({ top: index * ITEM, behavior: isStill() ? "auto" : "smooth" });
  }

  /** A tap or a key: the wheel follows, also if a finger has just let go of it. */
  function press(index: number): void {
    heading = index;
    turnTo(index);
  }

  function look(): void {
    for (const item of near) item.removeAttribute("style");
    const middle = element.scrollTop / ITEM;
    const first = Math.max(0, Math.floor(middle) - 1);
    near = [...element.children].slice(first, first + 4) as HTMLElement[];
    near.forEach((item, index) => {
      const far = Math.min(1, Math.abs(first + index - middle));
      item.style.opacity = String(1 - FADES * far);
      item.style.transform = `scale(${1 - SHRINKS * far})`;
    });
  }

  function rest(): void {
    resting = undefined;
    heading = undefined;
    // It can have been turned to something that isn't allowed, such as 15:30 of 15:00.
    untrack(() => here() !== at() && go(at()));
  }

  createEffect(at, (now, before) => {
    if (before === undefined) {
      heading = now;
      element.scrollTop = now * ITEM;
      look();
      return;
    }
    // While a finger turns it, the value follows the wheel, and not the other way around.
    const isTurned = resting !== undefined && heading === undefined;
    if (!isTurned && here() !== now) go(now);
  });
  onCleanup(() => clearTimeout(resting));

  return (
    <div
      class={styles.wheel}
      data-words={Number.isNaN(Number(props.part.items[0]))}
      ref={element}
      role="spinbutton"
      tabindex="0"
      aria-label={props.part.label}
      aria-valuemin={0}
      aria-valuemax={last()}
      aria-valuenow={at()}
      aria-valuetext={props.part.items[at()]}
      onPointerDown={() => (heading = undefined)}
      onWheel={() => (heading = undefined)}
      onScroll={() => {
        look();
        clearTimeout(resting);
        resting = setTimeout(rest, AT_REST_MS);
        if (heading === undefined && here() !== at()) turnTo(here());
      }}
      onKeyDown={(event) => {
        const steps = KEYS[event.key];
        const end = event.key === "Home" ? 0 : event.key === "End" ? last() : undefined;
        if (steps === undefined && end === undefined) return;
        event.preventDefault();
        press(end ?? at() + (steps ?? 0));
      }}
    >
      <For each={props.part.items}>
        {(item, index) => (
          <div class={styles.item} aria-hidden="true" onClick={() => press(index())}>
            {item}
          </div>
        )}
      </For>
    </div>
  );
}
