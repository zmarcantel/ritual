import { ChoiceRow } from "../components/ChoiceRow.tsx";
import { CupPicture } from "../components/CupPicture.tsx";
import { useDrink } from "../drink/drink.ts";
import { DRINK_KINDS, DRINKS } from "../kitchen/drinks.ts";

/** What to make. It can still change after the shot. */
export function DrinkRow() {
  const drink = useDrink();
  const isRunning = () => ["pouring", "settling", "steaming", "pouringWater"].includes(drink.stage);
  return (
    <ChoiceRow
      label="Drink"
      choices={DRINK_KINDS.map((kind) => ({
        value: kind,
        name: DRINKS[kind].name,
        picture: () => <CupPicture kind={kind} />,
      }))}
      chosen={drink.kind}
      height="low"
      isLocked={isRunning()}
      onChoose={(kind) => drink.become(kind)}
    />
  );
}
