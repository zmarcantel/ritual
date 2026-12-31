import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test, vi } from "vitest";
import type { FromPhone, Told } from "../station/phone.ts";
import { PhonePage } from "./PhonePage.tsx";

const BAG = '{ "ritual": 1, "photo": true, "roaster": "Harbor", "name": "Kieni" }';
const paste = (text: string) => fireEvent.input(screen.getByLabelText("The AI's answer"), { target: { value: text } });
function show(...answers: Told[]) {
  const tell = vi.fn<(what: FromPhone) => Promise<Told>>(async () => answers.shift() ?? "told");
  render(() => <PhonePage tell={tell} />);
  return tell;
}

test("an answer goes to the tablet, and one without a bag doesn't", async () => {
  const tell = show();
  paste("Please send the photo of the bag");
  expect((await screen.findByRole("alert")).textContent).toContain("There's no bag in that");
  expect(tell.mock.calls).toEqual([[{ type: "opened" }]]);
  paste(BAG);
  await screen.findByRole("heading", { name: "It's on your tablet" });
  expect(tell).toHaveBeenLastCalledWith({ type: "answered", text: BAG });
});

test("an answer that didn't get there can be sent again", async () => {
  const tell = show("told", "unreachable");
  paste(BAG);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "It's on your tablet" });
  expect(tell).toHaveBeenLastCalledWith({ type: "answered", text: BAG });
});

test("an old code says what to do", async () => {
  show("gone");
  await screen.findByRole("heading", { name: "The tablet isn't waiting" });
  expect(screen.getByRole("status").textContent).toContain("scan the new code");
});
