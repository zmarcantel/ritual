import { createSignal, Show } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { CupPicture } from "../components/CupPicture.tsx";
import { Icon } from "../components/Icon.tsx";
import { useDrink } from "../drink/drink.ts";
import styles from "./DrinkButton.module.css";
import { DrinkMenu } from "./DrinkMenu.tsx";

interface Props {
  /** Beside the steps, where the page has no other place for it. */
  readonly isSmall?: boolean;
}

/** Which drink it is, and the way to another. It can still change after the shot. */
export function DrinkButton(props: Props) {
  const drink = useDrink();
  const [isOpen, setIsOpen] = createSignal(false);
  const isRunning = () => ["pouring", "settling", "steaming", "pouringWater"].includes(drink.stage);
  return (
    <>
      <Show
        when={props.isSmall}
        fallback={
          <ChoiceButton
            label="Drink"
            name={drink.about.name}
            detail="Drink"
            picture={<CupPicture cup={drink.about.cup} />}
            onPress={() => setIsOpen(true)}
          />
        }
      >
        <button
          type="button"
          class={styles.small}
          aria-label={`Drink: ${drink.about.name}${isRunning() ? "" : ". Change"}`}
          disabled={isRunning()}
          onClick={() => setIsOpen(true)}
        >
          <CupPicture cup={drink.about.cup} />
          <span>{drink.about.name}</span>
          <Icon name="more" size={16} />
        </button>
      </Show>
      <Show when={isOpen()}>
        <DrinkMenu onClose={() => setIsOpen(false)} />
      </Show>
    </>
  );
}
