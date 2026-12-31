import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Icon } from "../components/Icon.tsx";
import { useTank } from "../drink/tank.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { dayInWords } from "../kitchen/wake-ups.ts";
import { isGray, nightOf } from "../kitchen/screensaver.ts";
import { useFastEnough } from "../patterns/fast-enough.ts";
import { PatternCanvas } from "../patterns/PatternCanvas.tsx";
import { paintingWith } from "../pictures/paintings.ts";
import { useStation } from "../station/context.ts";
import type { PhotoId, Photos } from "../station/photos.ts";
import { createStay } from "../theme/motion.ts";
import { toned } from "../theme/tone.ts";
import type { Sleeping } from "./asleep.ts";
import { createMinutes, minutesOf, timeOfDay, timeOnClock } from "./clock.ts";
import styles from "./SleepScreen.module.css";
import { createTaps } from "./taps.ts";
import { useWakeUps } from "./wake-ups.ts";

interface Picture {
  readonly id: PhotoId;
  readonly source: string;
}

/** In px. The same words in the same place all night would stay visible in some screens. */
const DRIFT = 12;
const DRIFT_STEPS = 8;

/** What's on the tablet while the machine sleeps, unless the screensaver is off. */
export function SleepScreen(props: { readonly sleeping: Sleeping }) {
  const station = useStation();
  const wakeUps = useWakeUps();
  const tank = useTank();
  const { screensaver, paintings } = useKitchen();
  const now = createMinutes();
  let page!: HTMLElement;
  const isAsking = () => props.sleeping.screen === "asking";
  /** What a tap brought goes by itself, so it fades. */
  const choices = createStay(isAsking);
  const clock = () => (screensaver.now.clock === "off" && choices() !== "gone" ? "small" : screensaver.now.clock);
  const isClockLeaving = () => screensaver.now.clock === "off" && choices() === "leaving" && !isWaterLow();
  const waking = createCommand(async () => (await station.machine?.wake()) ?? { type: "unreachable" });
  const taps = createTaps({
    onTap: () => props.sleeping.ask(),
    onDoubleTap: () => {
      // So that it's clear that something is happening, and what went wrong if it doesn't.
      props.sleeping.ask();
      waking.run();
    },
  });
  /** The second tap of two can land on a button that the first one brought. */
  const unlessDouble = (act: () => void) => () => {
    if (!taps.wasDouble()) act();
  };

  onSettled(() => page.focus());
  const fastEnough = useFastEnough();
  /** Another tablet may have chosen it, and this one be too slow. Then it's black. */
  const hasPattern = () => screensaver.now.shows === "pattern" && fastEnough.isFast === true;
  createEffect(
    () => screensaver.now.shows,
    (shows) => {
      if (shows === "pattern") void fastEnough.check();
    },
  );

  const source = createMemo((): Photos | undefined => {
    const { shows } = screensaver.now;
    return shows === "photos"
      ? station.photos
      : shows === "paintings"
        ? station.paintings
        : shows === "link"
          ? station.linked
          : undefined;
  });
  /** It follows from the time, so that it's the same one after a restart. */
  const photo = createMemo((): PhotoId | undefined => {
    const kept = source()?.all ?? [];
    // Those that aren't in the list are on their way in or out.
    const all =
      screensaver.now.shows === "paintings"
        ? paintings.now.shown.map((each) => each.photo).filter((id) => kept.includes(id))
        : kept;
    if (all.length === 0) return undefined;
    const turn = Math.floor(now().getTime() / (screensaver.now.photoTime * 60_000));
    return all[turn % all.length];
  });
  /** The one that's there, and below it the one that it covers. */
  const [pictures, setPictures] = createSignal<readonly Picture[]>([]);
  createEffect(
    () => ({ id: photo(), photos: source() }),
    ({ id, photos }) => {
      if (!id || !photos) return void setPictures([]);
      let isOld = false;
      void photos.read(id, "large").then((source) => {
        if (!isOld && source) setPictures((before) => [...before.slice(-1), { id, source }]);
      });
      return () => {
        isOld = true;
      };
    },
  );

  /** What the painting is that's there now. */
  const painting = () => {
    const id = screensaver.now.shows === "paintings" ? photo() : undefined;
    const shown = paintings.now.shown.find((each) => each.photo === id);
    return shown && paintingWith(shown.painting);
  };
  const words = () => {
    if (!station.machine) return "The machine isn't connected";
    const { next } = wakeUps;
    if (!next) return undefined;
    const day = dayInWords(next, now());
    return `Wakes at ${timeOnClock(minutesOf(next))}${day === "today" ? "" : ` ${day}`}`;
  };
  /** It takes the place of when it wakes, and is there without a clock too. */
  const isWaterLow = () => station.machine !== undefined && wakeUps.next !== undefined && tank.needsFilling;
  const drift = () => {
    const angle = ((now().getMinutes() % DRIFT_STEPS) / DRIFT_STEPS) * 2 * Math.PI;
    return `translate(${Math.round(Math.cos(angle) * DRIFT)}px, ${Math.round(Math.sin(angle) * DRIFT)}px)`;
  };

  return (
    <main
      class={styles.screen}
      style={toned("home")}
      data-clock={clock()}
      data-in-the-middle={screensaver.now.clock === "off" && isWaterLow()}
      data-photo={pictures().length > 0}
      data-gray={isGray(screensaver.now, now(), nightOf(station.options.now))}
      aria-label="Asleep"
      tabindex="-1"
      ref={page}
      onKeyDown={(event) => event.target === event.currentTarget && props.sleeping.ask()}
      {...taps.handlers}
    >
      <For each={pictures()} keyed={({ id }) => id}>
        {(picture) => <img class={styles.photo} src={picture().source} alt="" decoding="sync" draggable="false" />}
      </For>
      <Show when={hasPattern()}>
        <div class={styles.pattern}>
          <PatternCanvas
            name={screensaver.now.pattern}
            speed={screensaver.now.patternSpeed}
            isGray={isGray(screensaver.now, now(), nightOf(station.options.now))}
          />
        </div>
      </Show>
      <Show when={clock() !== "off" || isWaterLow()}>
        <div class={styles.shade} data-leaving={isClockLeaving()} />
        <div class={styles.words} data-leaving={isClockLeaving()} style={{ transform: drift() }}>
          <Show when={clock() !== "off"}>
            <time>{timeOfDay(now())}</time>
          </Show>
          <Show when={isWaterLow()} fallback={<Show when={words()}>{(text) => <p>{text()}</p>}</Show>}>
            <p class={styles.water}>
              <Icon name="water" size={26} isFilled />
              Water will be low at next wake
            </p>
          </Show>
        </div>
      </Show>
      <Show when={choices() !== "gone" && painting()}>
        {(now) => (
          <p class={styles.painting} data-leaving={choices() === "leaving"}>
            <b>{now().title}</b>
            {now().artist}, {now().year}
          </p>
        )}
      </Show>
      <Show when={choices() !== "gone"}>
        <div class={styles.choices} data-leaving={choices() === "leaving"}>
          <Show when={waking.problem()}>{(problem) => <p role="alert">{problem()}</p>}</Show>
          <Show when={station.machine}>
            <MainButton onPress={unlessDouble(waking.run)}>
              {waking.isBusy() ? "Waking…" : "Wake the machine"}
            </MainButton>
          </Show>
          <div class={styles.open}>
            <Pill onPress={unlessDouble(() => props.sleeping.leave())}>Just open Ritual</Pill>
          </div>
          <Show when={station.machine}>
            <small>A double tap wakes it too</small>
          </Show>
        </div>
      </Show>
    </main>
  );
}
