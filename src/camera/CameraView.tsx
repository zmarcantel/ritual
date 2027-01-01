import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { createOverlay } from "../components/overlay.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { Live } from "./live.ts";
import { createRingLight } from "./ring-light.ts";
import styles from "./CameraView.module.css";

interface Props {
  /** What it's for, such as "Scan bag". */
  readonly label: string;
  /** `undefined` while the camera is opening. */
  readonly live: Live | undefined;
  /** What a tap does, if it isn't taking a photo. */
  readonly prompt?: string;
  /** A photo in base64, while something is done with it. It takes the place of the live picture, and no other can be taken. */
  readonly photo?: string | undefined;
  /** What's done with it. */
  readonly status?: string | undefined;
  /** Why another photo is needed. */
  readonly problem?: string | undefined;
  /** At the top left. */
  readonly corner?: JSX.Element;
  /** Beside what it says at the bottom. */
  readonly action?: JSX.Element;
  /** In base64. `undefined` if it didn't work. */
  readonly onPhoto: (photo: string | undefined) => void;
  readonly onClose: () => void;
}

/**
 * Takes a photo of something that's held up to the tablet, with the camera over the whole page. A tap anywhere takes it, because tablets have
 * their camera at different edges, and a button would be right beside it on some of them: then somebody's hand is in the picture. The white
 * around it is a lamp.
 */
export function CameraView(props: Props) {
  const overlay = createOverlay(() => props.onClose(), "below");
  /** Only to aim, because nobody wants to look into a lamp for longer. */
  const isAiming = () => props.live !== undefined && props.photo === undefined;
  const { ringLight } = useKitchen();
  const isLit = () => isAiming() && ringLight.now.size > 0;
  createRingLight(isLit);
  let isTaking = false;
  async function take(): Promise<void> {
    const { live, onPhoto } = props;
    // Two quick taps are one photo.
    if (!live || isTaking) return;
    isTaking = true;
    const photo = await live.take().catch(() => undefined);
    isTaking = false;
    onPhoto(photo);
  }
  const text = () => {
    if (!props.live) return "Opening the camera…";
    if (props.photo !== undefined) return props.status;
    return props.problem
      ? `${props.problem} Tap anywhere for a new photo.`
      : (props.prompt ?? "Tap anywhere to take the photo");
  };
  return (
    <div
      class={styles.view}
      data-lit={isLit()}
      style={{ "--ring": `${ringLight.now.size}%` }}
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      {...overlay}
    >
      <div class={styles.picture} data-covered={props.photo !== undefined}>
        {props.live?.element}
        <Show when={props.photo}>{(taken) => <img src={`data:image/jpeg;base64,${taken()}`} alt="The photo" />}</Show>
      </div>
      <button
        type="button"
        class={styles.take}
        aria-label="Take the photo"
        disabled={!isAiming()}
        onClick={() => void take()}
      />
      <div class={styles.corner}>{props.corner}</div>
      <button type="button" class={styles.close} aria-label="Close" onClick={() => props.onClose()}>
        <Icon name="close" size={24} />
      </button>
      <div class={styles.about}>
        <p role={props.problem ? "alert" : "status"}>{text()}</p>
        {props.action}
      </div>
    </div>
  );
}
