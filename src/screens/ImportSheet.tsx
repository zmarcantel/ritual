import { createSignal, For, Show, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { createCommand } from "../components/command.ts";
import { CupPicture } from "../components/CupPicture.tsx";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { Scrolls } from "../components/Scrolls.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { Strip } from "../components/Strip.tsx";
import { useUnits } from "../components/units.ts";
import type { OtherRecipe, Picked } from "../drink/importing.ts";
import { useSharing } from "../drink/sharing.ts";
import { aboutDrink, allDrinks, type DrinkKind } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { SharedRecipeId } from "../station/shared-recipes.ts";
import styles from "./ImportSheet.module.css";
import { shotInWords } from "./words.ts";

/** Once for each recipe that somebody made in another app. */
export function ImportOffer() {
  const { importing } = useSharing();
  const [isOpen, setIsOpen] = createSignal(false);
  const count = () => importing.recipes.length;
  return (
    <>
      <Strip
        actions={
          <>
            <Pill onPress={() => importing.notNow()}>Not now</Pill>
            <Pill onPress={() => setIsOpen(true)}>See recipes</Pill>
          </>
        }
      >
        {count() === 1 ? "There's a recipe" : `There are ${count()} recipes`} from other apps.
      </Strip>
      <Show when={isOpen()}>
        <ImportSheet onClose={() => setIsOpen(false)} />
      </Show>
    </>
  );
}

/** Which ones to take over, and what drink each becomes. */
export function ImportSheet(props: { readonly onClose: () => void }) {
  const units = useUnits();
  const { importing } = useSharing();
  const { drinks } = useKitchen();
  // The list shouldn't change under somebody's finger.
  const recipes = untrack(() => importing.recipes);
  const [chosen, setChosen] = createSignal<Readonly<Record<SharedRecipeId, DrinkKind>>>({});
  const [ticked, setTicked] = createSignal<readonly SharedRecipeId[]>([]);
  const [asks, setAsks] = createSignal<OtherRecipe>();

  const drinkOf = (from: OtherRecipe) => chosen()[from.id] ?? from.drink;
  const isTicked = ({ id }: OtherRecipe) => ticked().includes(id);
  const pickedOf = (from: OtherRecipe, drink = drinkOf(from)): Picked | undefined => drink && { from, drink };
  const picked = () => recipes.filter(isTicked).flatMap((from) => pickedOf(from) ?? []);
  /** A ticked one that goes to the same place, so only one of them can. */
  const rivalOf = (from: OtherRecipe, drink = drinkOf(from)) => {
    const mine = pickedOf(from, drink);
    return (
      mine &&
      picked().find((other) => other.from.id !== from.id && importing.placeOf(other) === importing.placeOf(mine))?.from
    );
  };
  function tick(from: OtherRecipe, drink = drinkOf(from)): void {
    if (!drink) return void setAsks(from);
    const rival = rivalOf(from, drink);
    setChosen((now) => ({ ...now, [from.id]: drink }));
    setTicked((now) => [...now.filter((id) => id !== from.id && id !== rival?.id), from.id]);
  }
  const toggle = (from: OtherRecipe) =>
    isTicked(from) ? setTicked((now) => now.filter((id) => id !== from.id)) : tick(from);

  const detail = (from: OtherRecipe): string => {
    const words = `${from.coffee.name}, ${shotInWords(units, from.recipe)}`;
    const rival = isTicked(from) ? undefined : rivalOf(from);
    if (rival) return `${from.coffee.name} already gets “${rival.name}”`;
    const mine = pickedOf(from);
    const before = mine && importing.before(mine);
    const old = before && shotInWords(units, before);
    return old === undefined || old === shotInWords(units, from.recipe) ? words : `${words}. In Ritual: ${old}`;
  };
  function later(): void {
    importing.notNow();
    props.onClose();
  }
  const adding = createCommand(async () => {
    const result = await importing.add(untrack(picked));
    if (result.type === "done") props.onClose();
    return result;
  });

  return (
    <>
      <Sheet
        title="Recipes from other apps"
        isWide
        onClose={() => props.onClose()}
        actions={
          <>
            <Show when={adding.problem()}>
              {(problem) => (
                <span class={styles.problem} role="alert">
                  {problem()}
                </span>
              )}
            </Show>
            <Pill onPress={later}>Not now</Pill>
            <Pill isMain isDisabled={picked().length === 0 || adding.isBusy()} onPress={adding.run}>
              Add{picked().length > 0 ? ` ${picked().length}` : ""}
            </Pill>
          </>
        }
      >
        <p class={styles.about}>
          Each coffee gets the values of its recipe, in that drink. The other app keeps its recipes.
        </p>
        <Scrolls class={styles.rows}>
          <For each={recipes}>
            {(from) => (
              <div class={styles.row}>
                <button
                  type="button"
                  class={styles.pick}
                  role="checkbox"
                  aria-checked={isTicked(from) ? "true" : "false"}
                  onClick={() => toggle(from)}
                >
                  <span class={styles.check}>
                    <Show when={isTicked(from)}>
                      <Icon name="check" size={18} />
                    </Show>
                  </span>
                  <span class={styles.words}>
                    <b>{from.name}</b>
                    <small>{detail(from)}</small>
                  </span>
                </button>
                <div class={styles.drink}>
                  <Show
                    when={drinkOf(from)}
                    fallback={
                      <ChoiceButton
                        isField
                        label={`Drink for ${from.name}`}
                        name="Which drink?"
                        onPress={() => setAsks(from)}
                      />
                    }
                  >
                    {(kind) => (
                      <ChoiceButton
                        isField
                        label={`Drink for ${from.name}`}
                        name={aboutDrink(drinks.now, kind()).name}
                        picture={<CupPicture cup={aboutDrink(drinks.now, kind()).cup} />}
                        onPress={() => setAsks(from)}
                      />
                    )}
                  </Show>
                </div>
              </div>
            )}
          </For>
        </Scrolls>
      </Sheet>
      {/* Over the list, so that this stays where somebody scrolled to. */}
      <Show when={asks()}>
        {(from) => (
          <Sheet title={`Which drink is “${from().name}”?`} onClose={() => setAsks(undefined)}>
            <For each={allDrinks(drinks.now).filter((kind) => aboutDrink(drinks.now, kind).hasCoffee)}>
              {(kind) => (
                <SheetRow
                  name={aboutDrink(drinks.now, kind).name}
                  picture={<CupPicture cup={aboutDrink(drinks.now, kind).cup} />}
                  isChosen={drinkOf(from()) === kind}
                  onPress={() => {
                    tick(from(), kind);
                    setAsks(undefined);
                  }}
                />
              )}
            </For>
          </Sheet>
        )}
      </Show>
    </>
  );
}
