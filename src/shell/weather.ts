// The weather, for its widget. Each source answers in Ritual's own words, so that another can be added for a part of the world.

import { createContext, createEffect, createSignal, onCleanup, useContext } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { WeatherPlace } from "../kitchen/screensaver.ts";
import { openMeteo } from "./open-meteo.ts";

export type Sky = "clear" | "partly" | "cloudy" | "rain" | "snow" | "storm";
export interface Moment {
  /** In °C: now, and the warmest of a day. */
  readonly temperature: number;
  readonly sky: Sky;
}
export interface Forecast {
  /** When it was asked for, in ms. */
  readonly at: number;
  readonly now: Moment & { readonly isNight: boolean };
  /** From tomorrow on. */
  readonly days: readonly (Moment & { readonly date: number })[];
}
export interface FoundPlace extends WeatherPlace {
  /** To tell it from others of the same name: "New Hampshire, United States". */
  readonly where: string;
}
export interface WeatherSource {
  forecast(place: WeatherPlace): Promise<Forecast | undefined>;
  find(name: string): Promise<readonly FoundPlace[] | undefined>;
}

export interface Weather {
  readonly forecast: Forecast | undefined;
  /** Asks now and then for as long as somebody can see it. Returns how to stop. */
  watch(): () => void;
  find: WeatherSource["find"];
}

export const ASK_AGAIN_MS = 30 * 60_000;
/** Without an answer for this long, it could be wrong, so there's none. */
export const TOO_OLD_MS = 3 * 60 * 60_000;

export function createWeather({ screensaver }: Kitchen, source: WeatherSource = openMeteo): Weather {
  const [watching, setWatching] = createSignal(0);
  const [latest, setLatest] = createSignal<{ readonly place: string; readonly forecast: Forecast }>();
  const keyOf = (place: WeatherPlace | undefined) => place && `${place.latitude} ${place.longitude}`;
  let known: ReturnType<typeof latest>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (now: typeof known) => {
    known = now;
    setLatest(now);
  };
  async function ask(place: WeatherPlace, key: string, isWanted: () => boolean): Promise<void> {
    const isRecent = known?.place === key && Date.now() - known.forecast.at < ASK_AGAIN_MS;
    if (!isRecent) {
      const forecast = await source.forecast(place);
      if (!isWanted()) return;
      if (forecast) show({ place: key, forecast });
      else if (known && Date.now() - known.forecast.at >= TOO_OLD_MS) show(undefined);
    }
    timer = setTimeout(() => void ask(place, key, isWanted), ASK_AGAIN_MS);
  }
  createEffect(
    () => (watching() > 0 ? screensaver.now.weatherPlace : undefined),
    (place) => {
      const key = keyOf(place);
      if (!place || !key) return;
      let isWanted = true;
      void ask(place, key, () => isWanted);
      return () => {
        isWanted = false;
        clearTimeout(timer);
      };
    },
  );
  onCleanup(() => clearTimeout(timer));
  return {
    get forecast() {
      const now = latest();
      return now && now.place === keyOf(screensaver.now.weatherPlace) ? now.forecast : undefined;
    },
    watch() {
      setWatching((count) => count + 1);
      return () => setWatching((count) => count - 1);
    },
    find: (name) => source.find(name),
  };
}

export const WeatherContext = createContext<Weather>();
export const useWeather = (): Weather => useContext(WeatherContext);
