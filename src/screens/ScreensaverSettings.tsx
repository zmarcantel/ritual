import { createSignal, For, onSettled, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Slider } from "../components/Slider.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { nightOf, PATTERN_SPEEDS, type Screensaver } from "../kitchen/screensaver.ts";
import { useFastEnough } from "../patterns/fast-enough.ts";
import { PatternCanvas } from "../patterns/PatternCanvas.tsx";
import { PATTERN_NAMES, PATTERNS } from "../patterns/patterns.ts";
import { shrink } from "../pictures/shrink.ts";
import { timeOnClock } from "../shell/clock.ts";
import { useStation } from "../station/context.ts";
import { AS_THE_TABLET_WANTS } from "../station/display.ts";
import { MOST_PHOTOS, type PhotoId } from "../station/photos.ts";
import { LinkedPictures, Paintings } from "./GatheredPictures.tsx";
import { KeptPicture } from "./KeptPicture.tsx";
import styles from "./ScreensaverSettings.module.css";
import { Option } from "./Settings.tsx";

const PHOTO_TIMES = [
  { value: "1", name: "1min", minutes: 1 },
  { value: "10", name: "10min", minutes: 10 },
  { value: "60", name: "1h", minutes: 60 },
] as const;

/** In percent. */
const BRIGHTNESS = { min: 0, max: AS_THE_TABLET_WANTS, step: 5 };
const inWords = (brightness: number) =>
  brightness === 0 ? "Lowest" : brightness === AS_THE_TABLET_WANTS ? "Not dimmed" : `${brightness}%`;

const PATTERN = { value: "pattern", name: "Pattern" } as const;
const SHOWS = [
  { value: "paintings", name: "Paintings" },
  { value: "photos", name: "Photos" },
  { value: "link", name: "Link" },
  { value: "black", name: "Black" },
  { value: "off", name: "Off" },
] as const;

const PATTERN_CHOICES = PATTERN_NAMES.map((value) => ({ value, name: PATTERNS[value].name }));

const NEW_TIMES = [
  { value: "1", name: "Day", days: 1 },
  { value: "3", name: "3 days", days: 3 },
  { value: "7", name: "Week", days: 7 },
] as const;

const GRAYS = [
  { value: "always", name: "Always" },
  { value: "night", name: "At night" },
  { value: "never", name: "Never" },
] as const;

/** An option that doesn't go with what's chosen isn't there. */
export function ScreensaverSettings() {
  const { screensaver } = useKitchen();
  const station = useStation();
  const night = () => nightOf(station.options.now);
  const change = (part: Partial<Screensaver>) => screensaver.change((now) => ({ ...now, ...part }));
  const isFromElsewhere = () => screensaver.now.shows === "paintings" || screensaver.now.shows === "link";
  const hasPictures = () => screensaver.now.shows === "photos" || isFromElsewhere();
  const isOff = () => screensaver.now.shows === "off";
  const fastEnough = useFastEnough();
  // Only somebody who's here can choose a pattern, so nobody else has to wait for it.
  onSettled(() => void fastEnough.check());
  const isTooSlow = () => fastEnough.isFast === false;
  /** Another tablet may have chosen one, because the choice is for all of them. */
  const isWithout = () => screensaver.now.shows === "pattern" && isTooSlow();
  const about = () => {
    if (isOff()) return "Ritual stays open, and dims when nobody touches it";
    // It takes a few seconds, once.
    return screensaver.now.shows === "pattern" && fastEnough.isFast === undefined ? "Trying it on this tablet…" : "";
  };
  return (
    <>
      <Part title="While the machine sleeps">
        <Option name="Show" about={about()}>
          <Segments
            label="Show"
            choices={isTooSlow() ? SHOWS : [PATTERN, ...SHOWS]}
            chosen={screensaver.now.shows}
            onChoose={(shows) => change({ shows })}
          />
        </Option>
        <Show when={screensaver.now.shows === "pattern" && fastEnough.isFast}>
          <PatternChoice />
        </Show>
        <Show when={screensaver.now.shows === "photos"}>
          <PhotoList />
        </Show>
        <Show when={screensaver.now.shows === "paintings"}>
          <Paintings />
        </Show>
        <Show when={screensaver.now.shows === "link"}>
          <LinkedPictures />
        </Show>
        <Show when={hasPictures()}>
          <Option name="Next picture every">
            <Segments
              label="Next picture every"
              choices={PHOTO_TIMES}
              chosen={PHOTO_TIMES.find(({ minutes }) => minutes === screensaver.now.photoTime)?.value}
              onChoose={(value) =>
                change({ photoTime: PHOTO_TIMES.find((each) => each.value === value)?.minutes ?? 10 })
              }
            />
          </Option>
        </Show>
        <Show when={isFromElsewhere()}>
          <Option name="New ones every" about="They come while the machine sleeps">
            <Segments
              label="New ones every"
              choices={NEW_TIMES}
              chosen={NEW_TIMES.find(({ days }) => days === screensaver.now.newEvery)?.value}
              onChoose={(value) => change({ newEvery: NEW_TIMES.find((each) => each.value === value)?.days ?? 7 })}
            />
          </Option>
        </Show>
      </Part>
      <Part title="Look">
        <Show when={hasPictures() || screensaver.now.shows === "pattern"}>
          <Option name="Black and white">
            <Segments
              label="Black and white"
              choices={GRAYS}
              chosen={screensaver.now.gray}
              onChoose={(gray) => change({ gray })}
            />
          </Option>
        </Show>
        <Option name="Brightness by day">
          <Stepper
            label="Brightness by day"
            value={screensaver.now.brightnessByDay}
            kind="none"
            write={inWords}
            range={BRIGHTNESS}
            showsValue
            onChange={(brightnessByDay) => change({ brightnessByDay })}
          />
        </Option>
        <Option
          name="Brightness at night"
          about={`From ${timeOnClock(night().bedtime)} to ${timeOnClock(night().morning)}. That's under Sleep and Wake.`}
        >
          <Stepper
            label="Brightness at night"
            value={screensaver.now.brightnessAtNight}
            kind="none"
            write={inWords}
            range={BRIGHTNESS}
            showsValue
            onChange={(brightnessAtNight) => change({ brightnessAtNight })}
          />
        </Option>
      </Part>
      <Show when={!isOff()}>
        <Part title="Widgets">
          <Option name="Clock">
            <Segments
              label="Clock"
              choices={[
                { value: "large", name: "Large" },
                { value: "small", name: "Small" },
                { value: "off", name: "Off" },
              ]}
              chosen={screensaver.now.clock}
              onChoose={(clock) => change({ clock })}
            />
          </Option>
        </Part>
      </Show>
      <Show when={isTooSlow()}>
        <p class={styles.footnote}>
          {isWithout()
            ? "Another tablet shows a pattern. This one can't, so it stays black."
            : "Patterns aren't available on this tablet."}
        </p>
      </Show>
    </>
  );
}

