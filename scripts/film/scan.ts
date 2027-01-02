// A new coffee, from its bag to the tablet, first with the tablet's own camera, and then by way of a phone: what happens, and what it says below each part.

import type { Captions, Chapters } from "./story.ts";

export const SCAN = {
  hello: "A new coffee?",
  add: undefined,
  form: undefined,
  scanBag: undefined,
  camera: "Scan the bag, don’t type it",
  holdUp: "Hold it up to the tablet",
  tapAnywhere: "Tap anywhere",
  readHere: "Your AI reads it, with your own key",
  checkHere: "Every detail, filled in",
  saveHere: undefined,
  savedHere: "…with a picture of the bag",
  // The words are on the whole screen.
  without: "",
  orPhone: "Use the AI app on your phone",
  phoneComes: "Scan the code…",
  scansCode: undefined,
  openLink: undefined,
  phonePage: "…and the phone takes over",
  openAi: undefined,
  question: "Ask your AI",
  toBag: "Take a photo of the bag",
  takePhoto: undefined,
  flash: undefined,
  fromBag: "It reads what’s on it",
  reading: undefined,
  answer: "Copy the answer…",
  copy: undefined,
  pasteHere: "…and paste it here",
  paste: undefined,
  sent: "It’s on your tablet",
  phoneGoes: undefined,
  check: "All the same details",
  save: undefined,
  saved: "…and the same picture",
} as const satisfies Captions<string>;
export type ScanScene = keyof typeof SCAN;
/** Between the two ways to scan. */
export const TITLE = "Or, without an API key";
/** The tablet by itself, and then the phone, the AI, and back on the tablet. */
export const SCAN_CHAPTERS: Chapters<ScanScene> = ["hello", "without", "question", "answer", "check"];

/** What the phone's camera has on top of what it sees, in the phone's page's px. */
export const LINK_AT = { x: 195, y: 612 } as const;
export const SHUTTER_AT = { x: 195, y: 690 } as const;
