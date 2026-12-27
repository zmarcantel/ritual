import { Match, Switch } from "solid-js";
import { useDrink } from "../drink/drink.ts";
import { Brew } from "./Brew.tsx";
import { Pouring } from "./Pouring.tsx";
import { Setup } from "./Setup.tsx";
import { StoppedEarly } from "./StoppedEarly.tsx";
import { Summary } from "./Summary.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";

/** Leads through a whole drink. For now that's always an espresso. */
export function DrinksTab() {
  const drink = useDrink();
  return (
    <Switch>
      <Match when={drink.stage === "setup"}>
        <Setup />
      </Match>
      <Match when={drink.stage === "brew"}>
        <Brew />
      </Match>
      <Match when={drink.stage === "pouring" || drink.stage === "settling"}>
        <Pouring top={<DrinkSteps />} chartHeight={250} />
      </Match>
      <Match when={drink.stage === "stoppedEarly"}>
        <StoppedEarly top={<DrinkSteps />} />
      </Match>
      <Match when={drink.stage === "done"}>
        <Summary />
      </Match>
    </Switch>
  );
}
