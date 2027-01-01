import { createSignal, Show, type ParentProps } from "solid-js";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { useUnits, type Units } from "../components/units.ts";
import { createArranging, type Known } from "../drink/arranging.ts";
import { useShelf } from "../drink/shelf.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { CoffeeList } from "./CoffeeList.tsx";
import { CoffeePictureInList } from "./CoffeePicture.tsx";
import { SortAndFilter, SortButton, whyThere, withRoaster } from "./SortAndFilter.tsx";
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
  const units = useUnits();
  const shelf = useShelf();
  const arranging = createArranging(() => props.only);
  const [isSorting, setIsSorting] = createSignal(false);
  return (
    <>
      <Sheet title={props.title} onClose={() => props.onClose()} actions={props.actions}>
        <SortButton arranging={arranging} onOpen={() => setIsSorting(true)} />
        <CoffeeList arranging={arranging}>
          {(known) => {
            const coffee = () => known().coffee;
            return (
              <SheetRow
                picture={<CoffeePictureInList coffee={coffee()} width={38} />}
                name={shelf.nameOf(coffee())}
                caption={coffee().id === shelf.usual?.id ? "Your usual" : undefined}
                detail={aboutIt(known())}
                figure={leftOf(coffee())}
                isChosen={coffee().id === props.chosen}
                onPress={() => {
                  props.onChoose(coffee().id);
                  props.onClose();
                }}
              />
            );
          }}
        </CoffeeList>
      </Sheet>
      <Show when={isSorting()}>
        <SortAndFilter arranging={arranging} onClose={() => setIsSorting(false)} />
      </Show>
    </>
  );

  /** They go by roaster, so it says whose each is. */
  function aboutIt(known: Known): string {
    const { id, roaster } = known.coffee;
    const why = whyThere(arranging.sort, known, Date.now());
    if (why !== undefined) return withRoaster(known.coffee, why);
    const recipe = shelf.recipeOf(id);
    if (recipe) return [roaster, shortRecipe(units, recipe)].filter(Boolean).join(", ");
    return roaster ? `${roaster}, not brewed here yet` : "Not brewed here yet";
  }
  function leftOf(coffee: Coffee): string {
    const left = shelf.countsBags ? shelf.bagsOf(coffee)[0]?.left : undefined;
    return left === undefined ? "" : `${units.written("heap", left)} left`;
  }
}

/** "18g at 2.4, 1:2". */
const shortRecipe = (units: Units, recipe: CoffeeRecipe): string =>
  `${doseAtGrind(units, recipe.dose, recipe.grind)}, ${ratioOf(recipe.dose, recipe.targetYield)}`;
