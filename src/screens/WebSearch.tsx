import { createSignal, onSettled, Show, untrack } from "solid-js";
import { AIS, type AiId } from "../bag/ais.ts";
import { problemText, useReader } from "../bag/reader.ts";
import { photoIn } from "../camera/photo.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { download } from "../pictures/download.ts";
import type { CoffeeNames } from "../station/coffees.ts";
import styles from "./WebSearch.module.css";

interface Props {
  readonly coffee: CoffeeNames;
  readonly ai: AiId;
  /** Has the AI look at the photo, and goes on with what it says. What it gives back is why that didn't work. */
  readonly read: (photo: string, signal: AbortSignal) => Promise<string | undefined>;
  readonly onPhoto: () => void;
  readonly onClose: () => void;
}

/** Finds photos of a coffee's bag on the web, so that nobody needs the bag itself. */
export function WebSearch(props: Props) {
  const reader = useReader();
  const name = () => AIS[props.ai].name;
  const [site, setSite] = createSignal<string>();
  /** JPEGs in base64, the best first. */
  const [photos, setPhotos] = createSignal<readonly string[]>([]);
  const [at, setAt] = createSignal(0);
  const [doing, setDoing] = createSignal<"searching" | "reading">();
  const [problem, setProblem] = createSignal<string>();
  const shown = () => photos()[at()];
  const stopped = new AbortController();
  onSettled(() => {
    void search();
    return () => stopped.abort();
  });

  async function search(): Promise<void> {
    setDoing("searching");
    const answer = await reader.find(
      untrack(() => props.coffee),
      stopped.signal,
    );
    if (stopped.signal.aborted) return;
    if (answer.type === "problem") {
      setDoing(undefined);
      setProblem(untrack(() => problemText(answer.problem, props.ai)));
      return;
    }
    setSite(answer.photos.site);
    // All at once, but shown in their order. The first one is there while the others are still on their way.
    const loading = answer.photos.addresses.map(load);
    let count = 0;
    for (const each of loading) {
      const photo = await each;
      if (stopped.signal.aborted) return;
      if (photo === undefined) continue;
      count += 1;
      setPhotos((before) => [...before, photo]);
      if (count === 1) setDoing(undefined);
    }
    if (count > 0) return;
    setDoing(undefined);
    setProblem("No photo of this bag was found.");
  }
  async function use(photo: string): Promise<void> {
    setProblem(undefined);
    setDoing("reading");
    const why = await untrack(() => props.read(photo, stopped.signal));
    if (stopped.signal.aborted) return;
    setDoing(undefined);
    setProblem(why);
  }
  const status = () => {
    if (doing() === "searching") return `${name()} is looking for a photo. That can take half a minute.`;
    if (doing() === "reading") return `${name()} is looking at the bag. That can take a minute.`;
    const where = site() === undefined ? "" : `, from ${site()}`;
    return `${at() + 1} of ${photos().length}${where}`;
  };
  return (
    <Sheet
      title="Web search"
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onPhoto()}>Take a photo</Pill>
          <Show when={photos().length > 1}>
            <Pill
              isDisabled={doing() !== undefined}
              onPress={() => {
                setProblem(undefined);
                setAt((before) => (before + 1) % photos().length);
              }}
            >
              Try another
            </Pill>
          </Show>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Show when={shown()}>
            {(photo) => (
              <Pill isMain isDisabled={doing() !== undefined} onPress={() => void use(photo())}>
                Use this
              </Pill>
            )}
          </Show>
        </>
      }
    >
      <div class={styles.search}>
        <Show when={shown()}>
          {(photo) => <img class={styles.photo} src={`data:image/jpeg;base64,${photo()}`} alt="A bag, from the web" />}
        </Show>
        <Show when={problem()} fallback={<p role="status">{status()}</p>}>
          {(text) => <p role="alert">{text()}</p>}
        </Show>
      </div>
    </Sheet>
  );
}

async function load(address: string): Promise<string | undefined> {
  const loaded = await download(address);
  return loaded.type === "picture" ? photoIn(loaded.blob) : undefined;
}
