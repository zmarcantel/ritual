import { expect, test } from "vitest";
import { processesOf, roastOf } from "./coffee-groups.ts";

test.for([
  ["Light", "Light"],
  ["medium light", "Medium-light"],
  ["Light to medium", "Medium-light"],
  ["MEDIUM", "Medium"],
  ["City", "Medium"],
  ["Full city+", "Medium-dark"],
  ["medium/dark", "Medium-dark"],
  ["French Roast", "Dark"],
  ["Omni", "Other"],
  ["Light and dark", "Other"],
  [" ", "Not set"],
  [undefined, "Not set"],
] as const)("a roast of %s is %s", ([text, roast]) => {
  expect(roastOf(text)).toBe(roast);
});

test.for([
  ["Washed", ["Washed"]],
  ["Fully washed", ["Washed"]],
  ["Anaerobic natural", ["Anaerobic", "Natural"]],
  ["Carbonic Maceration Washed", ["Anaerobic", "Washed"]],
  ["Pulped natural", ["Honey"]],
  ["Red honey", ["Honey"]],
  ["Semi-washed", ["Other"]],
  ["Washed, natural", ["Washed", "Natural"]],
  ["Koji", ["Other"]],
  ["", ["Not set"]],
  [undefined, ["Not set"]],
] as const)("a process of %s is %s", ([text, processes]) => {
  expect(processesOf(text)).toEqual(processes);
});
