import type { ParentProps } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { settledNumber, written } from "../components/quantity.ts";
import { useDrink } from "../drink/drink.ts";
import { useStation } from "../station/context.ts";
import { Frame } from "./Frame.tsx";
import styles from "./StoppedEarly.module.css";

/** A shot that's far from what it was meant to weigh. Some people stop by hand on purpose, so it can count too. */
export function StoppedEarly(props: { readonly top?: ParentProps["children"] }) {
  const station = useStation();
  const drink = useDrink();
  const title = () => {
    const { weight = 0, targetYield = 0 } = drink.shot ?? {};
    return `Stopped at ${settledNumber(weight)}g of ${written({ value: targetYield, unit: "g" })}`;
  };
  return (
    <Frame
      top={props.top}
      next={
        <>
          <MainButton onPress={() => drink.startNew()}>Brew again</MainButton>
          <MainButton isQuiet onPress={() => drink.accept()}>
            Continue anyway
          </MainButton>
        </>
      }
    >
      <div class={styles.about}>
        <h1>{title()}</h1>
        <p>
          {station.guard.stopped === "scaleLost" ? "The scale stopped responding. " : ""}
          The puck is spent. A new shot needs a fresh one.
        </p>
      </div>
    </Frame>
  );
}
