import { expect, test } from "vitest";
import { curveOf } from "./profile-curve.ts";

test("a step goes to its target at once, or little by little", () => {
  const steps = [
    { controls: "pressure", target: 2, isGradual: false, seconds: 10 },
    { controls: "pressure", target: 10, isGradual: false, seconds: 10 },
    { controls: "pressure", target: 5, isGradual: true, seconds: 20 },
  ] as const;
  expect(curveOf(steps, 400, 100)).toEqual({ pressure: "M0 80H100V0H200L400 50", flow: "" });
});

test("pressure and flow have a line each, with a gap while the other is in control", () => {
  const steps = [
    { controls: "flow", target: 4, isGradual: false, seconds: 1 },
    { controls: "pressure", target: 9, isGradual: true, seconds: 2 },
    { controls: "flow", target: 2, isGradual: true, seconds: 1 },
  ] as const;
  expect(curveOf(steps, 40, 10)).toEqual({ flow: "M0 6H10M30 8H40", pressure: "M10 1H30" });
});

test("one with a very high flow still fits", () => {
  const steps = [{ controls: "flow", target: 20, isGradual: false, seconds: 0 }] as const;
  expect(curveOf(steps, 40, 10)).toEqual({ flow: "M0 0H0", pressure: "" });
});
