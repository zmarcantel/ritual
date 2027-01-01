import { createSignal, Match, onSettled, Show, Switch } from "solid-js";
import { AIS, type AiId } from "../bag/ais.ts";
import { readAnswer, type ReadBag } from "../bag/answer.ts";
import { problemText, useReader } from "../bag/reader.ts";
import { createCamera } from "../camera/camera.ts";
import { CameraView } from "../camera/CameraView.tsx";
import { CAMERA, hasOnlyPlayer } from "../camera/live.ts";
import { photoIn } from "../camera/photo.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { PictureSwitch } from "./CoffeePicture.tsx";
import styles from "./PhotographBag.module.css";

interface Props {
  readonly ai: AiId;
  /** With the photo that it was read from. */
  readonly onBag: (bag: ReadBag, photo: string) => void;
  /** To see which AI it is, or disconnect it. */
  readonly onChangeAi: () => void;
  readonly onClose: () => void;
}

const ABOUT = {
  app: "Hold the bag up to the tablet's camera.",
  none: "Take a photo of the bag, or choose one that you have.",
} as const;

/** Takes a photo of a bag with this tablet, and has the connected AI read it. */
export function PhotographBag(props: Props) {
  const reader = useReader();
  /** Without a live picture, `app` is the tablet's own camera, and with `none` somebody can also choose a photo. */
  const without = hasOnlyPlayer() ? "app" : "none";
  const camera = createCamera();
  const [photo, setPhoto] = createSignal<string>();
  const [problem, setProblem] = createSignal<string>();
  const [isReading, setIsReading] = createSignal(false);
  let file!: HTMLInputElement;
  const reading = new AbortController();

  onSettled(() => () => reading.abort());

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
    if (bag.type === "bag") props.onBag(bag.bag, taken);
    else setProblem("No bag could be read in that photo. Go closer, and keep it still.");
  }
  const choose = () => {
    // Choosing the same one again has to count too.
    file.value = "";
    file.click();
  };
  return (
    <Show
      when={camera.state !== "without"}
      fallback={
        <Sheet
          title="Scan bag"
          onClose={() => props.onClose()}
          actions={
            <>
              <div class={styles.first}>
                <Pill
                  isDisabled={isReading()}
                  label={`Read by ${AIS[props.ai].name}`}
                  onPress={() => props.onChangeAi()}
                >
                  {AIS[props.ai].name}
                </Pill>
              </div>
              <Pill onPress={() => props.onClose()}>Cancel</Pill>
              <Switch>
                <Match when={problem() !== undefined && photo()}>
                  {(taken) => (
                    <>
                      <Pill onPress={() => void read(taken())}>Read it again</Pill>
                      <Pill isMain onPress={choose}>
                        New photo
                      </Pill>
                    </>
                  )}
                </Match>
                <Match when={true}>
                  <Pill isMain isDisabled={isReading()} onPress={choose}>
                    Take a photo
                  </Pill>
                </Match>
              </Switch>
            </>
          }
        >
          <PictureSwitch />
          <div class={styles.camera}>
            <Show when={photo()} fallback={<p>{ABOUT[without]}</p>}>
              {(taken) => <img src={`data:image/jpeg;base64,${taken()}`} alt="The bag" />}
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
            capture={without === "app" ? CAMERA : undefined}
            aria-label="A photo of the bag"
            hidden
            onChange={(event) => {
              const [chosen] = event.currentTarget.files ?? [];
              if (chosen) void photoIn(chosen).then(read);
            }}
          />
        </Sheet>
      }
    >
      <CameraView
        label="Scan bag"
        live={camera.live}
        photo={isReading() ? photo() : undefined}
        status={`${AIS[props.ai].name} is reading the bag. That can take a minute.`}
        problem={problem()}
        corner={
          <div class={styles.corner}>
            <Pill isDisabled={isReading()} label={`Read by ${AIS[props.ai].name}`} onPress={() => props.onChangeAi()}>
              {AIS[props.ai].name}
            </Pill>
            <PictureSwitch />
          </div>
        }
        action={
          <Show when={problem() && photo()}>
            {(taken) => <Pill onPress={() => void read(taken())}>Read it again</Pill>}
          </Show>
        }
        onPhoto={(taken) => void read(taken)}
        onClose={() => props.onClose()}
      />
    </Show>
  );
}
