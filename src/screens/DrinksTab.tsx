import { Match, Show, Switch } from "solid-js";
import { useDrink } from "../drink/drink.ts";
import { useTasting } from "../drink/tasting.ts";
import { RateLast } from "./Rating.tsx";
import { Brew, BrewLookBack } from "./Brew.tsx";
import { Pouring } from "./Pouring.tsx";
import { Setup, SetupLookBack } from "./Setup.tsx";
import { StoppedEarly } from "./StoppedEarly.tsx";
import { Summary } from "./Summary.tsx";
import { MilkPage } from "./MilkPage.tsx";
import { WaterPage } from "./WaterPage.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";

/** Leads through a whole drink. */
export function DrinksTab() {
  const drink = useDrink();
  const tasting = useTasting();
  return (
    <Switch>
      <Match when={drink.looksAt === "setup"}>
        <SetupLookBack />
      </Match>
      <Match when={drink.looksAt === "brew"}>
        <BrewLookBack />
      </Match>
      <Match when={drink.stage === "setup"}>
        <Setup />
      </Match>
      <Match when={drink.stage === "brew"}>
        <Brew />
      </Match>
      <Match when={drink.stage === "pouring" || drink.stage === "settling"}>
        <Pouring
          top={
            <Show when={tasting.unrated} fallback={<DrinkSteps />}>
              <RateLast canWait={false} />
            </Show>
          }
          chartHeight={250}
        />
      </Match>
      <Match when={drink.stage === "stoppedEarly"}>
        <StoppedEarly top={<DrinkSteps />} />
      </Match>
      <Match when={["milk", "steaming", "steamStopped"].includes(drink.stage)}>
        <MilkPage />
      </Match>
      <Match when={drink.stage === "water" || drink.stage === "pouringWater"}>
        <WaterPage />
      </Match>
      <Match when={drink.stage === "done"}>
        <Summary />
      </Match>
    </Switch>
  );
}
