import { createSignal, Match, Show, Switch, type ParentProps } from "solid-js";
import { ChoiceButton, ChoiceList } from "../components/ChoiceButton.tsx";
import { GrindDial } from "../components/GrindDial.tsx";
import { InTheWay, MainButton } from "../components/NextThing.tsx";
import { Figure } from "../components/Figure.tsx";
import { Pill } from "../components/Pill.tsx";
import { ValueButton, ValueRow } from "../components/ValueButton.tsx";
import { inVolume, useUnits } from "../components/units.ts";
import { useCleaning } from "../drink/cleaning.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTasting } from "../drink/tasting.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { DOSES, GRINDS, TEMPERATURES, YIELDS } from "../drink/recipe.ts";
import { usePageWidth } from "../shell/page-width.ts";
import { CHOCOLATE_AMOUNTS, MILK_AMOUNTS } from "../kitchen/drinks.ts";
import { DoseBand } from "./DoseBand.tsx";
import { DrinkButton } from "./DrinkButton.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { CoffeeButton } from "./CoffeeSheet.tsx";
import { NewBag } from "./CoffeeForms.tsx";
import { GrinderButton } from "./GrinderSheet.tsx";
import { Message } from "./Message.tsx";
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
import { grinderName, ratioOf, tastesInWords, turnGrinder, whatMayHelp } from "./words.ts";
import { grams } from "../kitchen/units.ts";

interface Props {
  readonly onEarlier: () => void;
}

/** In g. Nobody has to weigh cocoa to a tenth. */
const NEAR_CHOCOLATE = 0.5;
/** The list of choices with the gap beside it, and what's kept free at the page's right side. */
const BESIDE = 300 + 41;
const FREE = 63;

/** What's beside the list is as wide as the page allows. A band and a dial have to know that in px. */
function useColumnWidth(): () => number {
  const page = usePageWidth();
  return () => page() - BESIDE - FREE;
}

/** The choices at the left, and at the right what's weighed and ground. */
function Columns(props: ParentProps<{ readonly choices: ParentProps["children"] }>) {
  return (
    <div class={styles.columns}>
      <ChoiceList>{props.choices}</ChoiceList>
      <div class={styles.column}>{props.children}</div>
    </div>
  );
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
  const width = useColumnWidth();
  const hasStrip = () =>
    shelf.unsettled !== undefined || sharing.changed !== undefined || sharing.importing.isNew || tasting.asksNow;
  /** For a value's panel. */
  const changed = (field: "dose" | "targetYield" | "temperature") => ({
    get was() {
      return recipe.was(field);
    },
    get isUnsaved() {
      return recipe.was(field) !== undefined;
    },
    onReset: () => recipe.reset([field]),
  });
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
            <div class={styles.strip} data-empty={!hasStrip()}>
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
          <Message
            text={recipe.problem ?? first() ?? lastTaste()}
            isLeaving={recipe.problem === undefined && isLeaving()}
          >
            <Show when={offersShot() && !cleaning.hasDetergent}>
              <div class={styles.offer} data-leaving={isLeaving()}>
                <Pill tone={drink.about.adds === "milk" ? "steam" : "water"} onPress={() => drink.useSpareShot()}>
                  Convert last shot
                </Pill>
              </div>
            </Show>
            <Show when={isLow() || needsBag()}>
              <Pill onPress={() => setHasNewBag(true)}>New bag</Pill>
              <Show when={fuller()}>
                {(now) => (
                  <Pill onPress={() => shelf.useBag(now().coffee, now().bag)}>
                    Use the {units.written("heap", now().left)} bag
                  </Pill>
                )}
              </Show>
            </Show>
          </Message>
        }
        onward={
          <div class={styles.onward}>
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
          </div>
        }
      >
        <Columns
          choices={
            <>
              <DrinkButton />
              <StyleButton />
              <CoffeeButton />
              <Show when={drink.about.adds === "milk"}>
                <MilkButton />
              </Show>
              <ChoiceButton
                label="Profile"
                name={cleaning.coffeeProfile ?? "Unavailable"}
                detail="Profile"
                icon="brew"
                isQuiet
                isLocked={!cleaning.coffeeProfile}
                onPress={() => setIsChoosing(true)}
              />
            </>
          }
        >
          <DoseBand target={recipe.dose} width={width()} isLower={hasStrip()} />
          <ValueRow>
            <ValueButton
              label="Dose"
              value={recipe.dose}
              kind="weight"
              range={DOSES}
              {...changed("dose")}
              onChange={(dose) => recipe.change({ dose })}
            />
            <ValueButton
              label="Yield"
              value={recipe.targetYield}
              note={ratioOf(recipe.dose, recipe.targetYield)}
              kind="weight"
              range={YIELDS}
              {...changed("targetYield")}
              onChange={(targetYield) => recipe.change({ targetYield })}
            />
            <Show when={recipe.temperature}>
              {(temperature) => (
                <ValueButton
                  label="Temperature"
                  shortName="Temp"
                  value={temperature()}
                  kind="temperature"
                  range={TEMPERATURES}
                  {...changed("temperature")}
                  onChange={(value) => recipe.change({ temperature: value })}
                />
              )}
            </Show>
          </ValueRow>
          <GrindDial
            value={recipe.grind}
            range={{ ...GRINDS, step: shelf.grinder?.grinder.step ?? GRINDS.step }}
            was={recipe.was("grind")}
            width={width()}
            onChange={(grind) => recipe.change({ grind })}
          >
            <GrinderButton />
          </GrindDial>
        </Columns>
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

