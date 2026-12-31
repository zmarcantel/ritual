import { expect, test } from "vitest";
import { FIRST_SCREENSAVER, readScreensaver, widgetsOn, withWidget, type Screensaver } from "./screensaver.ts";

const read = (kept: object) => readScreensaver({ ...kept }, FIRST_SCREENSAVER);
const on = (now: Screensaver) => Object.fromEntries(widgetsOn(now));

test("the clock that somebody had before there were layouts is still where it was", () => {
  expect(read({ clock: "large" }).layout).toBe("center");
  expect(on(read({ clock: "small" }))).toEqual({ bottomLeft: "clock" });
  expect(read({ clock: "small" }).layout).toBe("corners");
  expect(read({ clock: "off" }).layout).toBe("picture");
  expect(read({ clock: "off", layout: "low" }).layout).toBe("low");
});

test("a place with something unknown has what it has at first, and the others keep theirs", () => {
  const { widgets } = read({ widgets: { topLeft: "water", bottomLeft: "moon" } });
  expect(widgets).toEqual({ ...FIRST_SCREENSAVER.widgets, topLeft: "water" });
});

test("nothing is there twice: a widget moves, also into a layout that has its own clock", () => {
  const corners = { ...FIRST_SCREENSAVER, layout: "corners" } as const;
  const moved = withWidget(corners, "topLeft", "clock");
  expect(on(moved)).toEqual({ topLeft: "clock" });
  expect(on({ ...moved, layout: "wide" })).toEqual({ wide: "clock" });
  expect(on({ ...corners, layout: "low" })).toEqual({});
  expect(on(withWidget(moved, "topLeft", "none"))).toEqual({});
});
