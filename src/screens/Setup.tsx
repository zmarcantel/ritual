import { createSignal, Match, Show, Switch } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { GrindField } from "../components/GrindField.tsx";
import { InTheWay, MainButton } from "../components/NextThing.tsx";
import { Figure } from "../components/Figure.tsx";
import { Pill } from "../components/Pill.tsx";
import { UnsavedDot } from "../components/UnsavedDot.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useUnits } from "../components/units.ts";
import { useCleaning } from "../drink/cleaning.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTasting } from "../drink/tasting.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { DOSES, GRINDS } from "../drink/recipe.ts";
import { CHOCOLATE_AMOUNTS, MILK_AMOUNTS } from "../kitchen/drinks.ts";
import { DrinkButton } from "./DrinkButton.tsx";
import { Changed } from "./Changed.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { CoffeeButton } from "./CoffeeSheet.tsx";
import { NewBag } from "./CoffeeForms.tsx";
import { GrinderButton } from "./GrinderSheet.tsx";
import { MilkButton } from "./MilkSheet.tsx";
import { RateLast } from "./Rating.tsx";
import { RinseFirst, useWaterProblem } from "./WhatsNext.tsx";
import { ProfileSheet } from "./ProfileSheet.tsx";
import { createStay } from "../theme/motion.ts";
import { StyleButton } from "./StyleButton.tsx";
import styles from "./Setup.module.css";
import { useSharing } from "../drink/sharing.ts";
import { ImportOffer } from "./ImportSheet.tsx";
import { SettleDrink } from "./SettleDrink.tsx";
import { SettleGrinder } from "./SettleGrinder.tsx";
import { doseFit } from "../drink/dose.ts";
import { WeighingRing } from "./WeighingRing.tsx";
import { grinderName, tastesInWords, turnGrinder, whatMayHelp } from "./words.ts";
import { grams } from "../kitchen/units.ts";

interface Props {
  readonly onEarlier: () => void;
}

/** The whole order on one screen, and weighing and grinding, which people do as one. */
export function Setup(props: Props) {
  const drink = useDrink();
  return (
    <Show when={drink.about.hasCoffee} fallback={<ChocolateSetup onEarlier={props.onEarlier} />}>
      <CoffeeSetup onEarlier={props.onEarlier} />
    </Show>
  );
}

function CoffeeSetup(props: Props) {
  const units = useUnits();
  const cleaning = useCleaning();
  const drink = useDrink();
  const { recipe } = drink;
  const shelf = useShelf();
  const tasting = useTasting();
  const sharing = useSharing();
  const waterProblem = useWaterProblem();
  const [isChoosing, setIsChoosing] = createSignal(false);
  const [hasNewBag, setHasNewBag] = createSignal(false);
  const offer = createStay(() => drink.isSpareShotFresh);
  const offersShot = () => drink.spareShot !== undefined && offer() !== "gone";
  const isLeaving = () => offersShot() && offer() === "leaving";
  /** One thing at a time, and what matters most comes first. */
  const first = () => {
    if (drink.hasOldPuck) return "Knock out the old puck.";
    if (offersShot()) return "You just pulled an Espresso.";
    if (isLow()) return `Only ${units.written("weight", shelf.tooLittle ?? 0)} left in this bag.`;
    if (shelf.hasNoBag) return "No open bag.";
    if (shelf.isBagFresh) return "New bag: the grind may need a change.";
    const { grinder, grinderWasAt } = shelf;
    if (grinder && shelf.isNewToGrinder) {
      const guess = shelf.guessedGrind;
      const name = grinderName(grinder.grinder);
      return `First time on the ${name}.${guess !== undefined && guess === recipe.grind ? ` ${guess} is only a guess.` : ""}`;
    }
    return turnGrinder(recipe.grind, grinderWasAt);
  };
  const lastTaste = () => {
    const { lastTastes } = tasting;
    return lastTastes.length === 0
      ? undefined
      : `Last one was ${tastesInWords(lastTastes)}. ${whatMayHelp(lastTastes)}`;
  };
  const isLow = () => !drink.hasOldPuck && !offersShot() && shelf.tooLittle !== undefined;
  const needsBag = () => !drink.hasOldPuck && !offersShot() && shelf.hasNoBag;
  /** Another open bag with a dose in it. */
  const fuller = () => {
    const { chosen } = shelf;
    const bag = chosen && shelf.bagsOf(chosen).find(({ left }) => left !== undefined && left >= recipe.dose);
    return bag && { coffee: chosen.id, bag: bag.id, left: Math.round(bag.left ?? 0) };
  };
  return (
    <>
      <Frame
        top={
          <>
            <DrinkSteps onEarlier={() => props.onEarlier()} />
            <div class={styles.strip}>
              <Show
                when={shelf.unsettled}
                fallback={
                  <Show
                    when={sharing.changed}
                    fallback={
                      <Show when={sharing.importing.isNew} fallback={tasting.asksNow && <RateLast canWait />}>
                        <ImportOffer />
                      </Show>
                    }
                  >
                    <SettleDrink />
                  </Show>
                }
              >
                <SettleGrinder />
              </Show>
            </div>
          </>
        }
        notices={
          <Changed
            fields={["dose", "grind"]}
            first={first()}
            isLeaving={isLeaving()}
            otherwise={lastTaste()}
            isBeside
            left={
              <>
                <Show when={offersShot() && !cleaning.hasDetergent}>
                  <div class={styles.offer} data-leaving={isLeaving()}>
                    <Pill tone={drink.about.adds === "milk" ? "steam" : "water"} onPress={() => drink.useSpareShot()}>
                      Convert last shot
                    </Pill>
                  </div>
                </Show>
                <Show when={isLow() || needsBag()}>
                  <div class={styles.bags}>
                    <Pill onPress={() => setHasNewBag(true)}>New bag</Pill>
                    <Show when={fuller()}>
                      {(now) => (
                        <Pill onPress={() => shelf.useBag(now().coffee, now().bag)}>
                          Use the {units.written("heap", now().left)} bag
                        </Pill>
                      )}
                    </Show>
                  </div>
                </Show>
              </>
            }
          />
        }
        onward={
          <Show when={!cleaning.hasDetergent} fallback={<RinseFirst />}>
            <Show
              when={waterProblem()}
              fallback={
                <MainButton goesOn onPress={() => drink.open("brew")}>
                  Next: Brew
                </MainButton>
              }
            >
              {(problem) => <InTheWay>{problem()}</InTheWay>}
            </Show>
          </Show>
        }
      >
        <div class={styles.columns}>
          <div class={styles.column}>
            <WeighingRing label="Dose" target={recipe.dose} fit={doseFit} />
            <Stepper
              label="Dose"
              value={recipe.dose}
              kind="weight"
              range={DOSES}
              showsValue
              isUnsaved={recipe.was("dose") !== undefined}
              onChange={(dose) => recipe.change({ dose })}
            />
          </div>
          <div class={styles.choices}>
            <DrinkButton />
            <StyleButton />
            <CoffeeButton />
            <ChoiceButton
              label="Profile"
              name={cleaning.coffeeProfile ?? "Unavailable"}
              detail="Profile"
              icon="brew"
              isLocked={!cleaning.coffeeProfile}
              onPress={() => setIsChoosing(true)}
            />
            <Show when={drink.about.adds === "milk"}>
              <MilkButton />
            </Show>
          </div>
          <div class={styles.column}>
            <div class={styles.label}>
              Grind
              <Show when={recipe.was("grind") !== undefined}>
                <UnsavedDot />
              </Show>
            </div>
            <GrindField
              value={recipe.grind}
              range={{ ...GRINDS, step: shelf.grinder?.grinder.step ?? GRINDS.step }}
              onChange={(grind) => recipe.change({ grind })}
            />
            <GrinderButton />
          </div>
        </div>
      </Frame>
      <Show when={isChoosing()}>
        <ProfileSheet onClose={() => setIsChoosing(false)} />
      </Show>
      <Show when={hasNewBag() && shelf.chosen}>
        {(coffee) => <NewBag coffee={coffee()} onClose={() => setHasNewBag(false)} />}
      </Show>
    </>
  );
}

