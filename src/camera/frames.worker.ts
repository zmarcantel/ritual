// Draws a camera's picture without a `<video>`. Only a worker of Safari's engine gets a camera's frames one by one.

import type { FromWorker, ToWorker } from "./live.ts";

/** Not in TypeScript's list yet. */
interface Frames {
  readonly readable: ReadableStream<VideoFrame>;
}
/** Of a worker, as much as this needs. TypeScript has no way to have a worker beside a page in one project. */
interface Here {
  readonly MediaStreamTrackProcessor?: new (of: { readonly track: MediaStreamTrack }) => Frames;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage(message: FromWorker): void;
  close(): void;
}
const here = globalThis as unknown as Here;

let canvas: OffscreenCanvas | undefined;
let track: MediaStreamTrack | undefined;

async function draw(readable: ReadableStream<VideoFrame>, on: OffscreenCanvas): Promise<void> {
  const context = on.getContext("2d");
  const reader = readable.getReader();
  let count = 0;
  for (;;) {
    const { value: frame, done } = await reader.read();
    if (done) return;
    // A tablet that's turned has frames of another shape.
    if (on.width !== frame.displayWidth || on.height !== frame.displayHeight) {
      on.width = frame.displayWidth;
      on.height = frame.displayHeight;
    }
    context?.drawImage(frame, 0, 0, on.width, on.height);
    // The camera stops when too many of them are kept.
    frame.close();
    // With the second, the first is on the screen.
    if (++count === 2) here.postMessage({ type: "live" });
  }
}

async function take({ longestSide, quality }: Extract<ToWorker, { type: "take" }>): Promise<Blob | undefined> {
  if (!canvas) return undefined;
  const scale = Math.min(1, longestSide / Math.max(canvas.width, canvas.height));
  const photo = new OffscreenCanvas(Math.round(canvas.width * scale), Math.round(canvas.height * scale));
  photo.getContext("2d")?.drawImage(canvas, 0, 0, photo.width, photo.height);
  return photo.convertToBlob({ type: "image/jpeg", quality });
}

here.onmessage = ({ data }) => {
  switch (data.type) {
    case "start": {
      ({ canvas, track } = data);
      const failed = () => here.postMessage({ type: "failed" });
      if (!here.MediaStreamTrackProcessor) return failed();
      return void draw(new here.MediaStreamTrackProcessor({ track }).readable, canvas).catch(failed);
    }
    case "take":
      return void take(data).then(
        (blob) => here.postMessage({ type: "photo", blob }),
        () => here.postMessage({ type: "photo", blob: undefined }),
      );
    case "stop":
      track?.stop();
      here.close();
  }
};
here.postMessage({ type: here.MediaStreamTrackProcessor ? "ready" : "failed" });
