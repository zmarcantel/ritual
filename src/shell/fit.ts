import { createSignal, onSettled } from "solid-js";
import { fitTo, type Fit, type ScreenSize } from "./screen-size.ts";

const TYPING = "input, textarea";

/** How Ritual fits this screen, now and when it's turned. */
export function createFit(): () => Fit {
  const read = (): ScreenSize => ({ width: innerWidth, height: innerHeight });
  let measured = read();
  const [fit, setFit] = createSignal<Fit>(fitTo(measured));
  onSettled(() => {
    const isTyping = () => document.activeElement?.matches(TYPING) ?? false;
    /** Whether the keyboard may still take a part of the window. */
    let maybeKeyboard = isTyping();
    const measure = () => {
      if (isTyping()) {
        maybeKeyboard = true;
        return;
      }
      const now = read();
      // On an iPad, the keyboard makes the window as low as a phone's. It's still there when the focus has left a field, for the next one or
      // for a button. Measured then, Ritual would close everything that's open. It's measured when the window gets its height back.
      if (maybeKeyboard && now.width === measured.width && now.height < measured.height) return;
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
  return fit;
}
