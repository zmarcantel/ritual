import { flush } from "solid-js";
import { expect, test, vi } from "vitest";
import type { Transport } from "../decaid/transport.ts";
import { createCurves } from "./curves.ts";

const measurements = Array.from({ length: 100 }, (_, index) => ({
  machine: { timestamp: new Date(index * 250).toISOString(), pressure: 9, flow: 2 },
}));

test("each shot is only sent once, and the newest is the last", async () => {
  let ids = ["c", "b", "a"];
  const request = vi.fn<(route: string, options: { params?: { id: string } }) => Promise<unknown>>(
    async (route, options) => {
      if (route === "GET /api/v1/shots") return { type: "ok", body: { items: ids.map((id) => ({ id })) } };
      const id = options.params?.id;
      // Nothing was measured for this one.
      const body = id === "b" ? { id, measurements: [] } : { id, measurements };
      return { type: "ok", body };
    },
  );
  const curves = createCurves({ request } as unknown as Transport);
  expect(curves.all).toBeUndefined();
  await curves.ask(40);
  flush();
  expect(curves.all).toHaveLength(2);
  const [a, c] = curves.all!;
  const asked = () => request.mock.calls.flatMap(([, { params }]) => params?.id ?? []);
  expect(asked()).toEqual(["c", "b", "a"]);

  await curves.ask(40);
  flush();
  expect(curves.all![0]).toBe(a);
  expect(asked()).toHaveLength(3);
  ids = ["d", "c", "b"];
  await curves.ask(40);
  flush();
  expect(asked()).toEqual(["c", "b", "a", "d"]);
  expect(curves.all![0]).toBe(c);
  expect(curves.all).toHaveLength(2);
});

test("without any shots it says so, and without an answer it says nothing", async () => {
  const request = vi.fn<() => Promise<unknown>>(async () => ({ type: "unreachable" }));
  const curves = createCurves({ request } as unknown as Transport);
  await curves.ask(40);
  flush();
  expect(curves.all).toBeUndefined();
  request.mockResolvedValue({ type: "ok", body: { items: [] } });
  await curves.ask(40);
  flush();
  expect(curves.all).toEqual([]);
});
