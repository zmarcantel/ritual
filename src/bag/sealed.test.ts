import { expect, test } from "vitest";
import { createOpener, publicKeyIn, seal, toBytes, toText } from "./sealed.ts";
import { hashOf, wantedIn, type Wanted } from "./wanted.ts";
import { newVisit } from "../station/phone.ts";

const KEY = "a-made-up-key-0123456789 ü";

test("only the tablet that made the code can open what a phone locked for it", () => {
  const [tablet, other] = [createOpener(), createOpener()];
  const sealed = seal(KEY, tablet.publicKey);
  expect(tablet.open(sealed)).toBe(KEY);
  expect(other.open(sealed)).toBeUndefined();
  // Not even the same key looks the same twice.
  expect(seal(KEY, tablet.publicKey)).not.toBe(sealed);
});

test("what was changed on the way, or was never locked, doesn't open", () => {
  const tablet = createOpener();
  const bytes = toBytes(seal(KEY, tablet.publicKey))!;
  for (const at of [0, 40, bytes.length - 1]) {
    const changed = bytes.slice();
    changed[at]! ^= 1;
    expect(tablet.open(toText(changed))).toBeUndefined();
  }
  for (const text of ["", KEY, "{}", toText(bytes.slice(0, 50))]) expect(tablet.open(text)).toBeUndefined();
});

test("a phone knows what a code asks for, and nothing else counts", () => {
  const visit = newVisit();
  const { publicKey } = createOpener();
  const all: Wanted[] = [
    { type: "bag", visit, asks: "details" },
    { type: "bag", visit, asks: "both" },
    { type: "bag", visit, asks: "picture" },
    { type: "key", visit, ai: "claude", publicKey },
  ];
  for (const wanted of all) expect(wantedIn(`#${hashOf(wanted)}`)).toEqual(wanted);
  for (const hash of [
    "",
    "#",
    "#abc",
    `#${visit}.claude`,
    `#${visit}.other.${publicKey}`,
    `#${visit}.look.${publicKey}`,
    `#${visit}.claude.abc`,
  ]) {
    expect(wantedIn(hash)).toBeUndefined();
  }
  expect(publicKeyIn("not one")).toBeUndefined();
});
