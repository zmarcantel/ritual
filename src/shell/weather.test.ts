import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { LONGEST_MS, openMeteo, skyOf } from "./open-meteo.ts";
import { ASK_AGAIN_MS, createWeather, TOO_OLD_MS, type Forecast, type Weather, type WeatherSource } from "./weather.ts";

const BERLIN = { name: "Berlin", latitude: 52.52, longitude: 13.41 };
const OSLO = { name: "Oslo", latitude: 59.91, longitude: 10.75 };
const forecast = vi.fn<WeatherSource["forecast"]>();
let kitchen: Kitchen;
let weather: Weather;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 9) });
  forecast.mockReset();
  forecast.mockImplementation(async (): Promise<Forecast> => {
    return { at: new Date().getTime(), now: { temperature: 7, sky: "rain", isNight: false }, days: [] };
  });
  createRoot((end) => {
    dispose = end;
    const station = createFakeStation({ store: { all: { screensaver: { weatherPlace: BERLIN } } } });
    kitchen = createKitchen(station);
    weather = createWeather(kitchen, { forecast, find: async () => [] });
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
async function pass(ms: number) {
  flush();
  await vi.advanceTimersByTimeAsync(ms);
  flush();
}

test("nobody is asked before somebody can see it, and then every half hour", async () => {
  await pass(ASK_AGAIN_MS);
  expect(forecast).not.toHaveBeenCalled();
  const stop = weather.watch();
  await pass(0);
  expect(weather.forecast?.now.sky).toBe("rain");
  await pass(ASK_AGAIN_MS);
  expect(forecast).toHaveBeenCalledTimes(2);
  stop();
  await pass(3 * ASK_AGAIN_MS);
  expect(forecast).toHaveBeenCalledTimes(2);
});

test("somebody who looks again soon gets the same", async () => {
  weather.watch()();
  const stop = weather.watch();
  await pass(0);
  stop();
  await pass(60_000);
  weather.watch();
  await pass(0);
  expect(forecast).toHaveBeenCalledOnce();
});

test("without a network the last one stays for a while, and then there's none", async () => {
  weather.watch();
  await pass(0);
  forecast.mockResolvedValue(undefined);
  await pass(TOO_OLD_MS - ASK_AGAIN_MS);
  expect(weather.forecast).toBeDefined();
  await pass(ASK_AGAIN_MS);
  expect(weather.forecast).toBeUndefined();
});

test("another city never has the weather of the last one", async () => {
  weather.watch();
  await pass(0);
  let answer!: (now: Forecast | undefined) => void;
  forecast.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  kitchen.screensaver.change((now) => ({ ...now, weatherPlace: OSLO }));
  await pass(0);
  expect(forecast).toHaveBeenLastCalledWith(OSLO);
  expect(weather.forecast).toBeUndefined();
  answer({ at: new Date().getTime(), now: { temperature: -4, sky: "snow", isNight: true }, days: [] });
  await pass(0);
  expect(weather.forecast?.now.temperature).toBe(-4);
});

test("it reads what Open-Meteo says", async () => {
  const fetching = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetching);
  const answer = (body: object, init?: ResponseInit) => fetching.mockResolvedValueOnce(Response.json(body, init));
  answer({
    current: { temperature_2m: 7.3, weather_code: 61, is_day: 0 },
    daily: { time: ["2026-12-31", "2027-01-01"], weather_code: [80, 3], temperature_2m_max: [8.7, 5.6] },
  });
  const now = await openMeteo.forecast(BERLIN);
  expect(now?.now).toEqual({ temperature: 7.3, sky: "rain", isNight: true });
  expect(now?.days).toEqual([{ date: new Date(2027, 0, 1, 12).getTime(), temperature: 5.6, sky: "cloudy" }]);
  answer({ results: [{ ...BERLIN, admin1: "Berlin", country: "Germany" }, { name: "No place" }] });
  expect(await openMeteo.find("Berlin")).toEqual([{ ...BERLIN, where: "Germany" }]);
  // It leaves them out when it finds none.
  answer({});
  expect(await openMeteo.find("Qqq")).toEqual([]);
  answer({}, { status: 500 });
  expect(await openMeteo.find("Berlin")).toBeUndefined();
  fetching.mockRejectedValueOnce(new TypeError("no network"));
  expect(await openMeteo.forecast(BERLIN)).toBeUndefined();
});

test("each kind of weather has a picture", () => {
  expect([0, 2, 3, 45, 53, 66, 73, 81, 86, 95].map(skyOf)).toEqual([
    "clear",
    "partly",
    "cloudy",
    "cloudy",
    "rain",
    "rain",
    "snow",
    "rain",
    "snow",
    "storm",
  ]);
});

test("it gives up on an answer that takes too long, also on a tablet without `AbortSignal.timeout`", async () => {
  vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
    throw new TypeError("AbortSignal.timeout is not a function");
  });
  const fetched = vi.fn<typeof fetch>(
    (_, options) =>
      new Promise((_resolve, reject) => {
        options!.signal!.addEventListener("abort", () => reject(new Error("Given up")));
      }),
  );
  vi.stubGlobal("fetch", fetched);
  const settled = vi.fn<(answer: unknown) => void>();
  void openMeteo.forecast(BERLIN).then(settled);
  await pass(LONGEST_MS - 1);
  expect(fetched).toHaveBeenCalledOnce();
  expect(settled).not.toHaveBeenCalled();
  await pass(1);
  expect(settled).toHaveBeenCalledExactlyOnceWith(undefined);
  vi.restoreAllMocks();
});
