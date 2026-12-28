// Which pictures from elsewhere are kept, and since when. The pictures are in `station.paintings` and `station.linked`.

import type { PaintingId } from "../pictures/paintings.ts";
import type { PhotoId } from "../station/photos.ts";
import { readList, type Parts } from "./kept.ts";

export interface ShownPainting {
  readonly painting: PaintingId;
  readonly photo: PhotoId;
}
export interface GatheredPaintings {
  /** When they came, in ms. `undefined` until somebody has asked for some. */
  readonly since: number | undefined;
  readonly shown: readonly ShownPainting[];
  /** Those that somebody doesn't want to see again. */
  readonly hidden: readonly PaintingId[];
}
export const NO_PAINTINGS: GatheredPaintings = { since: undefined, shown: [], hidden: [] };

export interface GatheredLink {
  readonly since: number | undefined;
  /** Empty until one has worked. */
  readonly address: string;
}
export const NO_LINK: GatheredLink = { since: undefined, address: "" };

const readSince = ({ since }: Parts) => (typeof since === "number" ? since : undefined);

export function readPaintings(kept: Parts): GatheredPaintings {
  return {
    since: readSince(kept),
    shown:
      readList(kept.shown, ({ painting, photo }) =>
        typeof painting === "number" && typeof photo === "string"
          ? { painting: painting as PaintingId, photo: photo as PhotoId }
          : undefined,
      ) ?? [],
    hidden: Array.isArray(kept.hidden)
      ? kept.hidden.filter((id: unknown): id is PaintingId => typeof id === "number")
      : [],
  };
}

export const readLink = (kept: Parts): GatheredLink => ({
  since: readSince(kept),
  address: typeof kept.address === "string" ? kept.address : "",
});
