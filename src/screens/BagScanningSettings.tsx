import { createEffect, createSignal, Show } from "solid-js";
import { createCamera } from "../camera/camera.ts";
import { CameraView } from "../camera/CameraView.tsx";
import { canBeLive } from "../camera/live.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { RING_BRIGHTNESSES, RING_SIZES } from "../kitchen/ring-light.ts";
import styles from "./BagScanningSettings.module.css";
import { Option } from "./Settings.tsx";

const sizeInWords = (size: number) => (size === RING_SIZES.min ? "Off" : `${size}%`);
function brightnessInWords(brightness: number): string {
  if (brightness === RING_BRIGHTNESSES.min) return "As it is";
  return brightness === RING_BRIGHTNESSES.max ? "Full" : `${brightness}%`;
}

/** The light around the camera's picture, with a small tablet that shows it. */
export function BagScanningSettings() {
  const { ringLight } = useKitchen();
  const [trying, setTrying] = createSignal<"no" | "yes" | "failed">("no");
  const isOff = () => ringLight.now.size === RING_SIZES.min;
  return (
    <>
      <Part title="Bag scanning">
        <div class={styles.both}>
          <div>
            <Option name="Ring light" about="White around the camera's picture">
              <Stepper
                label="Ring light"
                value={ringLight.now.size}
                kind="none"
                write={sizeInWords}
                range={RING_SIZES}
                showsValue
                onChange={(size) => ringLight.change((now) => ({ ...now, size }))}
              />
            </Option>
            <Show when={!isOff()}>
              <Option name="Brightness" about="Only while you aim">
                <Stepper
                  label="Brightness"
                  value={ringLight.now.brightness}
                  kind="none"
                  write={brightnessInWords}
                  range={RING_BRIGHTNESSES}
                  showsValue
                  onChange={(brightness) => ringLight.change((now) => ({ ...now, brightness }))}
                />
              </Option>
            </Show>
          </div>
          <div class={styles.side}>
            <div
              class={styles.tablet}
              style={{ "--ring": `${ringLight.now.size}%`, "--light": `${ringLight.now.brightness}%` }}
              data-off={isOff()}
              aria-hidden="true"
            >
              <div class={styles.picture}>
                <i />
              </div>
            </div>
            <Show when={canBeLive()}>
              <Pill onPress={() => setTrying("yes")}>Try it</Pill>
            </Show>
          </div>
        </div>
        <Show when={trying() === "failed"}>
          <p class={styles.failed} role="alert">
            The camera didn't open.
          </p>
        </Show>
      </Part>
      <Show when={trying() === "yes"}>
        <Trying onClose={() => setTrying("no")} onFailed={() => setTrying("failed")} />
      </Show>
    </>
  );
}

/** As it is for a photo, but nothing is done with it. */
function Trying(props: { readonly onClose: () => void; readonly onFailed: () => void }) {
  const camera = createCamera();
  createEffect(
    () => camera.state === "without",
    (isWithout) => {
      if (isWithout) props.onFailed();
    },
  );
  return (
    <CameraView
      label="Ring light"
      live={camera.live}
      prompt="Tap anywhere to close"
      onPhoto={() => props.onClose()}
      onClose={() => props.onClose()}
    />
  );
}
