import { createSignal, onSettled } from "solid-js";
import { fitTo, type Fit } from "./screen-size.ts";

const TYPING = "input, textarea";

/** How Ritual fits this screen, now and when it's turned. */
export function createFit(): () => Fit {
  const now = () => fitTo({ width: innerWidth, height: innerHeight });
  const [fit, setFit] = createSignal<Fit>(now());
  onSettled(() => {
    const measure = () => {
      // The keyboard makes the window lower on some tablets. The page would shrink just when somebody has to read it.
      if (document.activeElement?.matches(TYPING)) return;
      setFit(now());
    };
    addEventListener("resize", measure);
    document.addEventListener("focusout", measure);
    return () => {
      removeEventListener("resize", measure);
      document.removeEventListener("focusout", measure);
    };
  });
  return fit;
}
