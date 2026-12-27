// All of Ritual, against the mock, on a screen that shows everything there is to know. `Drinks.test.tsx` has the tablet.

import { fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { MachineOptions } from "../test/mock/devices/machine.ts";
import type { GatewayMode } from "../test/mock/devices/shots.ts";
import { MockDecaid } from "../test/mock/server/server.ts";
import { celsius } from "../test/mock/server/units.ts";
import { simulate } from "../test/mock/simulate.ts";
import { reach, reachOnPage, stopRitualsClock } from "../test/simulation.ts";
import { App } from "./App.tsx";
import { createTransport, type Transport } from "./decaid/transport.ts";
import { WELCOMED_KEY } from "./screens/welcomed.ts";
import { StationContext } from "./station/context.ts";
import { createStation, type Station } from "./station/station.ts";

let mock: MockDecaid;
let transport: Transport;
let station: Station;
beforeEach(async () => {
  stopRitualsClock();
  localStorage.setItem(WELCOMED_KEY, "yes");
  // Upright.
  vi.stubGlobal("innerWidth", 744);
  vi.stubGlobal("innerHeight", 1133);
  mock = await MockDecaid.start();
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.useRealTimers();
});

/** `broken` changes the Station before the screen gets it. */
function open(gatewayMode: GatewayMode, options?: MachineOptions, broken = (real: Station) => real) {
  const decaid = simulate(mock, options);
  decaid.settings.service.state.gatewayMode = gatewayMode;
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  render(() => (
    <StationContext value={broken(station)}>
      <App />
    </StationContext>
  ));
  return decaid;
}
const button = (name: string) => screen.queryByRole("button", { name });
const status = () => screen.queryByRole("status")?.textContent;
const reachStatus = (text: string) => reachOnPage(mock, () => status() === text);

test("a shot from the screen, which stops at its weight", async () => {
  open("tracking", { groupHeadController: false });
  expect(status()).toBe("Looking for Decaid…");
  await reachStatus("Ready");
  await reachOnPage(mock, () => button("Start espresso") !== null);
  fireEvent.click(button("Start espresso")!);
  await reachStatus("Espresso: pouring");
  // While it's making something, all there is to do is stop it.
  expect(button("Stop")).toBeEnabled();
  expect(button("Start espresso")).toBeNull();
  await reachStatus("Ready");
  const weight = screen.getByText("Weight").nextElementSibling?.textContent;
  expect(weight).toMatch(/^3\d\.\d g$/);
  expect(button("Start espresso")).not.toBeNull();
});

test("with a group head controller there's no Start button, but there's a Stop button", async () => {
  const decaid = open("tracking");
  await reachStatus("Ready");
  expect(screen.getByText("Tap the group head to start.")).toBeVisible();
  expect(screen.queryByRole("button", { name: /^Start/ })).toBeNull();
  decaid.machine.service.tapGroupHead("espresso");
  await reachStatus("Espresso: pouring");
  // A shot that nobody stops ends too, but much later than this.
  fireEvent.click(button("Stop")!);
  await reachOnPage(mock, () => status() !== "Espresso: pouring");
  expect(decaid.scale.service.weight).toBeLessThan(10);
  await reachStatus("Ready");
});

test("a sleeping machine can be woken, and nothing else", async () => {
  open("tracking");
  await reachStatus("Ready");
  fireEvent.click(button("Sleep")!);
  await reachStatus("Asleep");
  expect(button("Stop")).toBeNull();
  fireEvent.click(button("Wake")!);
  await reachStatus("Ready");
});

test("the battery is hidden for a scale that doesn't say", async () => {
  const decaid = open("tracking");
  await reachOnPage(mock, () => screen.queryByText("Battery")?.nextElementSibling?.textContent === "100%");
  decaid.scale.service.state.battery = null;
  await reachOnPage(mock, () => screen.queryByText("Battery") === null);
  expect(screen.getByText("Weight")).toBeVisible();
});

test.for([
  ["disabled", /its own screen would cover Ritual/],
  ["full", /wouldn't stop a shot/],
] as const)("in the mode %s there's only a way out of it", async ([mode, why]) => {
  const decaid = open(mode);
  await reachOnPage(
    mock,
    () => screen.queryByRole("heading", { name: "Ritual needs Decaid's tracking mode" }) !== null,
  );
  expect(screen.getByText(why)).toBeVisible();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  fireEvent.click(button("Switch to tracking")!);
  await reachStatus("Ready");
  expect(decaid.settings.service.state.gatewayMode).toBe("tracking");
});

test("when the connection is lost, it says so instead of showing old readings", async () => {
  open("tracking");
  await reachStatus("Ready");
  await mock.close();
  await reachStatus("The connection to Decaid was lost. Trying again…");
  expect(screen.queryByText("Weight")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

/** `real`, but with `name` read through `get`. Everything else stays live. */
function withGetter<T extends object, K extends keyof T>(real: T, name: K, get: () => T[K]): T {
  return Object.create(real, { [name]: { get } }) as T;
}
const mistake = (): never => {
  throw new Error("a mistake");
};

test("sensors and grinders are listed, with what they last said", async () => {
  const decaid = open("tracking");
  await reachStatus("Ready");
  expect(screen.getByText("No sensors.")).toBeVisible();
  decaid.sensors.service.addBasket("basket").temperature = celsius(93);
  decaid.grinder.service.connect("grinder").state = "grinding";
  await reachOnPage(mock, () => row("temperature") === "93" && screen.queryByText("grinding") !== null);
  decaid.sensors.service.state.baskets.get("basket")!.temperature = celsius(94);
  await reachOnPage(mock, () => row("temperature") === "94");
});

/** The Station, but with a machine whose water level is broken. */
const withoutWater = (real: Station) =>
  withGetter(real, "machine", () => real.machine && withGetter(real.machine, "water", mistake));
const row = (name: string) => screen.queryByText(name)?.nextElementSibling?.textContent ?? "";

test("one number that can't be shown leaves the others live", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  open("tracking", {}, (real) =>
    withGetter(real, "machine", () => {
      const { machine } = real;
      return (
        machine &&
        withGetter(machine, "readings", () => machine.readings && withGetter(machine.readings, "pressure", mistake))
      );
    }),
  );
  await reachStatus("Ready");
  expect(row("Pressure")).toBe("Unavailable");
  expect(row("Group")).toMatch(/°C/);
  expect(log).toHaveBeenCalledWith("Pressure can't be shown:", new Error("a mistake"));
  log.mockRestore();
});

test("when a whole section can't be shown, the weight stays live and Stop works", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const decaid = open("tracking", {}, withoutWater);
  await reachOnPage(mock, () => screen.queryByText("Tap the group head to start.") !== null);
  expect(screen.getByLabelText("Machine")).toHaveTextContent("MachineUnavailable");
  decaid.machine.service.tapGroupHead("espresso");
  await reachOnPage(mock, () => parseFloat(row("Weight")) > 2);
  fireEvent.click(button("Stop")!);
  await reachOnPage(mock, () => screen.queryByText("Tap the group head to start.") !== null);
  expect(decaid.scale.service.weight).toBeLessThan(10);
  expect(log).toHaveBeenCalledWith("Machine can't be shown:", new Error("a mistake"));
  log.mockRestore();
});

test("an error that nothing else catches still leaves a way to stop the machine", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const decaid = open("tracking", {}, (real) => withGetter(real, "connection", mistake));
  expect(screen.getByRole("heading")).toHaveTextContent("Something went wrong in Ritual");
  expect(button("Restart Ritual")).toBeEnabled();
  expect(log).toHaveBeenCalledWith("Ritual failed:", new Error("a mistake"));

  await reach(mock, () => station.machine?.readings);
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => (station.scale?.readings?.weight ?? 0) > 2);
  fireEvent.click(button("Stop the machine")!);
  await reach(mock, () => station.machine?.readings?.state.type === "ready");
  expect(decaid.scale.service.weight).toBeLessThan(10);
  log.mockRestore();
});
