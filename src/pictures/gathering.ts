// Gets pictures from the museum or from a link, and keeps them in Decaid, so that a night needs no network.

import { createContext, createSignal, onCleanup, untrack, useContext } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { AddedPhoto, PhotoId, Photos } from "../station/photos.ts";
import type { Station } from "../station/station.ts";
import { download, type Download } from "./download.ts";
import { addressOf, paintingsAfter, type PaintingId } from "./paintings.ts";
import { shrink } from "./shrink.ts";

/** Of each kind. */
export const AT_A_TIME = 10;
const LOOK_EVERY_MS = 10 * 60_000;
/** After it didn't work. */
const TRY_AGAIN_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
/** A link that gives the same picture this often always does. */
const SAME_AGAIN = 2;
/** Then the network is gone, and the others won't come either. */
const FAILURES = 3;
/** Of each side. The museum's pictures have a bit of the frame or the wall at the edge. */
const EDGE = 0.035;

export type Problem = Exclude<Download["type"], "picture"> | "notKept" | "nothingLeft" | "notALink";

export interface Gathering {
  /** How many there are so far, while it's busy. */
  readonly count: number | undefined;
  /** Why there are no new ones. Those from before are still there. */
  readonly problem: Problem | undefined;
}
export interface Gatherings {
  readonly paintings: Gathering & {
    renew(): Promise<void>;
    /** Doesn't show it again, now or later. */
    hide(id: PaintingId): Promise<void>;
    showAllAgain(): void;
  };
  readonly link: Gathering & {
    /** With another address, that one only stays if it works. */
    renew(address?: string): Promise<void>;
  };
}

type One = { readonly type: "kept"; readonly id: PhotoId } | { readonly type: Problem };