/** The chocolate takes the place of the coffee, and there's nothing to grind. */
function ChocolateSetup(props: Props) {
  const width = useColumnWidth();
  const drink = useDrink();
  const unsaved = useUnsaved();
  const waterProblem = useWaterProblem();
  return (
    <Frame
      top={
        <>
          <DrinkSteps onEarlier={() => props.onEarlier()} />
          <div class={styles.strip} data-empty />
        </>
      }
      onward={
        <div class={styles.onward}>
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
        </div>
      }
    >
      <Columns
        choices={
          <>
            <DrinkButton />
            <StyleButton />
            <MilkButton />
          </>
        }
      >
        <DoseBand target={drink.chocolate} near={NEAR_CHOCOLATE} width={width()} />
        <ValueRow>
          <ValueButton
            label="Chocolate"
            value={drink.chocolate}
            kind="weight"
            range={CHOCOLATE_AMOUNTS}
            {...unsaved.about("chocolate")}
            onChange={(value) => drink.changeChocolate(value)}
          />
          <ValueButton
            label="Milk"
            value={drink.milk.inDrink}
            kind={inVolume(drink.milk.milk)}
            range={MILK_AMOUNTS}
            {...unsaved.about("milk")}
            onChange={(value) => drink.milk.changeInDrink(grams(value))}
          />
        </ValueRow>
      </Columns>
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
      notices={<Message text={LOCKED[drink.waitsFor ?? "water"]} />}
      onward={
        <div class={styles.onward}>
          <BackToAddition />
        </div>
      }
    >
      <Columns
        choices={
          <>
            <CoffeeButton isLocked />
            <Show when={drink.waitsFor === "milk"}>
              <MilkButton />
            </Show>
            <ChoiceButton
              label="Profile"
              name={cleaning.coffeeProfile ?? "Unavailable"}
              detail="Profile"
              icon="brew"
              isQuiet
              isLocked
              onPress={() => {}}
            />
          </>
        }
      >
        <div class={styles.used}>
          <div>
            <div class={styles.label}>Dose</div>
            <Figure number={units.number("weight", used()?.dose ?? drink.recipe.dose)} kind="weight" size={72} />
          </div>
          <div>
            <div class={styles.label}>Grind</div>
            <Figure number={used()?.grind ?? drink.recipe.grind ?? "–"} kind="none" size={72} />
          </div>
        </div>
      </Columns>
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
