import type { ParentProps } from "solid-js";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { useShelf } from "../drink/shelf.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { CoffeeList } from "./CoffeeList.tsx";
import { doseAtGrind, ratioOf } from "./words.ts";

interface Props {
  readonly title: string;
  readonly chosen: CoffeeId | undefined;
  readonly onChoose: (id: CoffeeId) => void;
  readonly onClose: () => void;
  /** Which ones can be chosen here. Without it, all can. */
  readonly only?: (coffee: Coffee) => boolean;
  readonly actions?: ParentProps["children"];
}

/** The coffees, to choose one of them. */
export function CoffeePicker(props: Props) {
  const shelf = useShelf();
  return (
    <Sheet title={props.title} onClose={() => props.onClose()} actions={props.actions}>
      <CoffeeList only={props.only}>
        {(coffee) => (
          <SheetRow
            name={shelf.nameOf(coffee())}
            caption={coffee().id === shelf.usual?.id ? "Your usual" : undefined}
            detail={aboutIt(coffee())}
            figure={leftOf(coffee())}
            isChosen={coffee().id === props.chosen}
            onPress={() => {
              props.onChoose(coffee().id);
              props.onClose();
            }}
          />
        )}
      </CoffeeList>
    </Sheet>
  );

  /** They go by roaster, so it says whose each is. */
  function aboutIt({ id, roaster }: Coffee): string {
    const recipe = shelf.recipeOf(id);
    if (recipe) return [roaster, shortRecipe(recipe)].filter(Boolean).join(", ");
    return roaster ? `${roaster}, not brewed here yet` : "Not brewed here yet";
  }
  function leftOf(coffee: Coffee): string {
    const left = shelf.countsBags ? shelf.bagsOf(coffee)[0]?.left : undefined;
    return left === undefined ? "" : `${Math.round(left)}g left`;
  }
}

/** "18g at 2.4, 1:2". */
const shortRecipe = (recipe: CoffeeRecipe): string =>
  `${doseAtGrind(recipe.dose, recipe.grind)}, ${ratioOf(recipe.dose, recipe.targetYield)}`;
