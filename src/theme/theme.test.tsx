import { flush } from "solid-js";
import { renderHook } from "@solidjs/testing-library";
import { afterEach, expect, test, vi } from "vitest";
import { createTheme } from "./theme.ts";

const open = () => renderHook(createTheme);
const shown = () => document.documentElement.dataset.theme;
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test("it's dark at first, and remembers a choice", () => {
  const first = open();
  expect(shown()).toBe("dark");
  first.result.toggle();
  flush();
  expect(shown()).toBe("light");
  first.cleanup();
  expect(open().result.theme).toBe("light");
});

test("something else that was stored is ignored", () => {
  localStorage.setItem("ritual.theme", "purple");
  expect(open().result.theme).toBe("dark");
});

test("it works where nothing can be stored", () => {
  const refuse = () => {
    throw new Error("not allowed");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
  const { result } = open();
  result.toggle();
  flush();
  expect(shown()).toBe("light");
});
