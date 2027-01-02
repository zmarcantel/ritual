// https://open-meteo.com: the whole world, without a key. It's free for what isn't sold, and wants a link beside its data.

import { isParts, type Parts } from "../kitchen/kept.ts";
import type { FoundPlace, Sky, WeatherSource } from "./weather.ts";

export const LONGEST_MS = 15_000;
const DAYS = 4;

async function get(address: string, query: Readonly<Record<string, string>>): Promise<Parts | undefined> {
  // `AbortSignal.timeout` would do this, but the oldest tablets don't have it.
  const controller = new AbortController();
  const limit = setTimeout(() => controller.abort(), LONGEST_MS);
  try {
    const url = `${address}?${new URLSearchParams(query).toString()}`;
    const response = await fetch(url, { signal: controller.signal });
    const body: unknown = response.ok ? await response.json() : undefined;
    return isParts(body) ? body : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(limit);
  }
}

/** The WMO's numbers for the weather. */
export function skyOf(code: number): Sky {
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  // Fog too.
  if (code < 50) return "cloudy";
  if (code >= 95) return "storm";
  return (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" : "rain";
}

const numbersIn = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

export const openMeteo: WeatherSource = {
  async forecast({ latitude, longitude }) {
    const body = await get("https://api.open-meteo.com/v1/forecast", {
      latitude: String(latitude),
      longitude: String(longitude),
      current: "temperature_2m,weather_code,is_day",
      daily: "weather_code,temperature_2m_max",
      timezone: "auto",
      forecast_days: String(DAYS),
    });
    const { current, daily } = body ?? {};
    if (!isParts(current) || !isParts(daily)) return undefined;
    const { temperature_2m: temperature, weather_code: code, is_day: isDay } = current;
    if (typeof temperature !== "number" || typeof code !== "number") return undefined;
    const [highs, codes] = [numbersIn(daily.temperature_2m_max), numbersIn(daily.weather_code)];
    const days = numbersIn(daily.time).flatMap((time, index) => {
      const [high, sky] = [highs[index], codes[index]];
      if (typeof time !== "string" || typeof high !== "number" || typeof sky !== "number") return [];
      // Noon, so that it's that day whatever the time zone does.
      return [{ date: new Date(`${time}T12:00:00`).getTime(), temperature: high, sky: skyOf(sky) }];
    });
    return { at: Date.now(), now: { temperature, sky: skyOf(code), isNight: isDay === 0 }, days: days.slice(1) };
  },
  async find(name) {
    const body = await get("https://geocoding-api.open-meteo.com/v1/search", { name, count: "6", language: "en" });
    if (!body) return undefined;
    return numbersIn(body.results).flatMap((one): FoundPlace[] => {
      if (!isParts(one)) return [];
      const { name, latitude, longitude, admin1, country } = one;
      if (typeof name !== "string" || typeof latitude !== "number" || typeof longitude !== "number") return [];
      const where = [admin1, country].filter((part) => typeof part === "string" && part !== name).join(", ");
      return [{ name, latitude, longitude, where }];
    });
  },
};
