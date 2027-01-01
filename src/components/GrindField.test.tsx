import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { expect, test, vi } from "vitest";
import { GrindField } from "./GrindField.tsx";

const GRINDS = { min: 0, max: 99, step: 0.1 };
function open() {
  const onChange = vi.fn<(value: string) => void>();
  const { unmount } = render(() => <GrindField value="2.4" range={GRINDS} onChange={onChange} />);
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Grind" });
  const type = (text: string) => {
    fireEvent.focus(field);
    field.value = text;
    fireEvent.input(field);
  };
  return { onChange, unmount, field, type };
}

test("what's typed counts once the field loses its focus, and only once", async () => {
  const { onChange, unmount, field, type } = open();
  type("2,3");
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.blur(field);
  unmount();
  await Promise.resolve();
  expect(onChange.mock.calls).toEqual([["2.3"]]);
});

test("what's typed isn't lost when the page changes meanwhile", async () => {
  const { onChange, unmount, type } = open();
  type("2.3");
  unmount();
  await Promise.resolve();
  expect(onChange.mock.calls).toEqual([["2.3"]]);
});

test("a field that nobody typed in says nothing when it goes", async () => {
  const { onChange, unmount, type } = open();
  type("2.4");
  unmount();
  await Promise.resolve();
  expect(onChange).not.toHaveBeenCalled();
});

test("a new value doesn't take the place of what's being typed, and shows once that's over", () => {
  const onChange = vi.fn<(value: string) => void>();
  const [value, setValue] = createSignal("2.4");
  render(() => <GrindField value={value()} range={GRINDS} onChange={onChange} />);
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Grind" });
  fireEvent.focus(field);
  field.value = "2.3";
  fireEvent.input(field);
  setValue("2.5");
  flush();
  expect(field.value).toBe("2.3");
  fireEvent.blur(field);
  expect(onChange.mock.calls).toEqual([["2.3"]]);
  // Whoever shows it may not take it.
  setValue("2.6");
  flush();
  expect(field.value).toBe("2.6");
});

test("a new value that comes between the tap and the first key leaves all of it selected, and a tap alone keeps the new one", () => {
  const onChange = vi.fn<(value: string) => void>();
  const [value, setValue] = createSignal("2.4");
  render(() => <GrindField value={value()} range={GRINDS} onChange={onChange} />);
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Grind" });
  fireEvent.focus(field);
  setValue("2.5");
  flush();
  expect(field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)).toBe("2.4");
  fireEvent.blur(field);
  flush();
  expect(onChange).not.toHaveBeenCalled();
  expect(field.value).toBe("2.5");
});
