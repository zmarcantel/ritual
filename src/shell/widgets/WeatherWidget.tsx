import { For, onSettled, Show } from "solid-js";
import { useUnits } from "../../components/units.ts";
import { useKitchen } from "../../kitchen/kitchen.ts";
import { useWeather, type Moment } from "../weather.ts";
import { SkyPicture } from "./SkyPicture.tsx";
import styles from "./WeatherWidget.module.css";

interface Column extends Moment {
  readonly name: string;
  readonly isNight: boolean;
}

/** Now and tomorrow, or a few days where there's room. */
export function WeatherWidget(props: { readonly isWide: boolean }) {
  const units = useUnits();
  const weather = useWeather();
  const { screensaver } = useKitchen();
  /** Rounded as it's shown, or 20.4°C would be 68°F. */
  const wholeDegrees = (temperature: number) =>
    Math.round(units.shown("temperature", temperature)) + units.name("temperature");
  onSettled(() => weather.watch());
  const columns = (): readonly Column[] | undefined => {
    const { forecast } = weather;
    if (!forecast) return undefined;
    const days = forecast.days.slice(0, props.isWide ? 3 : 1).map((day, index) => ({
      ...day,
      name: index === 0 ? "Tomorrow" : new Date(day.date).toLocaleDateString("en-US", { weekday: "long" }),
      isNight: false,
    }));
    return [{ ...forecast.now, name: "Now" }, ...days];
  };
  return (
    <Show
      when={columns()}
      fallback={
        <Show when={!screensaver.now.weatherPlace}>
          <p>No city for the weather yet</p>
        </Show>
      }
    >
      {(all) => (
        <div class={styles.weather}>
          <For each={all()}>
            {(column) => (
              <div class={styles.column}>
                <SkyPicture sky={column.sky} isNight={column.isNight} />
                <b>
                  <span>{wholeDegrees(column.temperature)}</span>
                </b>
                <p>{column.name}</p>
              </div>
            )}
          </For>
        </div>
      )}
    </Show>
  );
}
