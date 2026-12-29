// Where a value is saved, as somebody would say it.

import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTasting } from "../drink/tasting.ts";
import type { Source } from "../drink/unsaved.ts";
import { aboutDrink } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";

export function useSourceName(): (source: Source) => string {
  const drink = useDrink();
  const shelf = useShelf();
  const tasting = useTasting();
  const { drinks } = useKitchen();
  const coffee = () => (shelf.chosen ? shelf.nameOf(shelf.chosen) : "this coffee");
  return (source) => {
    switch (source.type) {
      case "coffee":
        return coffee();
      case "coffeeInDrink":
        return `${coffee()} ${aboutDrink(drinks.now, tasting.shotFor).name}`;
      case "drink":
        return drink.about.name;
      case "milk":
        // "Whole" alone reads as the whole drink.
        return `${drink.milk.milk.name} Milk`;
      case "pitcher":
        return "Pitcher";
      case "style":
        return source.style.name;
    }
  };
}
