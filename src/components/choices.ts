import type { ParentProps } from "solid-js";
import type { IconName } from "./Icon.tsx";

/** One of several things that can be chosen. `T` is usually a union of names, so that only a real one can be. */
export interface Choice<T extends string> {
  readonly value: T;
  readonly name: string;
  /** A second, quiet line. */
  readonly detail?: string;
  readonly icon?: IconName;
  /** Instead of an icon. It's a function, because every place it's in needs one of its own. */
  readonly picture?: () => ParentProps["children"];
}

export interface ChoicesProps<T extends string> {
  /** What's being chosen, such as "Drink". */
  readonly label: string;
  readonly choices: readonly Choice<T>[];
  readonly chosen: T | undefined;
  readonly onChoose: (value: T) => void;
}
