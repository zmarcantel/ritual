import { createSignal, onSettled } from "solid-js";
import { canBeLive, openLive, type Live } from "./live.ts";

export interface Camera {
  /** Without a live picture, such as when nobody allowed the camera, a photo has to come from somewhere else. */
  readonly state: "starting" | "live" | "without";
  readonly live: Live | undefined;
}

/** Opens the tablet's camera for as long as what uses it is there. `CameraView` shows it. */
export function createCamera(): Camera {
  const [now, setNow] = createSignal<"starting" | "without" | Live>(canBeLive() ? "starting" : "without");
  onSettled(() => {
    let opened: Live | undefined;
    let isOver = false;
    async function start(): Promise<void> {
      try {
        opened = await openLive();
        // Somebody closed it while it was opening.
        if (isOver) opened.stop();
        else setNow(opened);
      } catch {
        if (!isOver) setNow("without");
      }
    }
    if (canBeLive()) void start();
    return () => {
      isOver = true;
      opened?.stop();
    };
  });
  return {
    get state() {
      const is = now();
      return typeof is === "object" ? "live" : is;
    },
    get live() {
      const is = now();
      return typeof is === "object" ? is : undefined;
    },
  };
}
