import { createSignal, For, onSettled, Show } from "solid-js";
import { Dropdown } from "../components/Dropdown.tsx";
import { Part } from "../components/Part.tsx";
import { Segments } from "../components/Segments.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  hasOwnClock,
  PLACES_OF,
  WIDGETS,
  widgetsOn,
  withWidget,
  type Layout,
  type Place,
  type Screensaver,
  type Widget,
} from "../kitchen/screensaver.ts";
import { createScreenSize } from "../shell/fit.ts";
import { Widgets } from "../shell/Widgets.tsx";
import { useStation } from "../station/context.ts";
import { KeptPicture } from "./KeptPicture.tsx";
import { Pill } from "../components/Pill.tsx";
import { Option } from "./Settings.tsx";
import { WeatherPlaceSheet } from "./WeatherPlaceSheet.tsx";
import styles from "./WidgetSettings.module.css";

const LAYOUT_CHOICES = [
  { value: "low", name: "Low" },
  { value: "wide", name: "Wide" },
  { value: "center", name: "Center" },
  { value: "corners", name: "Corners" },
  { value: "picture", name: "Picture" },
] as const;
const ABOUT: Readonly<Record<Layout, string>> = {
  low: "The clock below a line, and two corners",
  wide: "One widget below a line, and two corners",
  center: "A large clock, and two corners",
  corners: "Up to four, and the middle stays free",
  picture: "Only the picture. Warnings still come.",
};
/** For a screen reader. Everybody else sees it from where the menu is. */
const PLACE_NAMES: Readonly<Record<Place, string>> = {
  topLeft: "Top left",
  topRight: "Top right",
  bottomLeft: "Bottom left",
  bottomRight: "Bottom right",
  wide: "Below the line",
};
const WIDGET_NAMES: Readonly<Record<Widget, string>> = {
  clock: "Clock",
  water: "Water",
  cleaning: "Cleaning",
  coffee: "Coffee",
  insight: "Insights",
  weather: "Weather",
};
const NONE = { value: "none", name: "None" } as const;
const named = (value: Widget) => ({ value, name: WIDGET_NAMES[value] });
const CHOICES = [NONE, ...WIDGETS.map(named)];
const WITHOUT_CLOCK = CHOICES.filter(({ value }) => value !== "clock");

const CLOCK_FONTS = [
  { value: "geist", name: "Geist" },
  { value: "outfit", name: "Outfit" },
  { value: "fraunces", name: "Fraunces" },
  { value: "instrument", name: "Instrument Serif" },
  { value: "oswald", name: "Oswald" },
] as const;
const WIDGET_FONTS = [
  { value: "geist", name: "Geist" },
  { value: "newsreader", name: "Newsreader" },
  { value: "jetbrains", name: "JetBrains Mono" },
] as const;

/** In percent. */
const SHADE = { min: 0, max: 100, step: 5 };
const inWords = (shade: number) => (shade === 0 ? "None" : `${shade}%`);

