import { createSignal, Match, onSettled, Show, Switch } from "solid-js";
import { AIS, type AiId } from "../bag/ais.ts";
import { readAnswer, type ReadBag } from "../bag/answer.ts";
import { photoIn, photoOf } from "../bag/photo.ts";
import { problemText, useReader } from "../bag/reader.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import styles from "./PhotographBag.module.css";

interface Props {
  readonly ai: AiId;
  readonly onBag: (bag: ReadBag) => void;
  /** To see which AI it is, or disconnect it. */
  readonly onChangeAi: () => void;
  readonly onClose: () => void;
}

/** Enough for small print. The camera gives what it has. */
const WIDTH = 2_560;
/** The one on the side of the display: a tablet stands at the machine, and the bag is held up to it. */
const CAMERA = "user";
/**
 * Whether videos only play in the system's own player, over the whole page and with a play button. Decaid's web view on an iPad is like
 * that, and there nobody could take a photo of a live picture. Only Safari's engine knows this question.
 */
const hasOnlyPlayer = (): boolean => matchMedia("(-webkit-video-playable-inline: 0)").matches;

const ABOUT = {
  starting: "Opening the camera…",
  live: "",
  app: "Hold the bag up to the tablet's camera.",
  none: "Take a photo of the bag, or choose one that you have.",
} as const;

/** Takes a photo of a bag with this tablet, and has the connected AI read it. */
export function PhotographBag(props: Props) {
  const reader = useReader();
  /** Without a live picture, `app` is the tablet's own camera, and with `none` somebody can also choose a photo. */
  const [camera, setCamera] = createSignal<"starting" | "live" | "app" | "none">(hasOnlyPlayer() ? "app" : "starting");
  const [photo, setPhoto] = createSignal<string>();
  const [problem, setProblem] = createSignal<string>();
  const [isReading, setIsReading] = createSignal(false);
  let video!: HTMLVideoElement;
  let file!: HTMLInputElement;
  const reading = new AbortController();

  onSettled(() => {
    if (hasOnlyPlayer()) return () => reading.abort();
    let stream: MediaStream | undefined;
    let isOver = false;
    async function start(): Promise<void> {
      try {
        // Not there without HTTPS or `localhost`. Decaid opens Ritual at the latter.
        const asked = { video: { facingMode: CAMERA, width: { ideal: WIDTH } }, audio: false };
        stream = await navigator.mediaDevices.getUserMedia(asked);
        if (isOver) return stop();
        video.srcObject = stream;
        await video.play();
        setCamera("live");
      } catch {
        stop();
        if (!isOver) setCamera("none");
      }
    }
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    void start();
    return () => {
      isOver = true;
      stop();
      reading.abort();
    };
  });

  async function read(taken: string | undefined): Promise<void> {
    setPhoto(taken);
    if (taken === undefined) return void setProblem("That isn't a photo that Ritual can use.");
    setProblem(undefined);
    setIsReading(true);
    const answer = await reader.read(taken, reading.signal);
    if (reading.signal.aborted) return;
    setIsReading(false);
    if (answer.type === "problem") return void setProblem(problemText(answer.problem, props.ai));
    const bag = readAnswer(answer.text);
    if (bag.type === "bag") props.onBag(bag.bag);
    else setProblem("No bag could be read in that photo. Go closer, and keep it still.");
  }
  const takeAgain = () => {
    setPhoto(undefined);
    setProblem(undefined);
  };
  const choose = () => {
    // Choosing the same one again has to count too.
    file.value = "";
    file.click();
  };
  return (
    <Sheet
      title="Scan bag"
      onClose={() => props.onClose()}
      actions={
        <>
          <div class={styles.first}>
            <Pill isDisabled={isReading()} label={`Read by ${AIS[props.ai].name}`} onPress={() => props.onChangeAi()}>
              {AIS[props.ai].name}
            </Pill>
          </div>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Switch>
            <Match when={problem() !== undefined && photo()}>
              {(taken) => (
                <>
                  <Pill onPress={() => void read(taken())}>Read it again</Pill>
                  <Pill isMain onPress={() => (camera() === "live" ? takeAgain() : choose())}>
                    New photo
                  </Pill>
                </>
              )}
            </Match>
            <Match when={camera() === "app" || camera() === "none"}>
              <Pill isMain isDisabled={isReading()} onPress={choose}>
                Take a photo
              </Pill>
            </Match>
            <Match when={true}>
              <Pill isMain isDisabled={camera() !== "live" || isReading()} onPress={() => void read(photoOf(video))}>
                Take a photo
              </Pill>
            </Match>
          </Switch>
        </>
      }
    >
      <div class={styles.camera}>
        <video ref={video} playsinline muted hidden={camera() !== "live" || photo() !== undefined} />
        <Show when={photo()}>{(taken) => <img src={`data:image/jpeg;base64,${taken()}`} alt="The bag" />}</Show>
        <Show when={camera() !== "live" && photo() === undefined}>
          <p>{ABOUT[camera()]}</p>
        </Show>
      </div>
      <Show
        when={problem()}
        fallback={
          <p class={styles.status} role="status">
            {isReading()
              ? `${AIS[props.ai].name} is reading the bag. That can take a minute.`
              : "What it says should be easy to read."}
          </p>
        }
      >
        {(text) => (
          <p class={styles.status} role="alert">
            {text()}
          </p>
        )}
      </Show>
      <input
        ref={file}
        type="file"
        accept="image/*"
        capture={camera() === "app" ? CAMERA : undefined}
        aria-label="A photo of the bag"
        hidden
        onChange={(event) => {
          const [chosen] = event.currentTarget.files ?? [];
          if (chosen) void photoIn(chosen).then(read);
        }}
      />
    </Sheet>
  );
}
