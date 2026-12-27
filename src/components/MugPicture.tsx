import type { MugShape } from "../kitchen/mugs.ts";
import styles from "./MugPicture.module.css";

/** Drawn for Ritual, on a 28 grid. */
const PATHS: Readonly<Record<MugShape, string>> = {
  espresso: "M8 13h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM20 14.5h1.5a2 2 0 0 1 0 4H20M6 26h16",
  short: "M6 11h15v11a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM21 14h2a2.5 2.5 0 0 1 0 6h-2",
  medium: "M7 8h13v14a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3zM20 12h2.5a2.5 2.5 0 0 1 2.5 2.5V17a2.5 2.5 0 0 1-2.5 2.5H20",
  tall: "M8 4h11v18a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3zM19 9h2.5A2.5 2.5 0 0 1 24 11.5v5a2.5 2.5 0 0 1-2.5 2.5H19",
  large: "M4 5h17v16a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM21 10h2.5a2.5 2.5 0 0 1 2.5 2.5V17a2.5 2.5 0 0 1-2.5 2.5H21",
  glass: "M7 4h14l-2 21H9zM8 11h12",
  travel: "M8 9h12l-1.5 16h-9zM7 9V6.5h14V9M10 6.5V4h8v2.5",
  teapot:
    "M8 12h12c1.5 2 2 4 2 6 0 4-3 7-8 7s-8-3-8-7c0-2 .5-4 2-6zM10 12c0-3 8-3 8 0M14 9V7M22 16l4-3M6 15H4.5a2.5 2.5 0 0 0 0 6H7",
};

/** What a mug looks like, beside its name, so a screen reader skips it. */
export function MugPicture(props: { readonly shape: MugShape; readonly size?: number }) {
  return (
    <svg
      class={styles.mug}
      width={props.size ?? 30}
      height={props.size ?? 30}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
    >
      <path d={PATHS[props.shape]} />
    </svg>
  );
}