export function WidgetSettings() {
  const { screensaver, cleanings } = useKitchen();
  const hasReminder = () => Object.keys(cleanings.now.reminders).length > 0;
  const change = (part: Partial<Screensaver>) => screensaver.change((now) => ({ ...now, ...part }));
  const layout = () => screensaver.now.layout;
  const shown = () => widgetsOn(screensaver.now);
  const hasPictures = () => screensaver.now.shows !== "black" && screensaver.now.shows !== "pattern";
  const hasAny = (side: "top" | "bottom") => [...shown().keys()].some((place) => place.startsWith(side));
  const has = (widget: Widget) => [...shown().values()].includes(widget);
  const [isChoosingPlace, setChoosingPlace] = createSignal(false);
  const hasStrip = () => layout() === "low" || layout() === "wide";
  return (
    <>
      <Part title="Widgets">
        <Preview />
        <Option name="Layout" about={ABOUT[layout()]}>
          <Segments
            label="Layout"
            choices={LAYOUT_CHOICES}
            chosen={layout()}
            onChoose={(layout) => change({ layout })}
          />
        </Option>
        <Show when={PLACES_OF[layout()].length > 0}>
          <div class={styles.places} data-layout={layout()}>
            <Show when={hasOwnClock(layout())}>
              <span class={styles.clock}>Clock</span>
            </Show>
            <For each={PLACES_OF[layout()]}>
              {(place) => (
                <Dropdown
                  label={PLACE_NAMES[place]}
                  choices={hasOwnClock(layout()) ? WITHOUT_CLOCK : CHOICES}
                  chosen={shown().get(place) ?? "none"}
                  onChoose={(widget) => screensaver.change((now) => withWidget(now, place, widget))}
                />
              )}
            </For>
          </div>
        </Show>
      </Part>
      <Part title="Widget options">
        <Show when={has("weather")}>
          <Option name="Weather for">
            {/* Open-Meteo asks for this link. */}
            <a class={styles.source} href="https://open-meteo.com/">
              Weather data by Open-Meteo.com
            </a>
            <Pill onPress={() => setChoosingPlace(true)}>{screensaver.now.weatherPlace?.name ?? "Choose a city"}</Pill>
          </Option>
          <Show when={isChoosingPlace()}>
            <WeatherPlaceSheet onClose={() => setChoosingPlace(false)} />
          </Show>
        </Show>
        <Show when={has("cleaning") && !hasReminder()}>
          <Option name="Cleaning reminders" about="Choose how often on the Clean tab, for each cleaning" />
        </Show>
        <Option name="Clock font">
          <Dropdown
            label="Clock font"
            choices={CLOCK_FONTS}
            chosen={screensaver.now.clockFont}
            onChoose={(clockFont) => change({ clockFont })}
          />
        </Option>
        <Option name="Widget font">
          <Dropdown
            label="Widget font"
            choices={WIDGET_FONTS}
            chosen={screensaver.now.widgetFont}
            onChoose={(widgetFont) => change({ widgetFont })}
          />
        </Option>
        <Show when={hasPictures() && hasAny("top")}>
          <Option name="Shade at the top" about="So that widgets can be read on a bright picture">
            <Stepper
              label="Shade at the top"
              value={screensaver.now.shadeTop}
              kind="none"
              write={inWords}
              range={SHADE}
              showsValue
              onChange={(shadeTop) => change({ shadeTop })}
            />
          </Option>
        </Show>
        <Show when={hasPictures() && (hasStrip() || hasAny("bottom"))}>
          <Option name="Shade at the bottom">
            <Stepper
              label="Shade at the bottom"
              value={screensaver.now.shadeBottom}
              kind="none"
              write={inWords}
              range={SHADE}
              showsValue
              onChange={(shadeBottom) => change({ shadeBottom })}
            />
          </Option>
        </Show>
      </Part>
    </>
  );
}

/** The real thing, only smaller. */
function Preview() {
  const { screensaver } = useKitchen();
  const { photos, paintings, linked } = useStation();
  const screen = createScreenSize();
  const [width, setWidth] = createSignal(0);
  let box!: HTMLDivElement;
  onSettled(() => void setWidth(box.clientWidth));
  const size = () => ({ width: width(), height: (width() * screen().height) / screen().width });
  const source = () => {
    const { shows } = screensaver.now;
    return shows === "photos" ? photos : shows === "paintings" ? paintings : shows === "link" ? linked : undefined;
  };
  const picture = () => {
    const from = source();
    const id = from?.all?.[0];
    return from && id && { from, id };
  };
  return (
    <div
      class={styles.preview}
      ref={box}
      style={{ height: `${size().height}px` }}
      data-gray={screensaver.now.gray === "always"}
      aria-hidden="true"
    >
      <Show when={picture()}>{(shown) => <KeptPicture of={shown().from} id={shown().id} size="large" />}</Show>
      <Show when={width() > 0}>
        <Widgets size={size()} hasPicture={picture() !== undefined} />
      </Show>
    </div>
  );
}
