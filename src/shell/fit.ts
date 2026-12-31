import { createSignal, flush, onSettled } from "solid-js";
import { coveredBy, fitTo, type Fit, type ScreenSize } from "./screen-size.ts";

const TYPING = "input, textarea";
/** Between a field and the keyboard below it, in px of the screen. */
const ROOM = 12;

/** Of the window, for what fills all of it. */
export function createScreenSize(): () => ScreenSize {
  const read = (): ScreenSize => ({ width: innerWidth, height: innerHeight });
  const [size, setSize] = createSignal(read());
  onSettled(() => {
    const measure = () => void setSize(read());
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  });
  return size;
}

/** What the tablet's keyboard does to the page while somebody types. All 0 without one. */
export interface Keyboard {
  /** How much lower it makes the window, in px of the screen. */
  readonly height: number;
  /** How much of the page is below its edge, in px of the page. */
  readonly covers: number;
  /** How far the page is moved up, so that the field is above it. In px of the screen. */
  readonly lift: number;
}
const NO_KEYBOARD: Keyboard = { height: 0, covers: 0, lift: 0 };

/** How Ritual fits this screen, now and when it's turned, and what the keyboard leaves of it. */
export function createFit(): { readonly now: () => Fit; readonly keyboard: () => Keyboard } {
  const read = (): ScreenSize => ({ width: innerWidth, height: innerHeight });
  let measured = read();
  const [fit, setFit] = createSignal<Fit>(fitTo(measured));
  const [keyboard, setKeyboard] = createSignal(NO_KEYBOARD);
  onSettled(() => {
    const field = () => {
      const focused = document.activeElement;
      return focused?.matches(TYPING) ? focused : undefined;
    };
    /** Whether the keyboard may still take a part of the window. */
    let maybeKeyboard = field() !== undefined;
    let lift = 0;
    function makeRoom(height: number): void {
      const covers = coveredBy(height, measured);
      setKeyboard({ height, covers, lift });
      // An open sheet has to get its new height first. Only then can the field be scrolled to.
      flush();
      const typing = field();
      // Without one, the page stays where it is, because a finger may be on its way to a button.
      if (!typing) return;
      const labeled = typing.closest("label") ?? typing;
      labeled.scrollIntoView({ block: "nearest" });
      const bottom = labeled.getBoundingClientRect().bottom + lift;
      lift = Math.min(height, Math.max(0, bottom + ROOM - innerHeight));
      setKeyboard({ height, covers, lift });
    }
    const measure = () => {
      const isTyping = field() !== undefined;
      if (isTyping) maybeKeyboard = true;
      const now = read();
      // On an iPad, the keyboard makes the window as low as a phone's. It's still there when the focus has left a field, for the next one or
      // for a button. Measured then, Ritual would close everything that's open. It's measured when the window gets its height back.
      if (maybeKeyboard && now.width === measured.width && now.height < measured.height) {
        makeRoom(measured.height - now.height);
        return;
      }
      lift = 0;
      setKeyboard(NO_KEYBOARD);
      if (isTyping) return;
      maybeKeyboard = false;
      measured = now;
      setFit(fitTo(now));
    };
    addEventListener("resize", measure);
    document.addEventListener("focusin", measure);
    document.addEventListener("focusout", measure);
    return () => {
      removeEventListener("resize", measure);
      document.removeEventListener("focusin", measure);
      document.removeEventListener("focusout", measure);
    };
  });
  return { now: fit, keyboard };
}