export function createGatherings(station: Station, kitchen: Kitchen, get = download, makeSmaller = shrink): Gatherings {
  const paintings = createState();
  const link = createState();

  async function keep(photos: Photos, address: string, edge: number): Promise<One> {
    const found = await get(address);
    if (found.type !== "picture") return found;
    const photo = await makeSmaller(found.blob, edge);
    if (!photo) return { type: "notAPicture" };
    const added: AddedPhoto = await photos.add(photo);
    return added.type === "added" || added.type === "alreadyHere"
      ? { type: "kept", id: added.id }
      : { type: "notKept" };
  }
  /** Also what's left of a time when Ritual was closed in between. */
  async function dropOthers(photos: Photos, wanted: readonly PhotoId[]): Promise<void> {
    for (const id of untrack(() => photos.all) ?? []) if (!wanted.includes(id)) await photos.remove(id);
  }

  const renewPaintings = () =>
    paintings.run(async (count) => {
      const before = untrack(() => kitchen.paintings.now);
      const here = untrack(() => station.paintings.all) ?? [];
      const old = before.shown.filter(({ photo }) => here.includes(photo));
      const next = paintingsAfter(before.shown[before.shown.length - 1]?.painting, before.hidden, AT_A_TIME);
      const shown: { painting: PaintingId; photo: PhotoId }[] = [];
      let problem: Problem | undefined;
      let failures = 0;
      for (const painting of next) {
        const same = old.find((each) => each.painting === painting.id);
        const one: One = same
          ? { type: "kept", id: same.photo }
          : await keep(station.paintings, addressOf(painting), EDGE);
        if (one.type === "kept") {
          shown.push({ painting: painting.id, photo: one.id });
          count(shown.length);
        } else {
          problem = one.type;
          if (++failures === FAILURES) break;
        }
      }
      if (shown.length === 0) return problem ?? "nothingLeft";
      // With only some of them, a few of those from before stay.
      const extra = old.filter((each) => !shown.some(({ painting }) => painting === each.painting));
      const all = [...extra.slice(0, AT_A_TIME - shown.length), ...shown];
      // Somebody may have hidden one in the meantime.
      let kept = all;
      kitchen.paintings.change((now) => {
        kept = all.filter(({ painting }) => !now.hidden.includes(painting));
        return { ...now, since: Date.now(), shown: kept };
      });
      await dropOthers(
        station.paintings,
        kept.map(({ photo }) => photo),
      );
      return undefined;
    });

  const renewLink = (other?: string) =>
    link.run(async (count) => {
      const address = readAddress(other ?? untrack(() => kitchen.link.now.address));
      if (!address) return "notALink";
      const ids: PhotoId[] = [];
      let same = 0;
      while (ids.length < AT_A_TIME && same < SAME_AGAIN) {
        const one = await keep(station.linked, address, 0);
        if (one.type !== "kept") {
          if (ids.length === 0) return one.type;
          break;
        }
        if (ids.includes(one.id)) same++;
        else ids.push(one.id);
        count(ids.length);
      }
      kitchen.link.change(() => ({ since: Date.now(), address }));
      await dropOthers(station.linked, ids);
      return undefined;
    });

  // Only while the machine sleeps, because making a picture smaller keeps the tablet busy.
  const timer = setInterval(() => {
    untrack(() => {
      if (station.machine?.readings?.state.type !== "sleeping") return;
      const { shows, newEvery } = kitchen.screensaver.now;
      const isDue = (since: number | undefined) => since !== undefined && Date.now() - since >= newEvery * DAY_MS;
      if (shows === "paintings" && isDue(kitchen.paintings.now.since) && paintings.canTryAgain()) void renewPaintings();
      if (shows === "link" && isDue(kitchen.link.now.since) && link.canTryAgain()) void renewLink();
    });
  }, LOOK_EVERY_MS);
  onCleanup(() => clearInterval(timer));

  return {
    paintings: {
      get count() {
        return paintings.count();
      },
      get problem() {
        return paintings.problem();
      },
      renew: renewPaintings,
      async hide(id) {
        const photo = untrack(() => kitchen.paintings.now.shown.find(({ painting }) => painting === id)?.photo);
        kitchen.paintings.change((now) => ({
          ...now,
          hidden: [...now.hidden.filter((each) => each !== id), id],
          shown: now.shown.filter(({ painting }) => painting !== id),
        }));
        if (photo) await station.paintings.remove(photo);
      },
      showAllAgain: () => kitchen.paintings.change((now) => ({ ...now, hidden: [] })),
    },
    link: {
      get count() {
        return link.count();
      },
      get problem() {
        return link.problem();
      },
      renew: renewLink,
    },
  };
}

/** One at a time, with what came of the last. */
function createState() {
  const [count, setCount] = createSignal<number>();
  const [problem, setProblem] = createSignal<Problem>();
  let isBusy = false;
  let failedAt = -Infinity;
  return {
    count,
    problem,
    canTryAgain: () => Date.now() - failedAt >= TRY_AGAIN_MS,
    async run(work: (count: (so: number) => void) => Promise<Problem | undefined>): Promise<void> {
      if (isBusy) return;
      isBusy = true;
      setCount(0);
      setProblem(undefined);
      let result: Problem | undefined;
      try {
        result = await work(setCount);
      } catch (error) {
        console.error("Getting pictures failed:", error);
        result = "notKept";
      }
      isBusy = false;
      if (result) failedAt = Date.now();
      setCount(undefined);
      setProblem(result);
    },
  };
}

/** People leave out the beginning. */
function readAddress(text: string): string | undefined {
  const typed = text.trim();
  if (!typed) return undefined;
  try {
    const { protocol, href } = new URL(/^[a-z]+:/i.test(typed) ? typed : `https://${typed}`);
    return protocol === "https:" || protocol === "http:" ? href : undefined;
  } catch {
    return undefined;
  }
}

export const GatheringsContext = createContext<Gatherings>();
export const useGatherings = (): Gatherings => useContext(GatheringsContext);
