import { render, screen } from "@solidjs/testing-library";
import { createSignal, flush, Show } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";
import { Scrolls } from "./Scrolls.tsx";
import { Sheet } from "./Sheet.tsx";

afterEach(() => vi.restoreAllMocks());

test("it doesn't fade while a sheet that was opened in it is over the page, or that would be cut off", async () => {
  // Nothing has a size in these tests.
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
  const [isOpen, setIsOpen] = createSignal(false);
  render(() => (
    <Scrolls>
      <section>
        <p>Rows</p>
        <Show when={isOpen()}>
          <Sheet title="Edit" onClose={() => setIsOpen(false)}>
            Values
          </Sheet>
        </Show>
      </section>
    </Scrolls>
  ));
  const fades = () => screen.getByText("Rows").closest("[data-more]") !== null;
  /** The browser says what changed in a page right after whatever changed it. */
  const open = async (now: boolean) => {
    setIsOpen(now);
    flush();
    await Promise.resolve();
  };
  await open(true);
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(fades()).toBe(false);
  await open(false);
  expect(fades()).toBe(true);
  await open(true);
  expect(fades()).toBe(false);
});
