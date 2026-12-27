import { createSignal, For, Show, useContext } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Pill } from "../components/Pill.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { useShelf } from "../drink/shelf.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Coffee } from "../station/coffees.ts";
import { OpenTabContext } from "../shell/open-tab.ts";
import { AddCoffee } from "./CoffeeForms.tsx";
import { doseAtGrind, ratioOf } from "./words.ts";

/** Which coffee, and the way to another. */
export function CoffeeButton(props: { readonly isLocked?: boolean }) {
  const shelf = useShelf();
  const [isOpen, setIsOpen] = createSignal(false);
  const hasAny = () => (shelf.all?.length ?? 0) > 0;
  const close = () => setIsOpen(false);
  return (
    <>
      <ChoiceButton
        label="Coffee"
        name={shelf.chosen ? shelf.nameOf(shelf.chosen) : hasAny() ? "Choose a coffee" : "Add a coffee"}
        detail="Coffee"
        icon="coffee"
        tone="coffee"
        isLocked={props.isLocked ?? false}
        onPress={() => setIsOpen(true)}
      />
      <Show when={isOpen()}>
        <Show when={hasAny()} fallback={<AddCoffee onClose={close} />}>
          <CoffeeSheet onClose={close} />
        </Show>
      </Show>
    </>
  );
}

function CoffeeSheet(props: { readonly onClose: () => void }) {
  const shelf = useShelf();
  const openTab = useContext(OpenTabContext);
  return (
    <Sheet
      title="Coffee"
      onClose={() => props.onClose()}
      actions={<Pill onPress={() => openTab("coffee")}>Manage coffees</Pill>}
    >
      <For each={shelf.all ?? []} keyed={({ id }) => id}>
        {(coffee) => (
          <SheetRow
            name={shelf.nameOf(coffee())}
            caption={coffee().id === shelf.usual?.id ? "Your usual" : undefined}
            detail={shortRecipe(shelf.recipeOf(coffee().id))}
            figure={leftOf(coffee())}
            isChosen={coffee().id === shelf.chosen?.id}
            onPress={() => {
              shelf.choose(coffee().id);
              props.onClose();
            }}
          />
        )}
      </For>
    </Sheet>
  );

  function leftOf(coffee: Coffee): string {
    const left = shelf.countsBags ? shelf.bagsOf(coffee)[0]?.left : undefined;
    return left === undefined ? "" : `${Math.round(left)}g left`;
  }
}

/** "18g at 2.4, 1:2". */
const shortRecipe = (recipe: CoffeeRecipe | undefined): string =>
  recipe
    ? `${doseAtGrind(recipe.dose, recipe.grind)}, ${ratioOf(recipe.dose, recipe.targetYield)}`
    : "Not brewed here yet";
