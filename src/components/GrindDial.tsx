import { createEffect, createMemo, For, onCleanup, Show, untrack, type ParentProps } from "solid-js";
import { grindOf } from "../station/grind-of.ts";
import { isStill } from "../theme/motion.ts";
import styles from "./GrindDial.module.css";
import { goesOnBy, held, marksFor, NOTCH, notchesFor, placeOf } from "./grind-scale.ts";
import { Pill } from "./Pill.tsx";
import { within, type Range } from "./range.ts";
import { createTyping } from "./typing.ts";
import { UnsavedDot } from "./UnsavedDot.tsx";

interface Props extends ParentProps {
  /** `undefined` if nobody has said yet. Not every grinder counts in plain numbers. */
  readonly value: string | undefined;
  /** One notch is one step of it. */
  readonly range: Range;
  /** What it was, if it's been changed. */
  readonly was?: string | undefined;
  readonly width: number;
  readonly onChange: (value: string) => void;
}

const LONGEST = 8;
/** Less than this is a tap, in px. */
const TAP = 6;
const LONGEST_TAP_MS = 500;
/** So near the mark, a tap has no side. */
const MIDDLE = 24;
/** How far back a push is measured. */
const PUSH_MS = 90;
/** How fast it glides, as a part of what's left in a second. */
const PACE = { tap: 16, change: 11, letGo: 14, push: 6 } as const;
const OUT_OF_SIGHT = "translate3d(-2000px, 0, 0)";
const KEYS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
  PageUp: 10,
  PageDown: -10,
};

interface Hand {
  readonly id: number;
  /** Where it touched, or where it began to drag. */
  x: number;
  readonly since: number;
  /** Where the scale stood. */
  readonly from: number;
  isDragging: boolean;
  /** Where it would be without the notches holding it. */
  at: number;
  readonly trail: { readonly at: number; readonly when: number }[];
}

/** A grinder that says 2.4 in German has "2,4" on its keyboard. */
const numberIn = (text: string | undefined) => Number.parseFloat((text ?? "").replace(",", ".")) || 0;

/** 2.4 / 0.1 isn't quite 24 on a computer. */
const inNotches = (value: number, step: number) => Number((value / step).toFixed(6));

/**
 * How the grinder is set: the number, which can be typed, and below it a scale like the grinder's own that turns under a mark. A tap at
 * either side turns it by one notch. Drawing it goes past Solid, because all of it moves with every frame.
 */
