import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test, vi } from "vitest";
import type { CommandResult } from "../station/command.ts";
import { CommandButton } from "./CommandButton.tsx";

/** A button, and what ends its command, one press at a time. */
function show(canRepeat?: boolean) {
  const ends: ((result: CommandResult | Promise<never>) => void)[] = [];
  const command = vi.fn<() => Promise<CommandResult>>(() => new Promise((resolve) => ends.push(resolve)));
  render(() => (
    <CommandButton command={command} canRepeat={canRepeat ?? false}>
      Go
    </CommandButton>
  ));
  const end = async (press: number, result: CommandResult | Promise<never>) => {
    ends[press]?.(result);
    // Lets the promise, and then Solid, have a turn.
    await new Promise((resolve) => setImmediate(resolve));
  };
  const button = screen.getByRole("button", { name: "Go" });
  const press = async () => {
    fireEvent.click(button);
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { button, command, end, press };
}

test("it can't be pressed again until it's done", async () => {
  const { button, command, end, press } = show();
  await press();
  expect(button).toBeDisabled();
  await press();
  expect(command).toHaveBeenCalledTimes(1);
  await end(0, { type: "done" });
  expect(button).toBeEnabled();
  expect(screen.queryByRole("alert")).toBeNull();
});

test.for([
  [{ type: "refused", reason: "no" }, "Decaid didn't allow it."],
  [{ type: "unreachable" }, "No answer from Decaid. It may still have worked."],
  [{ type: "unconfirmed" }, "It doesn't seem to have worked."],
] as const)("it says when the command was $0.type, until the next press", async ([result, text]) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { end, press } = show();
  await press();
  await end(0, result);
  expect(screen.getByRole("alert")).toHaveTextContent(text);
  await press();
  expect(screen.queryByRole("alert")).toBeNull();
  log.mockRestore();
});

test("one that can repeat sends every press, and only the last one counts", async () => {
  const { button, command, end, press } = show(true);
  await press();
  await press();
  expect(command).toHaveBeenCalledTimes(2);
  await end(0, { type: "unconfirmed" });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(button).toHaveAttribute("aria-busy", "true");
  await end(1, { type: "done" });
  expect(button).toHaveAttribute("aria-busy", "false");
});

test("a mistake in a command is logged, and it can be pressed again", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { button, end, press } = show();
  await press();
  await end(0, Promise.reject(new Error("a mistake")));
  expect(screen.getByRole("alert")).toHaveTextContent("It doesn't seem to have worked.");
  expect(button).toBeEnabled();
  expect(log).toHaveBeenCalledWith("A command failed:", new Error("a mistake"));
  log.mockRestore();
});
