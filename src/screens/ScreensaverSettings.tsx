import { createEffect, createSignal, For, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { NIGHT, type Screensaver } from "../kitchen/screensaver.ts";
import { timeOnClock } from "../shell/clock.ts";
import { useStation } from "../station/context.ts";
import { AS_THE_TABLET_WANTS } from "../station/display.ts";
import { MOST_PHOTOS, type PhotoId, type PhotoSize } from "../station/photos.ts";
import styles from "./ScreensaverSettings.module.css";
import { Option } from "./Settings.tsx";
import { shrink } from "./shrink.ts";

const PHOTO_TIMES = [
  { value: "1", name: "1min", minutes: 1 },
  { value: "10", name: "10min", minutes: 10 },
  { value: "60", name: "1h", minutes: 60 },
] as const;

/** In percent. */
const BRIGHTNESS = { min: 0, max: AS_THE_TABLET_WANTS, step: 5 };
const inWords = (brightness: number) =>
  brightness === 0 ? "Lowest" : brightness === AS_THE_TABLET_WANTS ? "Not dimmed" : `${brightness}%`;

const SHOWS = [
  { value: "photos", name: "Photos" },
  { value: "black", name: "Black" },
  { value: "off", name: "Off" },
] as const;

const GRAYS = [
  { value: "always", name: "Always" },
  { value: "night", name: "At night" },
  { value: "never", name: "Never" },
] as const;

/** An option that doesn't go with what's chosen isn't there. */
export function ScreensaverSettings() {
  const { screensaver } = useKitchen();
  const change = (part: Partial<Screensaver>) => screensaver.change((now) => ({ ...now, ...part }));
  const isOff = () => screensaver.now.shows === "off";
  return (
    <>
      <Part title="While the machine sleeps">
        <Option name="Show" about={isOff() ? "Ritual stays open, and dims when nobody touches it" : ""}>
          <Segments
            label="Show"
            choices={SHOWS}
            chosen={screensaver.now.shows}
            onChoose={(shows) => change({ shows })}
          />
        </Option>
        <Show when={screensaver.now.shows === "photos"}>
          <PhotoList />
          <Option name="Next photo every">
            <Segments
              label="Next photo every"
              choices={PHOTO_TIMES}
              chosen={PHOTO_TIMES.find(({ minutes }) => minutes === screensaver.now.photoTime)?.value}
              onChoose={(value) =>
                change({ photoTime: PHOTO_TIMES.find((each) => each.value === value)?.minutes ?? 10 })
              }
            />
          </Option>
        </Show>
      </Part>
      <Part title="Look">
        <Show when={screensaver.now.shows === "photos"}>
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
            unit="none"
            write={inWords}
            range={BRIGHTNESS}
            showsValue
            onChange={(brightnessByDay) => change({ brightnessByDay })}
          />
        </Option>
        <Option
          name="Brightness at night"
          about={`From ${timeOnClock(NIGHT.from * 60)} to ${timeOnClock(NIGHT.to * 60)}`}
        >
          <Stepper
            label="Brightness at night"
            value={screensaver.now.brightnessAtNight}
            unit="none"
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
            <Picture id={id} size="small" />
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
        <Picture id={props.id} size="large" />
      </div>
    </Sheet>
  );
}

/** Empty until Decaid has sent it. */
function Picture(props: { readonly id: PhotoId; readonly size: PhotoSize }) {
  const { photos } = useStation();
  const [source, setSource] = createSignal<string>();
  createEffect(
    () => ({ id: props.id, size: props.size }),
    ({ id, size }) => {
      let isOld = false;
      void photos.read(id, size).then((picture) => {
        if (!isOld) setSource(picture);
      });
      return () => {
        isOld = true;
      };
    },
  );
  return <Show when={source()}>{(address) => <img src={address()} alt="" />}</Show>;
}