/** The chocolate takes the place of the coffee, and the milk that of the grind. */
function ChocolateSetup(props: Props) {
  const drink = useDrink();
  const unsaved = useUnsaved();
  const waterProblem = useWaterProblem();
  return (
    <Frame
      top={
        <>
          <DrinkSteps onEarlier={() => props.onEarlier()} />
          <div class={styles.strip} />
        </>
      }
      onward={
        <Show
          when={waterProblem()}
          fallback={
            <MainButton goesOn onPress={() => drink.open("milk")}>
              Next: Milk
            </MainButton>
          }
        >
          {(problem) => <InTheWay>{problem()}</InTheWay>}
        </Show>
      }
    >
      <div class={styles.columns}>
        <div class={styles.column}>
          <WeighingRing label="Chocolate" target={drink.chocolate} />
          <Stepper
            label="Chocolate"
            value={drink.chocolate}
            kind="weight"
            range={CHOCOLATE_AMOUNTS}
            showsValue
            {...unsaved.about("chocolate")}
            onChange={(value) => drink.changeChocolate(value)}
          />
        </div>
        <div class={styles.choices}>
          <DrinkButton />
          <StyleButton />
          <MilkButton />
        </div>
        <div class={styles.column}>
          <div class={styles.label}>Milk</div>
          <Stepper
            label="Milk"
            value={drink.milk.inDrink}
            kind={drink.milk.milk}
            range={MILK_AMOUNTS}
            showsValue
            {...unsaved.about("milk")}
            onChange={(value) => drink.milk.changeInDrink(grams(value))}
          />
        </div>
      </div>
    </Frame>
  );
}

/** Setup after the shot: what it was made with, as plain numbers. */
export function SetupLookBack() {
  const units = useUnits();
  const cleaning = useCleaning();
  const drink = useDrink();
  const used = () => drink.shot?.recipe;
  return (
    <Frame
      top={<DrinkSteps />}
      notices={<p class={styles.locked}>{LOCKED[drink.waitsFor ?? "water"]}</p>}
      onward={<BackToAddition />}
    >
      <div class={styles.columns}>
        <div class={styles.column}>
          <div class={styles.label}>Dose</div>
          <Figure number={units.number("weight", used()?.dose ?? drink.recipe.dose)} kind="weight" size={44} />
        </div>
        <div class={styles.choices}>
          <CoffeeButton isLocked />
          <ChoiceButton
            label="Profile"
            name={cleaning.coffeeProfile ?? "Unavailable"}
            detail="Profile"
            icon="brew"
            isLocked
            onPress={() => {}}
          />
          <Show when={drink.waitsFor === "milk"}>
            <MilkButton />
          </Show>
        </div>
        <div class={styles.column}>
          <div class={styles.label}>Grind</div>
          <Figure number={used()?.grind ?? drink.recipe.grind ?? "–"} kind="none" size={44} />
        </div>
      </div>
    </Frame>
  );
}

const LOCKED = {
  milk: "The shot is pulled, so only the milk can change.",
  water: "The shot is pulled.",
} as const;

/** From an earlier step to the one that's under way, in that one's color. */
export function BackToAddition() {
  const drink = useDrink();
  return (
    <Switch>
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
