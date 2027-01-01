import styles from "./Icon.module.css";

/** Drawn for Ritual, on a 24 grid. */
const PATHS = {
  home: "M6 8h10v5a5 5 0 0 1-10 0zM16 9h2a2.5 2.5 0 0 1 0 5h-2M5 21h13",
  brew: "M4 7h12v3a6 6 0 0 1-12 0zM16 8h6M8 18v3M12 18v3",
  steam: "M8 21c-3-3 3-5 0-9s3-5 0-9M16 21c-3-3 3-5 0-9s3-5 0-9",
  water: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
  clean: "M12 3v5M7 5l2 4M17 5l-2 4M5 13h14M7 17v3M12 17v4M17 17v3",
  coffee:
    "M17.8 6.2c3 3 1.8 8.2-1.7 11.7S7.3 22.5 4.3 19.5 2.5 11.3 6 7.8 14.8 3.2 17.8 6.2zM17.8 6.2c-.8 4.3-4 4-6.7 6.7S8.5 18.5 4.3 19.5",
  tap: "M9 12V5a2 2 0 0 1 4 0v6l5 1.5V17a5 5 0 0 1-5 5h-1a5 5 0 0 1-4-2l-4-5 2-1.5 3 2",
  scale: "M5.5 9h13l1.5 10a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19zM7 5h10M9.5 14.5h5",
  thermometer: "M14.5 3.5l6 6M17.5 6.5L8 16M9.5 14.5l-5 5",
  pitcher: "M7 4h9l2 3-2 1v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8zM6 10H4a1.5 1.5 0 0 0-1.5 1.5v3A1.5 1.5 0 0 0 4 16h2",
  person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 21a7.5 7.5 0 0 1 15 0",
  leaf: "M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM3 21L13 11",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19",
  moon: "M20 14a8 8 0 1 1-9-11 6.5 6.5 0 0 0 9 11z",
  battery: "M3.5 7.5h14.5v9H3.5zM21 10.5v3M6.5 10.5v3M9.5 10.5v3",
  plug: "M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4",
  ruler: "M3 8.5h18v7H3zM7 8.5v3M11 8.5v4M15 8.5v3",
  power: "M12 3v9M6.5 7a8 8 0 1 0 11 0",
  warning: "M12 4L2.5 20h19zM12 10v5M12 17.5v.5",
  more: "M6 9l6 6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  heart:
    "M12 20.3C5 15.300 3 12 3 8.800A4.700 4.700 0 0 1 12 6.700a4.700 4.700 0 0 1 9 2.100c0 3.200-2 6.500-9 11.500z",
  star: "M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z",
  folder: "M3 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h9A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21",
  sliders:
    "M3.5 8h8M16.5 8h4M14 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM3.5 16h2.5M11 16h9.5M8.5 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  camera:
    "M4.5 7.500h3l1.500-2.500h6l1.500 2.500h3A1.500 1.500 0 0 1 21 9v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18V9a1.500 1.500 0 0 1 1.500-1.500zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z",
  scan: "M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16",
  add: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  loading: "M12 3.5a8.5 8.5 0 1 1-8.5 8.5",
  next: "M9 6l6 6-6 6",
  screen: "M3 5h18v12H3zM9 20.5h6",
  settings:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10.6 3h2.8l.5 2.4 1.9.8 2.1-1.3 2 2-1.3 2.1.8 1.9 2.4.5v2.8l-2.4.5-.8 1.9 1.3 2.1-2 2-2.1-1.3-1.9.8-.5 2.4h-2.8l-.5-2.4-1.9-.8-2.1 1.3-2-2 1.3-2.1-.8-1.9L2.2 13.4v-2.8l2.4-.5.8-1.9-1.3-2.1 2-2 2.1 1.3 1.9-.8z",
  about: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5.5M12 7.500v.5",
  totals: "M4 20h16M6.500 20v-6M12 20V5M17.500 20v-10",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2",
  stop: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5h5v5h-5z",
} as const;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

/** A drawing beside a word. Never the only thing that says something, so a screen reader skips it. */
export function Icon(props: { readonly name: IconName; readonly size?: number; readonly isFilled?: boolean }) {
  return (
    <svg
      class={styles.icon}
      width={props.size ?? 26}
      height={props.size ?? 26}
      viewBox="0 0 24 24"
      fill={props.isFilled ? "currentColor" : "none"}
      aria-hidden="true"
    >
      <path d={PATHS[props.name]} />
    </svg>
  );
}
