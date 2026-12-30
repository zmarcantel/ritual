import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { expect, test } from "vitest";
import { ValueButton, ValueRow } from "./ValueButton.tsx";

function open(was?: number) {
  const [value, setValue] = createSignal(90);
  render(() => (
    <ValueRow>
      <ValueButton
        label="Temperature"
        shortName="Temp"
        value={value()}
        kind="temperature"
        range={{ min: 80, max: 98, step: 0.5 }}
        was={was}
        onChange={setValue}
      />
    </ValueRow>
  ));
  const button = screen.getByRole("button", { name: /^Temperature:/ });
  const press = (name: string) => {
    fireEvent.click(screen.getByRole("button", { name }));
    flush();
  };
  fireEvent.click(button);
  flush();
  return { value, press, button, panel: screen.getByRole("dialog", { name: "Temperature" }) };
}

test("a tap opens a panel that changes it at once, and Reset goes back", () => {
  const { value, press, panel, button } = open(90);
  expect(within(panel).getByText("As saved")).toBeVisible();
  press("More temperature");
  expect(value()).toBe(90.5);
  expect(button).toHaveAccessibleName("Temperature: 90.5°. Change");
  expect(within(panel).getByText("Was 90°")).toBeVisible();
  press("Reset");
  expect(value()).toBe(90);
  expect(panel).toHaveFocus();
});

test("a tap beside it closes it, and so does Escape", () => {
  const { panel, button } = open();
  fireEvent.click(panel.parentElement!);
  flush();
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(button);
  flush();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  flush();
  expect(screen.queryByRole("dialog")).toBeNull();
});
