import { createEffect, createSignal, Match, Show, Switch } from "solid-js";
import { useDrink, type Stage } from "../drink/drink.ts";
import { comeIn } from "../theme/motion.ts";
import { middleOfPage } from "./Frame.tsx";
import { useTasting } from "../drink/tasting.ts";
import { RateLast } from "./Rating.tsx";
import { Brew, BrewLookBack, CHART } from "./Brew.tsx";
import { Pouring } from "./Pouring.tsx";
import { Setup, SetupLookBack } from "./Setup.tsx";
import { StoppedEarly } from "./StoppedEarly.tsx";
import { Summary } from "./Summary.tsx";
import { MilkLookBack, MilkPage } from "./MilkPage.tsx";
import { WaterPage } from "./WaterPage.tsx";
import { Earlier } from "./Earlier.tsx";
import { drinkInSteps, DrinkSteps } from "./DrinkSteps.tsx";

/** How far along the drink is. The next step comes in from the right, and an earlier one from the left. */
const PLACES: Readonly<Record<Stage, number>> = {
  setup: 0,
  brew: 1,
  pouring: 1,
  settling: 1,
  dripping: 1,
  stoppedEarly: 1,
  milk: 2,
  steaming: 2,
  steamStopped: 2,
  water: 2,
  pouringWater: 2,
  done: 3,
};
/** The machine has started, and what it does is on screen at once. */
const RUNNING: ReadonlySet<Stage> = new Set<Stage>(["pouring", "steaming", "pouringWater"]);

/** Leads through a whole drink. */
export function DrinksTab() {
  const drink = useDrink();
  const tasting = useTasting();
  createEffect(
    () => ({ stage: drink.looksAt ?? (drink.isToPour ? "milk" : drink.stage) }),
    ({ stage }, before) => {
      const middle = middleOfPage();
      if (!middle || !before) return;
      const name = drinkInSteps();
      if (before.stage === "setup" && stage !== "setup" && name) comeIn(name, "left");
      if (RUNNING.has(stage)) return;
      const steps = PLACES[stage] - PLACES[before.stage];
      if (steps !== 0) comeIn(middle, steps > 0 ? "right" : "left");
    },
  );
  const [isLookingBack, setIsLookingBack] = createSignal(false);
  createEffect(
    () => drink.stage,
    (stage) => {
      // Somebody has started a shot at the group head, or the drink is another one.
      if (stage !== "setup") setIsLookingBack(false);
    },
  );
  return (
    <Switch>
      <Match when={isLookingBack() && drink.stage === "setup"}>
        <Earlier onClose={() => setIsLookingBack(false)} onAgain={() => setIsLookingBack(false)} />
      </Match>
      <Match when={drink.looksAt === "setup"}>
        <SetupLookBack />
      </Match>
      <Match when={drink.looksAt === "brew"}>
        <BrewLookBack />
      </Match>
      <Match when={drink.looksAt === "milk"}>
        <MilkLookBack />
      </Match>
      <Match when={drink.stage === "setup"}>
        <Setup onEarlier={() => setIsLookingBack(true)} />
      </Match>
      <Match when={drink.stage === "brew"}>
        <Brew />
      </Match>
      <Match when={["pouring", "settling", "dripping"].includes(drink.stage)}>
        <Pouring
          top={
            <Show when={tasting.unrated} fallback={<DrinkSteps />}>
              <RateLast canWait={false} />
            </Show>
          }
          chartHeight={CHART}
        />
      </Match>
      <Match when={drink.stage === "stoppedEarly"}>
        <StoppedEarly top={<DrinkSteps />} />
      </Match>
      <Match when={["milk", "steaming", "steamStopped"].includes(drink.stage) || drink.isToPour}>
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
