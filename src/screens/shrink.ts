import { MOST_CHARACTERS, type Photo } from "../station/photos.ts";

/** In px, along the longer side. The iPad mini's screen is 2266. */
const LARGE = [2048, 1600, 1200, 800];
const SMALL = 320;
const QUALITIES = [0.85, 0.7, 0.55];

/**
 * A photo as Decaid can keep it. Those from a camera are far too large for that, and for the screen. `undefined` if the browser
 * can't read it.
 */
export async function shrink(file: Blob): Promise<Photo | undefined> {
  const address = URL.createObjectURL(file);
  try {
    const image = await load(address);
    const small = draw(image, SMALL).toDataURL("image/jpeg", 0.75);
    for (const side of LARGE) {
      const canvas = draw(image, side);
      for (const quality of QUALITIES) {
        const large = canvas.toDataURL("image/jpeg", quality);
        if (large.length <= MOST_CHARACTERS) return { large, small };
      }
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(address);
  }
}

function load(address: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("This isn't a photo that the browser can read.")));
    image.src = address;
  });
}

function draw(image: HTMLImageElement, side: number): HTMLCanvasElement {
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, side / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("There's no canvas to draw on.");
  // A JPEG has nothing to see through.
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
