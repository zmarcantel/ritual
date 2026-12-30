// Notes with each shot what drink it went into. Decaid only keeps the shot, and the summary of an earlier drink needs the rest.

import { createEffect, createMemo, untrack } from "solid-js";
import { madeLike } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { NotedDrink } from "../station/saved-shot.ts";
import type { Station } from "../station/station.ts";
import type { Drink } from "./drink.ts";

/**
 * Once when the shot is over, because somebody may leave the drink there, and again when it's done, because the milk is only known then.
 * That's also so for an espresso that becomes a flat white.
 */
export function noteDrink(station: Station, { drinks }: Kitchen, drink: Drink): void {
  function describe(): NotedDrink {
    const { about, kind, added, milk: step, turned } = drink;
    const { milk } = step;
    const { water } = turned.settings;
    return {
      kind,
      name: about.name,
      like: madeLike(drinks.now, kind),
      style: turned.style && { id: turned.style.id, name: turned.style.name },
      // What was only planned isn't noted.
      milk:
        about.adds === "milk" && added > 0
          ? {
              id: milk.id,
              name: milk.name,
              density: milk.density,
              inDrink: step.inDrink,
              poured: step.grams,
              seconds: Math.round(added),
            }
          : undefined,
      water:
        about.adds === "water" && added > 0 ? { amount: Math.round(added), temperature: water.temperature } : undefined,
    };
  }
  const moment = createMemo(
    () => {
      const { shot, stage, kind } = drink;
      return shot?.phase === "over" && shot.id ? { id: shot.id, isDone: stage === "done", kind } : undefined;
    },
    { equals: (a, b) => a?.id === b?.id && a?.isDone === b?.isDone && a?.kind === b?.kind },
  );
  let last: string | undefined;
  createEffect(moment, (now) => {
    if (!now) return;
    const noted = untrack(describe);
    const text = JSON.stringify([now.id, noted]);
    if (text === last) return;
    last = text;
    void station.history.note(now.id, { drink: noted });
  });
}
