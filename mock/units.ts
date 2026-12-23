// A number alone doesn't say what it measures, so each unit is a type of its own. Only the functions here make them.

declare const unit: unique symbol;
type Quantity<Unit extends string> = number & { readonly [unit]: Unit };

/** Time on the mock's clock, or a length of it. */
export type Millis = Quantity<"ms">;

/** Whole ones only, because adding up fractions would drift, and could then miss a tick. */
export const millis = (value: number): Millis => Math.round(value) as Millis;
export const seconds = (value: number): Millis => millis(value * 1_000);
