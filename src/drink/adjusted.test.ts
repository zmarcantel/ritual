import { createRoot, createSignal, flush } from "solid-js";
import { beforeEach, expect, test } from "vitest";
import { createAdjusted, type Adjusted } from "./adjusted.ts";

interface Tea {
  readonly id: string;
  readonly temperature: number;
  readonly flow: number;
}
let tea: Adjusted<Tea>;
let saved: () => Tea;
let choose: (id: string) => void;
function act(what: () => void) {
  what();
  flush();
}
beforeEach(() => {
  createRoot(() => {
    const [now, setNow] = createSignal<Tea>({ id: "green", temperature: 80, flow: 8 });
    saved = now;
    choose = (id) => void setNow((before) => ({ ...before, id }));
    tea = createAdjusted(
      now,
      (part) => void setNow((before) => ({ ...before, ...part })),
      ({ id }) => id,
    );
  });
  flush();
});

test("what's turned counts, and isn't saved until somebody says so", () => {
  act(() => tea.turn({ temperature: 77 }));
  expect([tea.now.temperature, saved().temperature, tea.isChanged]).toEqual([77, 80, true]);
  expect(tea.about("temperature")).toEqual({ was: 80, isUnsaved: true });
  expect(tea.about("flow")).toEqual({ was: undefined, isUnsaved: false });
  act(() => tea.save());
  expect([saved().temperature, tea.isChanged]).toEqual([77, false]);
});

test("turned back by hand, there's nothing to save", () => {
  act(() => tea.turn({ temperature: 77 }));
  act(() => tea.turn({ temperature: 80 }));
  expect(tea.isChanged).toBe(false);
  act(() => tea.save());
  expect(tea.undo).toBeUndefined();
});

test("undo takes back the last save, and it's unsaved again", () => {
  act(() => tea.turn({ temperature: 77 }));
  act(() => tea.save());
  act(() => tea.turn({ flow: 6 }));
  expect(tea.undo).toBeUndefined();
  act(() => tea.save());
  act(() => tea.undo?.());
  expect(saved()).toMatchObject({ temperature: 77, flow: 8 });
  expect([tea.now.flow, tea.isChanged, tea.undo]).toEqual([6, true, undefined]);
});

test("another tea begins with what's saved, and so does coming back", () => {
  act(() => tea.turn({ temperature: 77 }));
  act(() => choose("black"));
  expect(tea.now).toEqual({ id: "black", temperature: 80, flow: 8 });
  act(() => choose("green"));
  expect([tea.now.temperature, tea.isChanged]).toEqual([80, false]);
});
