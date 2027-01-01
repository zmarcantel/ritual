import { createSignal, Show, untrack, type ParentProps } from "solid-js";
import { ChoiceRow } from "../components/ChoiceRow.tsx";
import { CupPicture } from "../components/CupPicture.tsx";
import { Pill } from "../components/Pill.tsx";
import { settledNumber } from "../components/quantity.ts";
import { within } from "../components/range.ts";
import { Sheet } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { TextField } from "../components/TextField.tsx";
import { useDrink } from "../drink/drink.ts";
import { DOSES, TEMPERATURES } from "../drink/recipe.ts";
import { useShelf } from "../drink/shelf.ts";
import { RATIOS } from "../drink/styled.ts";
import {
  aboutDrink,
  aboutOwn,
  allDrinks,
  FIRST_DRINKS,
  hasOwnShot,
  MILK_AMOUNTS,
  ownDrink,
  settingsOf,
  STANDARD_DRINKS,
  WATER_IN_DRINK,
  withDrink,
  withoutDrink,
  type DrinkKind,
  type NewDrink,
  type OwnDrink,
  type OwnDrinkId,
  type OwnProfile,
  type OwnShot,
  type StandardDrink,
} from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { newId } from "../kitchen/new-id.ts";
import { inVolume } from "../components/units.ts";
import { grams, milliliters } from "../kitchen/units.ts";
import { chosenMilk } from "../kitchen/milks.ts";
import styles from "./DrinkForm.module.css";
import { Form, FormCaption, FormLine } from "./Form.tsx";
import { ProfileField } from "./ProfileField.tsx";

const USUAL_TEMPERATURE = 93;

interface Props {
  /** Left out for a new one. */
  readonly kind: DrinkKind | undefined;
  /** What a new one was made of already, so that it only needs a name. */
  readonly made?: { readonly drink: NewDrink; readonly onAdd: (drink: OwnDrink) => void };
  readonly onBack: () => void;
  /** Once it's in the drink that's being made. */
  readonly onDone: () => void;
}

