import { createEffect, createMemo, createSignal, untrack } from "solid-js";

/** How far something comes from, in px. Enough to see from which side, and less than the 30 that the page has at its edges. */
const FAR = 24;

export type Side = "left" | "right" | "above" | "below";
const FROM: Readonly<Record<Side, string>> = {
  left: `translateX(-${FAR}px)`,
  right: `translateX(${FAR}px)`,
  above: `translateY(-${FAR}px)`,
  below: `translateY(${FAR}px)`,
};

/** What answers a tap is quick, and what moves by itself is slow. */
type Pace = "quick" | "slow";

/** From `tokens.css`. 0 with reduced motion, and in a test without a style sheet. */
function millisecondsOf(pace: Pace): number {
  const seconds = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--${pace}`));
  return seconds > 0 ? seconds * 1000 : 0;
}

/** Whether nothing should move by itself, as with reduced motion. */
export const isStill = (): boolean => millisecondsOf("quick") === 0;

/** Moves with the times and the curve in `tokens.css`. Undefined when nothing should move, as with reduced motion. */
function move(element: Element, frames: Keyframe[], pace: Pace = "quick"): Animation | undefined {
  const duration = millisecondsOf(pace);
  if (duration === 0) return undefined;
  const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease").trim();
  return element.animate(frames, { duration, easing });
}

/** What it looks like at the start. It may already have a transform, which stays. */
function away(element: Element, side: Side): Keyframe {
  const { transform } = getComputedStyle(element);
  return { transform: transform === "none" ? FROM[side] : `${FROM[side]} ${transform}` };
}

/** It's already there for a finger and a screen reader. Only the picture comes later. */
export function comeIn(element: Element, side: Side): void {
  move(element, [{ opacity: 0, ...away(element, side) }, {}]);
}

/** Goes out and comes back, twice, for something that somebody should have seen. */
export function flash(element: Element): void {
  move(element, [{}, { opacity: 0.2 }, {}, { opacity: 0.2 }, {}], "slow");
}

/** Up at once and slower down again, so that it's seen from the side and doesn't flicker. */
export function flashLight(light: Element): void {
  light.animate([{ opacity: 0 }, { opacity: 0.96, offset: 0.07 }, { opacity: 0.96, offset: 0.15 }, { opacity: 0 }], {
    duration: 880,
    easing: "ease-out",
  });
}

/** Something that was `x` px further to the right on the page before, and moves to where it is now. */
export function moveFrom(element: Element, x: number): void {
  const { transform } = getComputedStyle(element);
  move(element, [{ transform: `translateX(${x}px) ${transform === "none" ? "" : transform}`.trim() }, {}], "slow");
}

/**
 * A dialog and the dark behind it come in, and go when the function that this returns is called. Ritual is done with it by
 * then, so what goes is a copy, which nobody can touch. The dialog is in the dark part, so it fades with that.
 */
export function openOver(dialog: HTMLElement, side: Side): () => void {
  const scrim = dialog.parentElement;
  const shell = scrim?.offsetParent;
  if (!scrim || !shell) return () => {};
  const tone = getComputedStyle(scrim).getPropertyValue("--tone");
  move(scrim, [{ opacity: 0 }, {}]);
  move(dialog, [away(dialog, side), {}]);
  return () => {
    const copy = scrim.cloneNode(true) as HTMLElement;
    copy.setAttribute("aria-hidden", "true");
    copy.style.setProperty("--tone", tone);
    copy.style.pointerEvents = "none";
    const scrolled = [...scrim.querySelectorAll("*")].map(({ scrollTop }) => scrollTop);
    shell.append(copy);
    const going = move(copy, [{}, { opacity: 0 }]);
    if (!going) {
      copy.remove();
      return;
    }
    copy.querySelectorAll("*").forEach((element, index) => {
      if (scrolled[index]) element.scrollTop = scrolled[index];
    });
    const [picture] = copy.children;
    if (picture) move(picture, [{}, away(picture, side)]);
    going.addEventListener("finish", () => copy.remove());
  };
}

export type Stay = "there" | "leaving" | "gone";

/**
 * For something that leaves by itself, and not because of a tap. While it's `leaving` it's still there, and can be used. Give
 * it `data-leaving` then, and it fades in as much time as this waits.
 */
export function createStay(isThere: () => boolean): () => Stay {
  const [stay, setStay] = createSignal<Stay>(untrack(isThere) ? "there" : "gone");
  createEffect(createMemo(isThere), (now) => {
    if (now) return void setStay("there");
    if (untrack(stay) === "gone") return;
    const wait = millisecondsOf("slow");
    if (wait === 0) return void setStay("gone");
    setStay("leaving");
    const timer = setTimeout(() => setStay("gone"), wait);
    return () => clearTimeout(timer);
  });
  return stay;
}
