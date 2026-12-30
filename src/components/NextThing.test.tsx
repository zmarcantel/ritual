import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test, vi } from "vitest";
import type { CommandResult } from "../station/command.ts";
import { StopButton, TapPrompt } from "./NextThing.tsx";

test("Stop acts on touch, not again when the finger lifts, and again on the next touch", () => {
  const stop = vi.fn<() => Promise<CommandResult>>(async () => ({ type: "done" }));
  render(() => <StopButton command={stop} />);
  const button = screen.getByRole("button", { name: "Stop" });
  fireEvent.pointerDown(button);
  expect(stop).toHaveBeenCalledTimes(1);
  fireEvent.click(button, { detail: 1 });
  expect(stop).toHaveBeenCalledTimes(1);
  fireEvent.pointerDown(button);
  expect(stop).toHaveBeenCalledTimes(2);
  fireEvent.click(button, { detail: 0 });
  expect(stop).toHaveBeenCalledTimes(3);
});

test("it says when it didn't work", async () => {
  const stop = async (): Promise<CommandResult> => ({ type: "unconfirmed" });
  render(() => <StopButton command={stop} />);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Stop" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("It doesn't seem to have worked.");
});

test("what to tap at the machine isn't a button", () => {
  render(() => <TapPrompt what="hotWater" />);
  expect(screen.getByText("on the group head").closest("p")).toHaveTextContent(/Tap\s*Hot Water\s*on the group head/);
  expect(screen.queryByRole("button")).toBeNull();
});
