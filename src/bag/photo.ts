// A photo of a bag, small enough to send. An AI makes a larger one smaller itself, and more pixels only cost more.

const LONGEST_SIDE = 2_000;
const QUALITY = 0.85;

/** A JPEG in base64. `undefined` when there's no picture in it yet. */
export function photoOf(source: HTMLVideoElement | HTMLImageElement): string | undefined {
  const isVideo = source instanceof HTMLVideoElement;
  const width = isVideo ? source.videoWidth : source.naturalWidth;
  const height = isVideo ? source.videoHeight : source.naturalHeight;
  const scale = Math.min(1, LONGEST_SIDE / Math.max(width, height, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context || canvas.width === 0 || canvas.height === 0) return undefined;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", QUALITY).split(",")[1];
}

/** From a file that somebody took or chose. `undefined` if it isn't a picture. */
export async function photoIn(file: Blob): Promise<string | undefined> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return photoOf(image);
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}
