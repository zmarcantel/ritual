import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { expect, test } from "vitest";
import { Stepper } from "./Stepper.tsx";

function show() {
  const [value, setValue] = createSignal(18);
  render(() => (
    <Stepper
      label="Dose"
      value={value()}
      kind="weight"
      range={{ min: 5, max: 30, step: 1 }}
      onChange={setValue}
      showsValue
    />
  ));
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Dose" });
  const type = (text: string) => {
    field.focus();
    field.value = text;
  };
  return { value, field, type };
}

test("a tap has only the number in it, and it counts once somebody is done", () => {
  const { value, field, type } = show();
  type("24");
  expect(value()).toBe(18);
  field.blur();
  flush();
  expect(value()).toBe(24);
  expect(screen.getByText("24g")).toBeVisible();
});

test("too much is as much as it can be, and nothing at all changes nothing", () => {
  const { value, field, type } = show();
  type("240");
  field.blur();
  flush();
  expect(value()).toBe(30);
  type("");
  field.blur();
  flush();
  expect([value(), field.value]).toEqual([30, "30"]);
});

test("a tap on something else counts what was typed first", () => {
  const { value, field, type } = show();
  type("24");
  fireEvent.pointerDown(document.body);
  flush();
  expect(value()).toBe(24);
  expect(field).not.toHaveFocus();
});