/** Its picture is the real thing, because nobody can choose a speed from a number. */
function PatternChoice() {
  const { screensaver } = useKitchen();
  const { curves } = useStation();
  const change = (part: Partial<Screensaver>) => screensaver.change((now) => ({ ...now, ...part }));
  const hasShots = () => curves.all === undefined || curves.all.length > 0;
  return (
    <>
      <div class={styles.pattern}>
        <PatternCanvas
          name={screensaver.now.pattern}
          speed={screensaver.now.patternSpeed}
          isGray={screensaver.now.gray === "always"}
        />
      </div>
      <Option
        name="Pattern"
        about={hasShots() ? "Drawn from your last shots" : "Drawn from made-up shots, until there are some of yours"}
      >
        <Segments
          label="Pattern"
          choices={PATTERN_CHOICES}
          chosen={screensaver.now.pattern}
          onChoose={(pattern) => change({ pattern })}
        />
      </Option>
      <Option name="Speed" about={`${screensaver.now.patternSpeed}%`}>
        <Slider
          label="Speed"
          value={screensaver.now.patternSpeed}
          range={PATTERN_SPEEDS}
          middle={100}
          text={`${screensaver.now.patternSpeed}%`}
          onChange={(patternSpeed) => change({ patternSpeed })}
        />
      </Option>
    </>
  );
}

function PhotoList() {
  const { photos } = useStation();
  const [open, setOpen] = createSignal<PhotoId>();
  /** What it's doing with those that were chosen, or what went wrong. */
  const [news, setNews] = createSignal<string>();
  const [isBusy, setIsBusy] = createSignal(false);
  let input!: HTMLInputElement;

  async function add(files: readonly File[]): Promise<void> {
    const room = MOST_PHOTOS - (photos.all?.length ?? 0);
    const count = { added: 0, here: 0, failed: 0 };
    setIsBusy(true);
    // One at a time, because each takes a lot of memory until it's smaller.
    for (const [index, file] of files.entries()) {
      if (count.added === room) break;
      setNews(`Adding ${index + 1} of ${files.length}…`);
      const photo = await shrink(file);
      const result = photo && (await photos.add(photo));
      if (result?.type === "added") count.added++;
      else if (result?.type === "alreadyHere") count.here++;
      else count.failed++;
    }
    setIsBusy(false);
    const { added, here, failed } = count;
    const news = [
      here > 0 && `${photosIn(here)} ${here === 1 ? "was" : "were"} already here.`,
      failed > 0 && `${photosIn(failed)} couldn't be added.`,
      added + here + failed < files.length && `There's room for ${MOST_PHOTOS} photos.`,
    ].filter((each) => each !== false);
    setNews(news.length > 0 ? news.join(" ") : undefined);
  }

  return (
    <div class={styles.photos}>
      <button type="button" class={styles.add} disabled={isBusy()} onClick={() => input.click()}>
        <span aria-hidden="true">+</span>
        Add photos
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Photos to add"
        onChange={() => {
          const files = [...(input.files ?? [])];
          // So that the same ones can be chosen again.
          input.value = "";
          if (files.length > 0) void add(files);
        }}
      />
      <For each={photos.all ?? []}>
        {(id, index) => (
          <button type="button" class={styles.photo} aria-label={`Photo ${index() + 1}`} onClick={() => setOpen(id)}>
            <KeptPicture of={photos} id={id} size="small" />
          </button>
        )}
      </For>
      <Show when={news()}>
        {(text) => (
          <p class={styles.news} role="status">
            {text()}
          </p>
        )}
      </Show>
      <Show when={open()}>{(id) => <PhotoSheet id={id()} onClose={() => setOpen(undefined)} />}</Show>
    </div>
  );
}

const photosIn = (count: number) => (count === 1 ? "1 photo" : `${count} photos`);

function PhotoSheet(props: { readonly id: PhotoId; readonly onClose: () => void }) {
  const { photos } = useStation();
  const removing = createCommand(async () => {
    const result = await photos.remove(props.id);
    if (result.type === "done") props.onClose();
    return result;
  });
  return (
    <Sheet
      title="Photo"
      onClose={() => props.onClose()}
      actions={
        <>
          <Show when={removing.problem()}>{(problem) => <span role="alert">{problem()}</span>}</Show>
          <Pill isDisabled={removing.isBusy()} onPress={removing.run}>
            Remove
          </Pill>
        </>
      }
    >
      <div class={styles.whole}>
        <KeptPicture of={photos} id={props.id} size="large" />
      </div>
    </Sheet>
  );
}
