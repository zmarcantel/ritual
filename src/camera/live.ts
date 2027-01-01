// A live picture from the tablet's camera, and a photo of it.

import { LONGEST_SIDE, photoOf, QUALITY, textOf } from "./photo.ts";

export type ToWorker =
  | { readonly type: "start"; readonly track: MediaStreamTrack; readonly canvas: OffscreenCanvas }
  | { readonly type: "take"; readonly longestSide: number; readonly quality: number }
  | { readonly type: "stop" };
export type FromWorker =
  { readonly type: "ready" | "live" | "failed" } | { readonly type: "photo"; readonly blob: Blob | undefined };

export interface Live {
  /** What to show. The picture in it changes by itself. */
  readonly element: HTMLVideoElement | HTMLCanvasElement;
  /** A JPEG in base64. */
  take(): Promise<string | undefined>;
  stop(): void;
}

/** Enough for small print. The camera gives what it has. */
const WIDTH = 2_560;
/** The one on the side of the display: a tablet stands at the machine, and the bag is held up to it. */
export const CAMERA = "user";
/** How long a camera that was allowed can take to show anything. */
const SLOWEST_MS = 8_000;

/**
 * Whether videos only play in the system's own player, over the whole page and with a play button. Decaid's web view on an iPad is like
 * that, and there nobody could take a photo of a live picture. Only Safari's engine knows this question.
 */
export const hasOnlyPlayer = (): boolean => matchMedia("(-webkit-video-playable-inline: 0)").matches;

/** Whether it's worth trying at all. Without HTTPS or `localhost`, a browser has no cameras. Decaid opens Ritual at the latter. */
export const canBeLive = (): boolean => {
  if (!("mediaDevices" in navigator)) return false;
  return !hasOnlyPlayer() || ("Worker" in window && "transferControlToOffscreen" in HTMLCanvasElement.prototype);
};

/** Opens the camera. Fails if there's none, if nobody allowed it, or if this browser can't show it. */
export const openLive = (): Promise<Live> => (hasOnlyPlayer() ? drawnByWorker() : inVideo());

const openCamera = (): Promise<MediaStream> =>
  navigator.mediaDevices.getUserMedia({ video: { facingMode: CAMERA, width: { ideal: WIDTH } }, audio: false });
const close = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

async function inVideo(): Promise<Live> {
  const stream = await openCamera();
  const element = document.createElement("video");
  element.playsInline = true;
  element.muted = true;
  element.srcObject = stream;
  try {
    await element.play();
  } catch (error) {
    close(stream);
    throw error;
  }
  return { element, take: async () => photoOf(element), stop: () => close(stream) };
}

async function drawnByWorker(): Promise<Live> {
  const worker = new Worker(new URL("./frames.worker.ts", import.meta.url), { type: "module" });
  const tell = (message: ToWorker, give: Transferable[] = []) => worker.postMessage(message, give);
  const hear = <Type extends FromWorker["type"]>(type: Type) =>
    new Promise<Extract<FromWorker, { type: Type }>>((resolve, reject) => {
      const fail = () => reject(new Error("This browser can't draw a camera's picture."));
      worker.addEventListener("error", fail, { once: true });
      worker.addEventListener("message", ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === "failed") fail();
        else if (data.type === type) resolve(data as Extract<FromWorker, { type: Type }>);
      });
    });
  let stream: MediaStream | undefined;
  const stop = () => {
    if (stream) close(stream);
    tell({ type: "stop" });
  };
  try {
    // Before anybody is asked to allow a camera that can't be used.
    await hear("ready");
    stream = await openCamera();
    const [track] = stream.getVideoTracks();
    if (!track) throw new Error("The camera has no picture.");
    const element = document.createElement("canvas");
    const canvas = element.transferControlToOffscreen();
    // A track that's given away can't be stopped from here, so the worker gets a second one.
    const given = track.clone();
    const live = hear("live");
    tell({ type: "start", track: given, canvas }, [given as unknown as Transferable, canvas]);
    await inTime(live);
    return {
      element,
      async take() {
        const photo = hear("photo");
        tell({ type: "take", longestSide: LONGEST_SIDE, quality: QUALITY });
        const { blob } = await photo;
        return blob && textOf(blob);
      },
      stop,
    };
  } catch (error) {
    stop();
    throw error;
  }
}

/** A camera can be allowed and still never show anything, such as while the system keeps it from the app. */
function inTime<Value>(value: Promise<Value>): Promise<Value> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The camera shows nothing.")), SLOWEST_MS);
    void value.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
