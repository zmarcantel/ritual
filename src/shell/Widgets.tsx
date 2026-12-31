// What's in front of the picture while the machine sleeps. The guide's page on sleep has the layouts.

import { createMemo, For, Match, Show, Switch, type ParentProps } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { useTank } from "../drink/tank.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { hasOwnClock, widgetsOn, type Place, type Widget } from "../kitchen/screensaver.ts";
import { dayInWords } from "../kitchen/wake-ups.ts";
import { useStation } from "../station/context.ts";
import type { Stay } from "../theme/motion.ts";
import { createMinutes, minutesOf, timeOfDay, timeOnClock } from "./clock.ts";
import { PAGE, type ScreenSize } from "./screen-size.ts";
import { TankRing } from "./TankRing.tsx";
import { useWakeUps } from "./wake-ups.ts";
import styles from "./Widgets.module.css";

/** In px of the page. The same words in the same place all night would stay visible in some screens. */
const DRIFT = 12;
const DRIFT_STEPS = 8;
/** In mm. The tank's sensor measures no more than this. */
const FULL = 50;

interface Props extends ParentProps {
  /** What to fill. The widgets are drawn for one size and scaled to every other, as the rest of Ritual is. */
  readonly size: ScreenSize;
  /** Whether there's a picture behind them that has to be darker for them to be read. */
  readonly hasPicture: boolean;
  /** Whether the buttons that a tap brings are there. They're the `children`. */
  readonly tapped?: Stay;
  /** The name of the painting, which also comes with a tap. */
  readonly hasTitle?: boolean;
}

export function Widgets(props: Props) {
  const station = useStation();
  const wakeUps = useWakeUps();
  const tank = useTank();
  const { screensaver } = useKitchen();
  const now = createMinutes();
  const layout = () => screensaver.now.layout;
  const widgets = createMemo(() => widgetsOn(screensaver.now));
  const hasStrip = () => layout() === "low" || layout() === "wide";
  const isTapped = () => props.tapped === "there" || props.tapped === "leaving";
  const hasClock = () => hasOwnClock(layout()) || [...widgets().values()].includes("clock");
  /** With nothing but a picture, a tap says what time it is. */
  const bringsClock = () => layout() === "picture" && isTapped();
  const isWaterLow = () => station.machine !== undefined && wakeUps.next !== undefined && tank.needsFilling;
  const scale = () => Math.min(props.size.width / PAGE.width, props.size.height / PAGE.height);
  const drift = () => {
    const angle = ((now().getMinutes() % DRIFT_STEPS) / DRIFT_STEPS) * 2 * Math.PI;
    return `translate(${Math.round(Math.cos(angle) * DRIFT)}px, ${Math.round(Math.sin(angle) * DRIFT)}px)`;
  };
  const wakes = () => {
    if (!station.machine) return "The machine isn't connected";
    const { next } = wakeUps;
    if (!next) return undefined;
    const day = dayInWords(next, now());
    return `Wakes at ${timeOnClock(minutesOf(next))}${day === "today" ? "" : ` ${day}`}`;
  };
  const date = () => now().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const isCovered = (place: Place) => props.tapped === "there" && place === "topLeft" && props.hasTitle === true;
  /** Nobody should lose a widget by tapping, so the buttons go where there's room. */
  const buttonsAt = () => (!widgets().has("bottomRight") ? "corner" : layout() === "low" ? "line" : "middle");

  /** A warning takes the place of when it wakes. */
  const Status = () => (
    <Show when={isWaterLow()} fallback={<Show when={wakes()}>{(text) => <p>{text()}</p>}</Show>}>
      <Warning />
    </Show>
  );
  const Warning = () => (
    <p class={styles.warning}>
      <Icon name="water" size={26} isFilled />
      Water will be low at next wake
    </p>
  );
  const Clock = (clock: ParentProps) => (
    <div class={styles.clock}>
      <time>{timeOfDay(now())}</time>
      {clock.children}
      <Status />
    </div>
  );
  const Water = () => (
    <Show when={tank.level !== undefined && { mm: `${Math.round(tank.level)}mm`, share: tank.level / FULL }}>
      {(level) => (
        <div class={styles.round}>
          <div class={styles.drawing}>
            <TankRing filled={tank.filled === undefined ? level().share : tank.filled / 100} />
          </div>
          <div>
            <b>{tank.filled === undefined ? level().mm : `${tank.filled}%`}</b>
            <p>{tank.filled === undefined ? "of water" : `${level().mm} of water`}</p>
          </div>
        </div>
      )}
    </Show>
  );
  const One = (one: { readonly widget: Widget; readonly place: Place }) => (
    <Switch>
      <Match when={one.widget === "clock"}>
        <Clock>
          <Show when={one.place !== "wide"}>
            <p>{date()}</p>
          </Show>
        </Clock>
      </Match>
      <Match when={one.widget === "water"}>
        <Water />
      </Match>
    </Switch>
  );

  return (
    <div
      class={styles.page}
      data-layout={layout()}
      style={{
        width: `${props.size.width / scale()}px`,
        height: `${props.size.height / scale()}px`,
        transform: `scale(${scale()})`,
        "--shade-top": `${screensaver.now.shadeTop / 100}`,
        "--shade-bottom": `${screensaver.now.shadeBottom / 100}`,
      }}
    >
      <Show when={props.hasPicture && layout() === "center"}>
        <div class={styles.dim} />
      </Show>
      <div class={styles.drifts} style={{ transform: drift() }}>
        <Show when={props.hasPicture}>
          <For each={[...widgets().keys()].filter((place) => place !== "wide")}>
            {(place) => <div class={styles.shade} data-place={place} />}
          </For>
        </Show>
        <Show when={props.hasPicture && isTapped()}>
          <div
            class={styles.shade}
            data-place="buttons"
            data-at={buttonsAt()}
            data-leaving={props.tapped === "leaving"}
          />
        </Show>
        <Show when={hasStrip()}>
          <div class={styles.strip} data-shaded={props.hasPicture} />
        </Show>
        <Show when={hasOwnClock(layout())}>
          <div class={styles.main}>
            <Clock />
          </div>
        </Show>
        <For each={[...widgets()]} keyed={([place, widget]) => `${place} ${widget}`}>
          {(entry) => (
            <div class={styles.place} data-place={entry()[0]} data-covered={isCovered(entry()[0])}>
              <One place={entry()[0]} widget={entry()[1]} />
            </div>
          )}
        </For>
        <Show when={bringsClock() && !isWaterLow()}>
          <div class={styles.shade} data-place="bottomLeft" data-leaving={props.tapped === "leaving"} />
          <div class={styles.place} data-place="bottomLeft" data-leaving={props.tapped === "leaving"}>
            <Clock />
          </div>
        </Show>
        {/* Without a clock, it has a place of its own, and stays there when a tap brings a clock. */}
        <Show when={!hasClock() && isWaterLow()}>
          <Show when={props.hasPicture && !hasStrip()}>
            <div class={styles.shade} data-place="alone" />
          </Show>
          <div class={styles.alone}>
            <Show when={bringsClock()}>
              <time data-leaving={props.tapped === "leaving"}>{timeOfDay(now())}</time>
            </Show>
            <Warning />
          </div>
        </Show>
      </div>
      <div class={styles.buttons} data-at={buttonsAt()} data-above-warning={!hasClock() && isWaterLow()}>
        {props.children}
      </div>
    </div>
  );
}
