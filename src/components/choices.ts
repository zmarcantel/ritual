import type { IconName } from "./Icon.tsx";

/** One of several things that can be chosen. `T` is usually a union of names, so that only a real one can be. */
export interface Choice<T extends string> {
  readonly value: T;
  readonly name: string;
  /** A second, quiet line. */
  readonly detail?: string;
  readonly icon?: IconName;
}

export interface ChoicesProps<T extends string> {
  /** What's being chosen, such as "Drink". */
  readonly label: string;
  readonly choices: readonly Choice<T>[];
  readonly chosen: T;
  readonly onChoose: (value: T) => void;
}
