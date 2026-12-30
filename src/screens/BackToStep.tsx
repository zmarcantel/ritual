import { Match, Switch } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { useDrink } from "../drink/drink.ts";

/** From an earlier step to the one that's under way, in that one's color. */
export function BackToStep() {
  const drink = useDrink();
  return (
    <Switch
      fallback={
        <MainButton goesOn tone="home" onPress={() => drink.open("summary")}>
          Back to Summary
        </MainButton>
      }
    >
      <Match when={drink.waitsFor === "milk"}>
        <MainButton goesOn tone="steam" onPress={() => drink.open("milk")}>
          Back to Milk
        </MainButton>
      </Match>
      <Match when={drink.waitsFor === "water"}>
        <MainButton goesOn tone="water" onPress={() => drink.open("water")}>
          Back to Water
        </MainButton>
      </Match>
    </Switch>
  );
}
