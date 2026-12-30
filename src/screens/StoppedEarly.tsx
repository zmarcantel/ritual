import type { ParentProps } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { useUnits } from "../components/units.ts";
import { useDrink } from "../drink/drink.ts";
import { useStation } from "../station/context.ts";
import { Frame } from "./Frame.tsx";
import styles from "./StoppedEarly.module.css";

/** A shot that's far from what it was meant to weigh. Some people stop by hand on purpose, so it can count too. */
export function StoppedEarly(props: { readonly top?: ParentProps["children"] }) {
  const station = useStation();
  const drink = useDrink();
  const units = useUnits();
  const targetYield = () => units.written("weight", drink.shot?.targetYield ?? 0);
  const title = () => {
    const { weight = 0 } = drink.shot ?? {};
    const { cup } = station.guard;
    if (cup === "missing") return "The weight didn't go up";
    if (cup === "lifted") return `The cup left the scale at ${units.written("weight", weight)}`;
    return `Stopped at ${units.written("weight", weight)} of ${targetYield()}`;
  };
  const why = () => {
    switch (station.guard.stopped) {
      case "scaleLost":
        return "The scale stopped responding. ";
      case "nothingLanded":
        return "There should have been coffee on the scale by then, so Ritual stopped. You can change that in the settings, under Brewing. ";
      case "byWater":
        return `Stopped at about ${targetYield()}, by the water. `;
      default:
        return "";
    }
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
          {why()}
          The puck is spent. A new shot needs a fresh one.
        </p>
      </div>
    </Frame>
  );
}
