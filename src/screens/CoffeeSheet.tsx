import { createSignal, Show, useContext } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Pill } from "../components/Pill.tsx";
import { useShelf } from "../drink/shelf.ts";
import { OpenTabContext } from "../shell/open-tab.ts";
import { AddCoffee } from "./CoffeeForms.tsx";
import { CoffeePicture, createPictures } from "./CoffeePicture.tsx";
import styles from "./CoffeeSheet.module.css";
import { CoffeePicker } from "./CoffeePicker.tsx";

/** Which coffee, and the way to another. */
export function CoffeeButton(props: { readonly isLocked?: boolean }) {
  const shelf = useShelf();
  const [isOpen, setIsOpen] = createSignal(false);
  const hasAny = () => (shelf.all?.length ?? 0) > 0;
  const openTab = useContext(OpenTabContext);
  const pictures = createPictures();
  const look = () => pictures.lookOf(shelf.chosen);
  const close = () => setIsOpen(false);
  return (
    <>
      <ChoiceButton
        label="Coffee"
        name={shelf.chosen ? shelf.nameOf(shelf.chosen) : hasAny() ? "Choose a coffee" : "Add a coffee"}
        detail="Coffee"
        icon={look() ? undefined : "coffee"}
        picture={
          // With a `<Show>` here there would always be something, and so an empty space beside the icon.
          look() &&
          shelf.chosen && (
            <span class={styles.picture}>
              <CoffeePicture coffee={shelf.chosen} width={32} />
            </span>
          )
        }
        tone="coffee"
        isLocked={props.isLocked ?? false}
        onPress={() => setIsOpen(true)}
      />
      <Show when={isOpen()}>
        <Show when={hasAny()} fallback={<AddCoffee onClose={close} />}>
          <CoffeePicker
            title="Coffee"
            chosen={shelf.chosen?.id}
            onChoose={(id) => shelf.choose(id)}
            onClose={close}
            actions={<Pill onPress={() => openTab("coffee")}>Manage coffees</Pill>}
          />
        </Show>
      </Show>
    </>
  );
}
