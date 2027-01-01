// What the recording tells the stage, whatever the film is about.

/** In the page's px. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
/** What's on a screen besides the page. `there` goes from 0 to 1 and back, while it comes and goes. */
export interface Finger {
  readonly x: number;
  readonly y: number;
  readonly there: number;
  readonly isDown: boolean;
}
/** Around what the caption is about. */
export interface Mark extends Box {
  readonly there: number;
}
export interface OnScreen {
  readonly finger?: Finger | undefined;
  readonly mark?: Mark | undefined;
}

/** One picture of the film, and what was true in the kitchen then. */
export interface Frame<S extends string> {
  readonly scene: S;
  /** What the scale says, in grams. */
  readonly weight: number;
  readonly tablet: OnScreen;
  /** Only while it's used. */
  readonly phone?: OnScreen | undefined;
}

export const FPS = 25;

/** Every scene in order. Where there's no caption, the one before stays. */
export type Captions<S extends string> = Readonly<Record<S, string | undefined>>;

/** The scenes that begin a new part of the film, in order. The bar at the bottom has a gap before each. */
export type Chapters<S extends string> = readonly [first: S, ...S[]];

export const FILMS = ["flat-white", "scan"] as const;
export type Film = (typeof FILMS)[number];
export const isFilm = (text: string): text is Film => (FILMS as readonly string[]).includes(text);

/** Where the recording leaves the screens, seen from the film's own folder. */
export const pictureOf = (screen: "tablet" | "phone", index: number) =>
  `${screen}/${String(index).padStart(4, "0")}.jpg`;
