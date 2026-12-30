import { createSignal, Show } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { CupPicture } from "../components/CupPicture.tsx";
import { useDrink } from "../drink/drink.ts";
import { DrinkMenu } from "./DrinkMenu.tsx";

/** Which drink it is, and the way to another. */
export function DrinkButton() {
  const drink = useDrink();
  const [isOpen, setIsOpen] = createSignal(false);
  return (
    <>
      <ChoiceButton
        label="Drink"
        name={drink.about.name}
        detail="Drink"
        picture={<CupPicture cup={drink.about.cup} />}
        onPress={() => setIsOpen(true)}
      />
      <Show when={isOpen()}>
        <DrinkMenu onClose={() => setIsOpen(false)} />
      </Show>
    </>
  );
}