/** What's in a drink, and what its shot has of its own. Those that come with Ritual keep their name. */
export function DrinkForm(props: Props) {
  const drink = useDrink();
  const shelf = useShelf();
  const { drinks, milks } = useKitchen();
  const kind = untrack(() => props.kind);
  const own = untrack(() => kind && ownDrink(drinks.now, kind));
  const made = untrack(() => props.made);
  const first = untrack(() => made?.drink ?? (kind ? settingsOf(drinks.now, kind) : FIRST_DRINKS.of.flatWhite));
  const [name, setName] = createSignal(own?.name ?? "");
  const [like, setLike] = createSignal<StandardDrink>(own?.like ?? made?.drink.like ?? "flatWhite");
  const [milk, setMilk] = createSignal(first.milk);
  const [water, setWater] = createSignal(first.water);
  const [shot, setShot] = createSignal<OwnShot>(first.shot);
  const [isAsCoffee, setIsAsCoffee] = createSignal(!hasOwnShot(first.shot));
  const [profile, setProfile] = createSignal<OwnProfile | undefined>(first.profile);

  const hasName = kind === undefined || own !== undefined;
  const about = () =>
    hasName
      ? aboutOwn({ name: name().trim(), like: like(), milk: milk(), water: water() })
      : aboutDrink(drinks.now, kind);
  const isTaken = () => {
    const wanted = name().trim().toLowerCase();
    return allDrinks(drinks.now).some(
      (other) => other !== kind && aboutDrink(drinks.now, other).name.toLowerCase() === wanted,
    );
  };
  const change = (part: OwnShot) => setShot((now) => ({ ...now, ...part }));
  /** Where a value starts that the drink has had from the coffee so far. */
  const coffees = () => (shelf.chosen && shelf.recipeOf(shelf.chosen.id)) ?? shelf.current;

  function startFrom(next: StandardDrink): void {
    const settings = settingsOf(drinks.now, next);
    setLike(next);
    setMilk(settings.milk);
    setWater(settings.water);
    setShot(settings.shot);
    setProfile(settings.profile);
    setIsAsCoffee(!hasOwnShot(settings.shot));
  }
  function save(): void {
    const part = { milk: milk(), water: water(), shot: isAsCoffee() ? {} : shot(), profile: profile() };
    if (kind && !own) drinks.change((now) => withDrink(now, kind, part));
    else {
      const id = own?.id ?? (newId() as OwnDrinkId);
      const { ownTimes = {} } = own ?? made?.drink ?? {};
      const its: OwnDrink = { ...part, ownTimes, id, name: name().trim(), like: like() };
      if (made) return made.onAdd(its);
      drinks.change((now) => ({ ...now, own: [...now.own.filter((other) => other.id !== id), its] }));
      if (!own) {
        drink.become(id);
        return props.onDone();
      }
    }
    // Every drink without a profile has the espresso's.
    const isEveryones = kind === "espresso" && profile()?.profile.title !== first.profile?.profile.title;
    if (kind === drink.kind || isEveryones) shelf.makeAgain();
    props.onBack();
  }
  function remove(gone: OwnDrink): void {
    const isInUse = gone.id === drink.kind;
    drinks.change((now) => withoutDrink(now, gone.id));
    if (isInUse) shelf.makeAgain();
    props.onBack();
  }

  return (
    <Sheet
      title={kind ? `Edit ${aboutDrink(drinks.now, kind).name}` : made ? "New drink" : "Add a drink"}
      isWide
      onClose={() => props.onBack()}
      actions={
        <>
          <Show when={own}>
            {(gone) => (
              <Pill isRisky onPress={() => remove(gone())}>
                Remove
              </Pill>
            )}
          </Show>
          <Pill onPress={() => props.onBack()}>Cancel</Pill>
          <Pill isMain isDisabled={hasName && (name().trim() === "" || isTaken())} onPress={save}>
            {kind ? "Save" : "Add"}
          </Pill>
        </>
      }
    >
      <Form>
        <Show when={hasName}>
          <div class={styles.name}>
            <span class={styles.cup}>
              <CupPicture cup={about().cup} />
            </span>
            <TextField
              label="Name"
              placeholder={`Morning ${made ? aboutDrink(drinks.now, made.drink.like).name : "Cortado"}`}
              value={name()}
              problem={isTaken() ? "There's one with this name." : undefined}
              onInput={setName}
            />
          </div>
        </Show>
        <Show when={!kind && !made}>
          <div>
            <FormCaption>Start from</FormCaption>
            <ChoiceRow
              label="Start from"
              height="low"
              choices={STANDARD_DRINKS.map((each) => ({ value: each, name: aboutDrink(drinks.now, each).name }))}
              chosen={like()}
              onChoose={startFrom}
            />
          </div>
        </Show>
        <div class={styles.columns}>
          <div class={styles.column}>
            <Show when={about().adds === "milk"}>
              <FormLine>
                Milk in the drink
                <Stepper
                  label="Milk in the drink"
                  value={milk()}
                  kind={inVolume(chosenMilk(milks.now))}
                  range={MILK_AMOUNTS}
                  showsValue
                  onChange={(value) => setMilk(grams(value))}
                />
              </FormLine>
            </Show>
            <Show when={about().adds === "water"}>
              <FormLine>
                Water in the drink
                <Stepper
                  label="Water in the drink"
                  value={water().amount}
                  kind="water"
                  range={WATER_IN_DRINK}
                  showsValue
                  onChange={(value) => setWater((now) => ({ ...now, amount: milliliters(value) }))}
                />
              </FormLine>
            </Show>
            <Show when={about().hasCoffee}>
              <ProfileField
                value={profile()}
                otherwise={
                  kind === "espresso"
                    ? undefined
                    : {
                        same: "Same as Espresso",
                        use: "Use Espresso's profile",
                        profile: drinks.now.of.espresso.profile,
                      }
                }
                onChange={setProfile}
              />
              <FormLine>
                Use the coffee's settings
                <Switch label="Use the coffee's settings" hidesLabel isOn={isAsCoffee()} onChange={setIsAsCoffee} />
              </FormLine>
              <Show when={!isAsCoffee()}>
                <FormCaption>The grind always comes from the coffee, because each one needs its own.</FormCaption>
              </Show>
            </Show>
          </div>
          <Show when={about().hasCoffee && !isAsCoffee()}>
            <div class={styles.own}>
              <OwnValue
                name="Ratio"
                isSet={shot().ratio !== undefined}
                onSet={() => change({ ratio: within(RATIOS, coffees().targetYield / coffees().dose) })}
                onClear={() => change({ ratio: undefined })}
              >
                <Stepper
                  label="Ratio"
                  value={shot().ratio ?? RATIOS.min}
                  kind="none"
                  write={(value) => `1:${settledNumber(value)}`}
                  range={RATIOS}
                  showsValue
                  onChange={(ratio) => change({ ratio })}
                />
              </OwnValue>
              <OwnValue
                name="Dose"
                isSet={shot().dose !== undefined}
                onSet={() => change({ dose: coffees().dose })}
                onClear={() => change({ dose: undefined })}
              >
                <Stepper
                  label="Dose"
                  value={shot().dose ?? DOSES.min}
                  kind="weight"
                  range={DOSES}
                  showsValue
                  onChange={(dose) => change({ dose })}
                />
              </OwnValue>
              <OwnValue
                name="Temperature"
                isSet={shot().temperature !== undefined}
                onSet={() =>
                  change({
                    temperature: profile()?.temperature ?? coffees().temperature ?? USUAL_TEMPERATURE,
                  })
                }
                onClear={() => change({ temperature: undefined })}
              >
                <Stepper
                  label="Temperature"
                  value={shot().temperature ?? TEMPERATURES.min}
                  kind="temperature"
                  range={TEMPERATURES}
                  showsValue
                  onChange={(temperature) => change({ temperature })}
                />
              </OwnValue>
            </div>
          </Show>
        </div>
      </Form>
    </Sheet>
  );
}

interface OwnValueProps extends ParentProps {
  readonly name: string;
  readonly isSet: boolean;
  readonly onSet: () => void;
  readonly onClear: () => void;
}

/** Something that comes from the coffee until the drink has its own. */
function OwnValue(props: OwnValueProps) {
  return (
    <div class={styles.value} role="group" aria-label={props.name}>
      <b>{props.name}</b>
      <Show when={props.isSet} fallback={<span class={styles.from}>From the coffee</span>}>
        {props.children}
      </Show>
      <Pill onPress={() => (props.isSet ? props.onClear() : props.onSet())}>{props.isSet ? "Clear" : "Set"}</Pill>
    </div>
  );
}
