/** What something is about, which decides its color. Each is a color in `tokens.css`. */
export type Tone = "home" | "brew" | "steam" | "water" | "clean" | "coffee";

/** Gives an element, and everything in it, the color of what it's about. Components use it as `var(--tone)`. */
export function toned(tone: Tone): { readonly "--tone": string } {
  return { "--tone": `var(--${tone})` };
}
