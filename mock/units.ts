// A number alone doesn't say what it measures, so each unit is a type of its own. Only the functions here make them.

declare const unit: unique symbol;
type Quantity<Unit extends string> = number & { readonly [unit]: Unit };

/** Time on the mock's clock, or a length of it. */
export type Millis = Quantity<"ms">;

/** Whole ones only, because adding up fractions would drift, and could then miss a tick. */
export const millis = (value: number): Millis => Math.round(value) as Millis;
export const seconds = (value: number): Millis => millis(value * 1_000);

export type Grams = Quantity<"g">;
export type GramsPerSecond = Quantity<"g/s">;
export type Celsius = Quantity<"°C">;
export type Bar = Quantity<"bar">;
export const grams = (value: number): Grams => value as Grams;
export const gramsPerSecond = (value: number): GramsPerSecond => value as GramsPerSecond;
export const celsius = (value: number): Celsius => value as Celsius;
export const bar = (value: number): Bar => value as Bar;

/** Of water. */
export type MlPerSecond = Quantity<"ml/s">;
/** How high the water is in the tank. */
export type Millimetres = Quantity<"mm">;
export const mlPerSecond = (value: number): MlPerSecond => value as MlPerSecond;
export const millimetres = (value: number): Millimetres => value as Millimetres;
