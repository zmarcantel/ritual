import { createContext, createEffect, createSignal, useContext } from "solid-js";

interface WeightOnPage {
  /** Whether the page already shows the scale's reading, larger than the top bar could. */
  readonly isShown: boolean;
  /** Returns how to say that it's gone again. */
  show(): () => void;
}

export function createWeightOnPage(): WeightOnPage {
  const [count, setCount] = createSignal(0);
  return {
    get isShown() {
      return count() > 0;
    },
    show() {
      setCount((now) => now + 1);
      return () => setCount((now) => now - 1);
    },
  };
}

export const WeightOnPageContext = createContext<WeightOnPage>(createWeightOnPage());

/** For a component that shows the scale's reading large, for as long as it's on the page and `isShown`. */
export function showsWeight(isShown: () => boolean = () => true): void {
  const weight = useContext(WeightOnPageContext);
  createEffect(isShown, (now) => (now ? weight.show() : undefined));
}
