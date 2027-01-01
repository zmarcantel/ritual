// A new coffee, from its bag to the tablet, by way of a phone: what happens, and what it says below each part.

import type { Captions, Chapters } from "./story.ts";

export const SCAN = {
  hello: "A new coffee?",
  add: undefined,
  form: undefined,
  scanBag: "Scan the bag, don’t type it",
  ownKey: "With your own AI key, the tablet does it…",
  orPhone: "…or use the AI app on your phone",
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
  check: "Every detail, filled in",
  save: undefined,
  saved: "…with a picture of the bag",
} as const satisfies Captions<string>;
export type ScanScene = keyof typeof SCAN;
/** Both ways to scan, the phone, the AI, and back on the tablet. */
export const SCAN_CHAPTERS: Chapters<ScanScene> = ["hello", "phoneComes", "question", "answer", "check"];

/** What the phone's camera has on top of what it sees, in the phone's page's px. */
export const LINK_AT = { x: 195, y: 612 } as const;
export const SHUTTER_AT = { x: 195, y: 690 } as const;
