import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { isGray, nightOf } from "../kitchen/screensaver.ts";
import { useFastEnough } from "../patterns/fast-enough.ts";
import { PatternCanvas } from "../patterns/PatternCanvas.tsx";
import { paintingWith } from "../pictures/paintings.ts";
import { useStation } from "../station/context.ts";
import type { PhotoId, Photos } from "../station/photos.ts";
import { createStay } from "../theme/motion.ts";
import { toned } from "../theme/tone.ts";
import type { Sleeping } from "./asleep.ts";
import { createMinutes } from "./clock.ts";
import { createScreenSize } from "./fit.ts";
import styles from "./SleepScreen.module.css";
import { createTaps } from "./taps.ts";
import { Widgets } from "./Widgets.tsx";

interface Picture {
  readonly id: PhotoId;
  readonly source: string;
}

/** What's on the tablet while the machine sleeps, unless the screensaver is off. */
export function SleepScreen(props: { readonly sleeping: Sleeping }) {
  const station = useStation();
  const { screensaver, paintings } = useKitchen();
  const now = createMinutes();
  const size = createScreenSize();
  let page!: HTMLElement;
  const isAsking = () => props.sleeping.screen === "asking";
  /** What a tap brought goes by itself, so it fades. */
  const choices = createStay(isAsking);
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
  const isGrayNow = () => isGray(screensaver.now, now(), nightOf(station.options.now));

  return (
    <main
      class={styles.screen}
      style={toned("home")}
      data-photo={pictures().length > 0}
      data-gray={isGrayNow()}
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
          <PatternCanvas name={screensaver.now.pattern} speed={screensaver.now.patternSpeed} isGray={isGrayNow()} />
        </div>
      </Show>
      <Widgets size={size()} hasPicture={pictures().length > 0} tapped={choices()} hasTitle={painting() !== undefined}>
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
      </Widgets>
      <Show when={choices() !== "gone" && painting()}>
        {(now) => (
          <p class={styles.painting} data-leaving={choices() === "leaving"}>
            <b>{now().title}</b>
            {now().artist}, {now().year}
          </p>
        )}
      </Show>
    </main>
  );
}
