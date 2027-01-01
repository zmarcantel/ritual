// What a coffee without settings was made with the last time, by whatever skin. Somebody who comes from another one has all their coffees
// set up this way. It only becomes the coffee's own when somebody chooses it, and what Ritual has saved is never changed.

import { createEffect, createMemo, createSignal, untrack } from "solid-js";
import { profileOf } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { WITHOUT_GRINDER, type GrindKey, type ShelfNotes } from "../kitchen/shelf-notes.ts";
import type { CoffeeId } from "../station/coffees.ts";
import { makeOf, type GrinderRecord } from "../station/grinder.ts";
import { isDrinkProfile } from "../station/machine-messages.ts";
import type { EarlierShot } from "../station/saved-shot.ts";
import type { Station } from "../station/station.ts";
import { withDialIn } from "./dial-in.ts";
import type { Naming } from "./naming.ts";

/** A shot that says enough. */
type Made = EarlierShot & { readonly recipe: { readonly dose: number; readonly targetYield: number } };
const isMade = (shot: EarlierShot): shot is Made =>
  shot.recipe.dose !== undefined &&
  shot.recipe.targetYield !== undefined &&
  (shot.profile === undefined || isDrinkProfile(shot.profile));

/** Another skin only notes the grinder's name, if anything. Then its number may be from any grinder. */
function keyOfShot({ grinder }: EarlierShot, records: readonly GrinderRecord[]): GrindKey {
  const all = records.flatMap(({ burrs }) => burrs);
  if (grinder?.burrs && all.some(({ id }) => id === grinder.burrs)) return grinder.burrs;
  const named = records.find((record) => makeOf(record) === grinder?.name);
  return named?.burrs.length === 1 ? named.burrs[0].id : WITHOUT_GRINDER;
}

export interface FromShots {
  /** These notes, with the coffee's last shot where they say nothing about it. */
  readonly added: (notes: ShelfNotes, id: CoffeeId) => ShelfNotes;
  /** `undefined` if that's done already. */
  readonly look: (id: CoffeeId) => Promise<void> | undefined;
}

export function createFromShots(station: Station, { shelf: notes, drinks }: Kitchen, naming: Naming): FromShots {
  /** The same as `found`, but up to date at once. */
  const known = new Map<CoffeeId, Made>();
  const [found, setFound] = createSignal<ReadonlyMap<CoffeeId, Made>>(new Map());
  const looked = new Set<CoffeeId>();
  const looking = new Map<CoffeeId, Promise<void>>();

  async function ask(id: CoffeeId): Promise<void> {
    const coffee = untrack(() => station.coffees.all?.find((each) => each.id === id));
    const shots = coffee && (await station.history.askLatest(untrack(() => naming.asked(coffee))));
    looking.delete(id);
    // Decaid didn't answer, so the next one who wants to know asks again.
    if (!shots) return;
    looked.add(id);
    const last = shots.find(isMade);
    if (!last) return;
    known.set(id, last);
    setFound(new Map(known));
  }
  function look(id: CoffeeId): Promise<void> | undefined {
    if (looked.has(id)) return undefined;
    const now = looking.get(id) ?? ask(id);
    looking.set(id, now);
    return now;
  }
  createEffect(
    createMemo(
      () =>
        // Before that, every coffee seems to have none.
        station.store.all === undefined
          ? []
          : (station.coffees.all ?? []).map(({ id }) => id).filter((id) => notes.now.recipes[id] === undefined),
      { equals: (a, b) => a.join() === b.join() },
    ),
    (ids) => {
      // One after another, because there can be many.
      void (async () => {
        for (const id of ids) await look(id);
      })();
    },
  );

  return {
    look,
    added(all, id) {
      found();
      const shot = known.get(id);
      if (!shot || all.recipes[id]) return all;
      const { recipe, profile } = shot;
      const key = keyOfShot(shot, station.grinder.records);
      const title = profile?.title ?? undefined;
      // One that the drink has anyway doesn't become the coffee's own, or it wouldn't follow the drink any more.
      const isDrinks = title === profileOf(drinks.now, "espresso")?.profile.title;
      const grind = all.grinds[id]?.[key] ?? recipe.grind;
      return withDialIn(all, id, key, { ...recipe, grind }, { own: isDrinks ? undefined : profile, dialedWith: title });
    },
  };
}
