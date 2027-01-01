import { Show } from "solid-js";
import { BagPicture, heightFor } from "../components/BagPicture.tsx";
import { Switch } from "../components/Switch.tsx";
import { wordsOn } from "../drink/bag-words.ts";
import { useShelf } from "../drink/shelf.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { BagLook } from "../station/bag-look.ts";
import type { Coffee } from "../station/coffees.ts";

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
