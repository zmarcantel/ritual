import type { Setting } from "./Stepper.tsx";
import type { Range } from "./range.ts";
import { useUnits } from "./units.ts";

/** A setting in the unit that somebody chose, which is what they turn, step through and type. */
export interface Shown {
  readonly value: number;
  readonly range: Range;
  /** Any value of it, such as what it was. */
  of(value: number): number;
  /** Takes a number as it's shown. */
  readonly set: (shown: number) => void;
  /** Without its unit. */
  number(value: number): string;
  /** With its unit. */
  written(value: number): string;
}

export function useShown(props: Pick<Setting, "value" | "kind" | "range" | "was" | "write" | "onChange">): Shown {
  const units = useUnits();
  const of = (value: number) => {
    const exact = units.shown(props.kind, value);
    return exact === value ? value : Number(units.number(props.kind, value));
  };
  return {
    get value() {
      return of(props.value);
    },
    get range() {
      return units.range(props.kind, props.range);
    },
    of,
    set: (shown) => {
      if (shown === of(props.value)) return;
      // Going back to what it was isn't a change, although another value could look the same.
      if (props.was !== undefined && shown === of(props.was)) return props.onChange(props.was);
      const { min, max } = props.range;
      props.onChange(Math.min(max, Math.max(min, units.counted(props.kind, shown))));
    },
    number: (value) => props.write?.(value) ?? units.number(props.kind, value),
    written: (value) => props.write?.(value) ?? units.written(props.kind, value),
  };
}
