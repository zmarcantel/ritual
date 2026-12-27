import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush, Show } from "solid-js";
import { expect, test } from "vitest";
import { Sheet, SheetRow } from "./Sheet.tsx";

function show() {
  const [isOpen, setIsOpen] = createSignal(false);
  render(() => (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Open
      </button>
      <Show when={isOpen()}>
        <Sheet title="Milk" onClose={() => setIsOpen(false)}>
          <SheetRow name="Oat Milk" isChosen={false} onPress={() => setIsOpen(false)} />
        </Sheet>
      </Show>
    </>
  ));
  const opener = screen.getByRole("button", { name: "Open" });
  opener.focus();
  fireEvent.click(opener);
  flush();
  return opener;
}
const sheet = () => screen.queryByRole("dialog", { name: "Milk" });
const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey });

test("the focus goes into it, stays in it, and goes back", () => {
  const opener = show();
  expect(document.activeElement).toBe(sheet());
  tab(true);
  expect(document.activeElement).toHaveTextContent("Oat Milk");
  tab();
  expect(document.activeElement).toHaveAccessibleName("Close");
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  flush();
  expect(sheet()).toBeNull();
  expect(document.activeElement).toBe(opener);
});

test("a tap beside it closes it, and one in it doesn't", () => {
  show();
  fireEvent.click(screen.getByRole("heading", { name: "Milk" }));
  flush();
  expect(sheet()).not.toBeNull();
  fireEvent.click(sheet()!.parentElement!);
  flush();
  expect(sheet()).toBeNull();
});
