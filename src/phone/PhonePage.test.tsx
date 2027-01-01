import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test, vi } from "vitest";
import { LOOKS } from "../../test/bag-looks.ts";
import { createOpener } from "../bag/sealed.ts";
import type { Wanted } from "../bag/wanted.ts";
import { newVisit, type FromPhone, type Told } from "../station/phone.ts";
import { PhonePage } from "./PhonePage.tsx";

const BAG = '{ "ritual": 1, "photo": true, "roaster": "Harbor", "name": "Kieni" }';
const paste = (text: string) => fireEvent.input(screen.getByLabelText("The AI's answer"), { target: { value: text } });
const VISIT = newVisit();
const A_BAG = { type: "bag", visit: VISIT, asks: "details" } as const;
function show(wanted: Wanted, ...answers: Told[]) {
  const tell = vi.fn<(what: FromPhone) => Promise<Told>>(async () => answers.shift() ?? "told");
  render(() => <PhonePage wanted={wanted} tell={tell} />);
  return tell;
}

test("the picture of the bag is only asked for if the code says so", () => {
  const link = () => decodeURIComponent(screen.getByRole<HTMLAnchorElement>("link", { name: /Claude/ }).href);
  show(A_BAG);
  expect(link()).not.toContain('"look"');
  cleanup();
  show({ ...A_BAG, asks: "both" });
  expect(link()).toContain('"look"');
});

test("an answer goes to the tablet, and one without a bag doesn't", async () => {
  const tell = show(A_BAG);
  paste("Please send the photo of the bag");
  expect((await screen.findByRole("alert")).textContent).toContain("There's no bag in that");
  expect(tell.mock.calls).toEqual([[{ type: "opened" }]]);
  paste(BAG);
  await screen.findByRole("heading", { name: "It's on your tablet" });
  expect(tell).toHaveBeenLastCalledWith({ type: "answered", text: BAG });
});

test("for a picture alone, only an answer with one goes to the tablet", async () => {
  const tell = show({ ...A_BAG, asks: "picture" });
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Bag picture");
  paste(BAG);
  expect((await screen.findByRole("alert")).textContent).toContain("There's no bag in that");
  const look = JSON.stringify(LOOKS.sticker);
  paste(look);
  await screen.findByRole("heading", { name: "It's on your tablet" });
  expect(tell.mock.calls).toEqual([[{ type: "opened" }], [{ type: "answered", text: look }]]);
});

test("an answer that didn't get there can be sent again", async () => {
  const tell = show(A_BAG, "told", "unreachable");
  paste(BAG);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "It's on your tablet" });
  expect(tell).toHaveBeenLastCalledWith({ type: "answered", text: BAG });
});

test("an old code says what to do", async () => {
  show(A_BAG, "gone");
  await screen.findByRole("heading", { name: "The tablet isn't waiting" });
  expect(screen.getByRole("status").textContent).toContain("scan the new one");
});

test("a key is locked before it leaves the phone, and only the tablet can open it", async () => {
  const tablet = createOpener();
  const tell = show({ type: "key", visit: VISIT, ai: "google", publicKey: tablet.publicKey });
  const link = screen.getByRole("link", { name: "Open Google" });
  expect(link.getAttribute("href")).toContain("https://aistudio.google.com/");
  // This page has the field to come back to.
  expect(link.getAttribute("target")).toBe("_blank");
  const field = screen.getByLabelText("The key");
  fireEvent.input(field, { target: { value: "Your key is below" } });
  expect((await screen.findByRole("alert")).textContent).toContain("That isn't a key");
  expect(tell).toHaveBeenCalledTimes(1);
  const key = "a-made-up-key-0123456789";
  fireEvent.input(field, { target: { value: ` ${key}\n` } });
  await screen.findByRole("heading", { name: "It's on your tablet" });
  const [what] = tell.mock.lastCall!;
  const text = what.type === "answered" ? what.text : "";
  expect(text).not.toContain(key);
  expect(tablet.open(text)).toBe(key);
});
