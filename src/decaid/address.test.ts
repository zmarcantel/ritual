import { expect, test } from "vitest";
import { decaidAddress } from "./address.ts";

const page = (url: string) => new URL(url);

test("an installed skin finds the API on the same tablet, on Decaid's own port", () => {
  expect(decaidAddress(page("http://192.168.1.20:24800/"), false)).toEqual({
    http: "http://192.168.1.20:8080",
    ws: "ws://192.168.1.20:8080",
  });
});

test("in development, it's wherever the page is, so that the dev server passes it on", () => {
  expect(decaidAddress(page("http://localhost:5173/"), true)).toEqual({
    http: "http://localhost:5173",
    ws: "ws://localhost:5173",
  });
});

test("a secure page needs secure connections", () => {
  expect(decaidAddress(page("https://ritual.example/"), true)).toEqual({
    http: "https://ritual.example",
    ws: "wss://ritual.example",
  });
});
