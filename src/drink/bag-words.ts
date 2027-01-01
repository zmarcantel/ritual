// What's written on the picture of a bag. Ritual knows the names better than an AI that read them from a photo.

import type { BagLook } from "../station/bag-look.ts";
import { folded } from "../kitchen/renames.ts";
import type { CoffeeNames } from "../station/coffees.ts";
import { isMeant, shortened } from "./similar.ts";

/** With the capitals that it has on the bag, if it's all one or the other there. */
function asOnBag(name: string, read: string): string {
  if (read === read.toUpperCase()) return name.toUpperCase();
  return read === read.toLowerCase() ? name.toLowerCase() : name;
}

/** "ONYX" on a bag of Onyx Coffee Lab is right as it is. Only what was misread takes the roaster's own name. */
function brandOn(read: string, roaster: string): string {
  if (` ${folded(roaster)} `.includes(` ${folded(read)} `) || !isMeant(read, roaster, "roaster")) return read;
  return asOnBag(shortened(roaster, "roaster"), read);
}

/** The largest lettering can be a line of the roaster's coffees, such as "Doyenne", and then it stays what it is. */
export function wordsOn(
  { brand, name }: BagLook,
  coffee: CoffeeNames,
): { readonly brand: string; readonly name: string } {
  return {
    brand: brand ? brandOn(brand.text, coffee.roaster) : "",
    name: name ? asOnBag(coffee.name, name.text) : "",
  };
}