export function GrindDial(props: ParentProps<Props>) {
  let scale!: HTMLDivElement;
  let before!: HTMLSpanElement;
  const notches: HTMLElement[] = [];
  const labels: HTMLElement[] = [];
  const step = () => props.range.step;
  /** In notches. It can be between two, if somebody typed that. */
  const target = () => inNotches(numberIn(props.value), step());
  const isChanged = () => props.was !== undefined && props.was !== props.value;
  const count = createMemo(() => notchesFor(props.width));
  const lowest = () => untrack(() => props.range.min / step());
  const highest = () => untrack(() => props.range.max / step());
  /** Where the scale stands now. */
  let at = untrack(target);
  let hand: Hand | undefined;
  let request: number | undefined;

  function draw(): void {
    const { width, size, was, marks, all } = untrack(() => ({
      width: props.width,
      size: step(),
      was: isChanged() ? inNotches(numberIn(props.was), step()) : undefined,
      marks: marksFor(step()),
      all: count(),
    }));
    const first = Math.round(at) - Math.floor(all / 2);
    // One that leaves at one end comes back at the other.
    for (let index = 0; index < all; index++) {
      const notch = first + index;
      const place = ((notch % all) + all) % all;
      const line = notches[place];
      const label = labels[place];
      if (!line || !label) continue;
      const there = notch >= lowest() && notch <= highest() ? placeOf(notch - at, width) : undefined;
      const isLong = notch % marks.long === 0;
      line.style.transform = there ? `translate3d(${there.x.toFixed(2)}px, 0, 0)` : OUT_OF_SIGHT;
      line.dataset["mark"] = isLong
        ? "long"
        : marks.middle !== undefined && notch % marks.middle === 0
          ? "middle"
          : "short";
      const text = isLong ? textOf(notch * size) : "";
      if (label.textContent !== text) label.textContent = text;
      if (isLong) label.style.transform = `scaleX(${(there?.label ?? 0).toFixed(3)})`;
    }
    const old = was === undefined ? undefined : placeOf(was - at, width);
    before.style.transform = old ? `translate3d(${old.x.toFixed(2)}px, 0, 0)` : OUT_OF_SIGHT;
  }

  const stop = () => {
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
  };
  onCleanup(stop);

  function glide(to: number, pace: number): void {
    stop();
    if (isStill() || at === to) {
      at = to;
      return draw();
    }
    let last: number | undefined;
    const show = (now: number) => {
      const seconds = Math.min(0.05, (now - (last ?? now)) / 1000);
      last = now;
      at += (to - at) * (1 - Math.exp(-seconds * pace));
      if (Math.abs(to - at) < 0.004) at = to;
      draw();
      request = at === to ? undefined : requestAnimationFrame(show);
    };
    request = requestAnimationFrame(show);
  }

  const textOf = (value: number) => untrack(() => String(within(props.range, value)));
  /** Only a new one is said. */
  function say(notch: number): number {
    const next = untrack(() => within(props.range, notch * step()));
    if (untrack(() => props.value === undefined || next !== numberIn(props.value))) props.onChange(String(next));
    return inNotches(next, untrack(step));
  }

  createEffect(
    () => ({ to: target(), size: step(), width: props.width, was: props.was, count: count() }),
    ({ to, size }, earlier) => {
      if (hand?.isDragging) return draw();
      // Another grinder counts in other steps, so there's no way from one to the other.
      if (earlier === undefined || earlier.size !== size) {
        stop();
        at = to;
        return draw();
      }
      if (earlier.to !== to) return glide(to, PACE.change);
      if (request === undefined) draw();
    },
  );

  /** The page may be scaled. */
  const scaleOf = () => scale.getBoundingClientRect().width / untrack(() => props.width) || 1;

  function down(event: PointerEvent): void {
    // A second finger waits for the first. A new first one means that the last one is gone, though Decaid's window doesn't always say so.
    if (event.button !== 0 || (hand && !event.isPrimary)) return;
    stop();
    const { pointerId: id, clientX: x, timeStamp: since } = event;
    hand = { id, x, since, from: at, isDragging: false, at, trail: [{ at: x, when: since }] };
    scale.setPointerCapture(id);
  }

  function move(event: PointerEvent): void {
    if (!hand || event.pointerId !== hand.id) return;
    const by = scaleOf();
    if (!hand.isDragging) {
      if (Math.abs(event.clientX - hand.x) < TAP * by) return;
      hand.isDragging = true;
      hand.x = event.clientX;
    }
    hand.trail.push({ at: event.clientX, when: event.timeStamp });
    if (hand.trail.length > 12) hand.trail.shift();
    const wanted = hand.from - (event.clientX - hand.x) / by / NOTCH;
    // It gives a little at its ends.
    hand.at = Math.max(lowest() - 0.4, Math.min(highest() + 0.4, wanted));
    at = isStill() ? Math.round(hand.at) : held(hand.at);
    say(Math.round(hand.at));
    draw();
  }

  function up(event: PointerEvent): void {
    if (!hand || event.pointerId !== hand.id) return;
    const { x, since, trail, isDragging, at: raw } = hand;
    hand = undefined;
    const isLost = event.type === "pointercancel";
    const by = scaleOf();
    if (!isDragging) {
      const { left, width } = scale.getBoundingClientRect();
      const side = (x - left - width / 2) / by;
      if (isLost || event.timeStamp - since > LONGEST_TAP_MS || Math.abs(side) < MIDDLE) {
        return glide(untrack(target), PACE.letGo);
      }
      return glide(say(untrack(target) + Math.sign(side)), PACE.tap);
    }
    const old = trail.find(({ when }) => event.timeStamp - when < PUSH_MS);
    const seconds = old ? (event.timeStamp - old.when) / 1000 : 0;
    const speed = old && seconds > 0.008 ? -(event.clientX - old.at) / by / NOTCH / seconds : 0;
    const more = isLost || isStill() ? 0 : goesOnBy(speed);
    glide(say(Math.round(raw + more)), more === 0 ? PACE.letGo : PACE.push);
  }

  function press(event: KeyboardEvent): void {
    const by = KEYS[event.key];
    if (by === undefined) return;
    event.preventDefault();
    say(untrack(target) + by);
  }

  const typing = createTyping({
    text: () => props.value ?? "",
    read(typed) {
      const text = grindOf(typed);
      return text === props.value ? undefined : text;
    },
    take: (text) => props.onChange(text),
  });

  return (
    <div role="group" aria-label="Grind" style={{ width: `${props.width}px` }}>
      <div class={styles.top}>
        <input
          class={styles.number}
          aria-label="Grind"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          maxlength={LONGEST}
          placeholder="Set"
          data-long={(props.value ?? "").length > 4}
          style={{ width: `${widthOf(props.value)}em` }}
          {...typing}
        />
        <div class={styles.about}>
          <span>
            Grind
            <Show when={isChanged()}>
              <UnsavedDot />
            </Show>
          </span>
          <Show when={isChanged()} fallback={props.children}>
            <span>Was {props.was}</span>
          </Show>
        </div>
        <Show when={isChanged()}>
          <Pill label="Reset grind" onPress={() => props.onChange(props.was ?? "")}>
            Reset
          </Pill>
        </Show>
      </div>
      <div
        class={styles.scale}
        ref={scale}
        role="slider"
        tabindex="0"
        aria-label="Grinder's dial"
        aria-valuemin={props.range.min}
        aria-valuemax={props.range.max}
        aria-valuenow={numberIn(props.value)}
        aria-valuetext={props.value ?? "Not set"}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={press}
      >
        <div class={styles.notches} aria-hidden="true">
          <For each={Array.from({ length: count() })} keyed={false}>
            {(_, index) => (
              <div class={styles.notch} ref={(element) => (notches[index] = element)}>
                <b />
                <span ref={(element) => (labels[index] = element)} />
              </div>
            )}
          </For>
          <span class={styles.before} ref={before} />
        </div>
        <svg class={styles.arrow} viewBox="0 0 14 22" aria-hidden="true">
          <path d="M10 4L3 11L10 18" />
        </svg>
        <svg class={styles.arrow} viewBox="0 0 14 22" aria-hidden="true">
          <path d="M4 4L11 11L4 18" />
        </svg>
        <div class={styles.mark} />
      </div>
    </div>
  );
}

/** In em. A field doesn't take the width of what's in it. */
function widthOf(text: string | undefined): number {
  if (!text) return 1.7;
  return Array.from(text).reduce((sum, letter) => sum + (letter === "." || letter === "," ? 0.26 : 0.59), 0.04);
}
