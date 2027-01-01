// What's written on the picture of a bag. Ritual knows the names better than an AI that read them from a photo.

import type { BagLook } from "../station/bag-look.ts";
import type { CoffeeNames } from "../station/coffees.ts";
import { isMeant, shortened } from "./similar.ts";

/** With the capitals that it has on the bag, if it's all one or the other there. */
function asOnBag(name: string, read: string): string {
  if (read === read.toUpperCase()) return name.toUpperCase();
  return read === read.toLowerCase() ? name.toLowerCase() : name;
}

/** The largest lettering can be a line of the roaster's coffees, such as "Doyenne", and then it stays what it is. */
export function wordsOn(
  { brand, name }: BagLook,
  coffee: CoffeeNames,
): { readonly brand: string; readonly name: string } {
  const roaster = shortened(coffee.roaster, "roaster");
  return {
    brand: brand ? (isMeant(brand.text, coffee.roaster, "roaster") ? asOnBag(roaster, brand.text) : brand.text) : "",
    name: name ? asOnBag(coffee.name, name.text) : "",
  };
}
