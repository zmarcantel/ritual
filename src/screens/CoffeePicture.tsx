import { Show } from "solid-js";
import { BagPicture, heightFor } from "../components/BagPicture.tsx";
import { Icon } from "../components/Icon.tsx";
import { Switch } from "../components/Switch.tsx";
import { wordsOn } from "../drink/bag-words.ts";
import { useShelf } from "../drink/shelf.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { BagLook } from "../station/bag-look.ts";
import type { Coffee } from "../station/coffees.ts";
import styles from "./CoffeePicture.module.css";

/** Whether to show pictures of bags, and what each coffee's looks like. */
export function createPictures() {
  const shelf = useShelf();
  const { preferences } = useKitchen();
  const lookOf = (coffee: Coffee | undefined): BagLook | undefined =>
    preferences.now.bagPictures ? coffee?.look : undefined;
  return {
    lookOf,
    /** Otherwise a list would have an empty space in every row. */
    hasAny: () => shelf.all?.some((coffee) => lookOf(coffee) !== undefined) ?? false,
  };
}

interface Props {
  readonly coffee: Coffee;
  readonly width: number;
}

/** What a coffee's bag looks like, if that's known and somebody wants to see it. */
export function CoffeePicture(props: Props) {
  const { lookOf } = createPictures();
  return (
    <Show when={lookOf(props.coffee)}>
      {(look) => {
        const words = () => wordsOn(look(), props.coffee);
        return <BagPicture look={look()} brand={words().brand} name={words().name} width={props.width} />;
      }}
    </Show>
  );
}

/** On the coffee's page, where a tap changes it. */
export function CoffeePictureButton(props: Props & { readonly onPress: () => void }) {
  const { preferences } = useKitchen();
  return (
    <Show when={preferences.now.bagPictures}>
      <button
        type="button"
        class={styles.button}
        data-empty={props.coffee.look === undefined}
        style={{ width: `${props.width}px`, height: `${heightFor(props.width)}px` }}
        aria-label={props.coffee.look ? "Change picture" : undefined}
        onClick={() => props.onPress()}
      >
        <Show
          when={props.coffee.look}
          fallback={
            <>
              <Icon name="add" size={26} />
              Add picture
            </>
          }
        >
          <CoffeePicture coffee={props.coffee} width={props.width} />
        </Show>
      </button>
    </Show>
  );
}

/** In the form of a coffee. It leads to a sheet of its own, so its arrow doesn't point down. */
export function CoffeePictureRow(props: { readonly coffee: Coffee; readonly onPress: () => void }) {
  const { preferences } = useKitchen();
  return (
    <Show when={preferences.now.bagPictures}>
      <button type="button" class={styles.row} onClick={() => props.onPress()}>
        <CoffeePicture coffee={props.coffee} width={34} />
        <b>Bag picture</b>
        <Icon name="next" size={18} />
      </button>
    </Show>
  );
}

/** In a list. Without a picture it's an empty space, so that the names stay below each other. */
export function CoffeePictureInList(props: Props) {
  const pictures = createPictures();
  return (
    <Show when={pictures.hasAny()}>
      <span style={{ flex: "none", width: `${props.width}px`, height: `${heightFor(props.width)}px` }}>
        <CoffeePicture coffee={props.coffee} width={props.width} />
      </span>
    </Show>
  );
}

/** Beside each way to scan a bag. It's the same as the one in the settings. */
export function PictureSwitch() {
  const { preferences } = useKitchen();
  return (
    <Switch
      label="Bag picture"
      isOn={preferences.now.bagPictures}
      onChange={(bagPictures) => preferences.change((now) => ({ ...now, bagPictures }))}
    />
  );
}
