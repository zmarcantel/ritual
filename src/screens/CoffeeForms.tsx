// The small forms about coffees and their bags.

import { createMemo, createSignal, onSettled, Show, untrack } from "solid-js";
import { createCommand } from "../components/command.ts";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { CoffeePicker } from "./CoffeePicker.tsx";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TextField } from "../components/TextField.tsx";
import { useUnits, type UnitChoices, type Units } from "../components/units.ts";
import { useDrink } from "../drink/drink.ts";
import { DOSES, TEMPERATURES, yieldFor, YIELDS } from "../drink/recipe.ts";
import { asOwn } from "../drink/dial-in.ts";
import {
  addAs,
  cascadeFor,
  planFor,
  type CascadeAnswer,
  type CascadeQuestion,
  type SameAnswers,
  type SameQuestion,
} from "../drink/same-coffee.ts";
import { knownWords, mostWritten, ROAST_LEVELS, type About } from "../drink/known-words.ts";
import { useShelf } from "../drink/shelf.ts";
import { isSameName } from "../kitchen/renames.ts";
import { suggested } from "../drink/similar.ts";
import { profileOf, type OwnProfile } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Bag, Coffee, CoffeeChange, CoffeeId, CoffeeNames } from "../station/coffees.ts";
import type { CommandResult } from "../station/command.ts";
import styles from "./CoffeeForms.module.css";
import { Form, FormCaption, FormLine } from "./Form.tsx";
import { useStation } from "../station/context.ts";
import { CascadeSheet, SameSheet } from "./SameSheet.tsx";
import { Problem } from "./Problem.tsx";
import { ProfileField } from "./ProfileField.tsx";
import { GrindValue, NumberValue, Values } from "./Values.tsx";
import { dateText, dayIn, gramsIn } from "./grams.ts";

interface FormProps {
  readonly onClose: () => void;
}

/** Runs it, and closes the form if that worked. */
function createSaving(save: () => Promise<CommandResult>, onDone: () => void) {
  return createCommand(async () => {
    const result = await save();
    if (result.type === "done") onDone();
    return result;
  });
}

interface NamesProps {
  readonly names: CoffeeNames;
  readonly onInput: (names: CoffeeNames) => void;
  readonly isTaken: boolean;
  /** Those of the roaster, for another bag of one. */
  readonly suggestsNames?: boolean;
}

function Names(props: NamesProps) {
  const shelf = useShelf();
  const roasters = createMemo(() => mostWritten((shelf.all ?? []).map(({ roaster }) => roaster)));
  const from = (roaster: string) => (shelf.all ?? []).filter((each) => isSameName(each.roaster, roaster));
  return (
    <div class={styles.two}>
      <TextField
        label="Roaster"
        value={props.names.roaster}
        suggest={(typed) => suggested(typed, roasters(), "roaster")}
        onInput={(roaster) => props.onInput({ ...props.names, roaster })}
      />
      <TextField
        label="Name"
        value={props.names.name}
        problem={props.isTaken ? "You have it already" : undefined}
        suggest={
          props.suggestsNames
            ? (typed) =>
                suggested(
                  typed,
                  from(props.names.roaster).map(({ name }) => name),
                  "coffee",
                )
            : undefined
        }
        onInput={(name) => props.onInput({ ...props.names, name })}
      />
    </div>
  );
}
const trimmed = ({ roaster, name }: CoffeeNames): CoffeeNames => ({ roaster: roaster.trim(), name: name.trim() });
const isNamed = (names: CoffeeNames) => names.roaster.trim() !== "" && names.name.trim() !== "";

/** What's typed about the beans, for whoever wants to keep that. */
type BeanText = Readonly<Record<"country" | "region" | "processing" | "variety" | "notes", string>>;
const beanText = ({ country, region, processing, variety, notes }: Coffee): BeanText => ({
  country: country ?? "",
  region: region ?? "",
  processing: processing ?? "",
  variety: variety.join(", "),
  notes: notes ?? "",
});
/** Only what somebody changed, so that nothing another app wrote is written again in our words. */
function beanChange(before: BeanText, now: BeanText): CoffeeChange {
  const changed = (key: keyof BeanText) => {
    const text = now[key].trim();
    return text === before[key].trim() ? undefined : text || null;
  };
  const variety = changed("variety");
  const names = variety?.split(",").flatMap((name) => name.trim() || []);
  const change = {
    country: changed("country"),
    region: changed("region"),
    processing: changed("processing"),
    variety: names?.length ? names : variety === undefined ? undefined : null,
    notes: changed("notes"),
  };
  return Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined));
}

interface BeansProps {
  readonly beans: BeanText;
  readonly onInput: (beans: BeanText) => void;
}

/** Hardly ever changed, so it's folded away until somebody wants it. */
function MoreAboutBeans(props: BeansProps) {
  const [isOpen, setIsOpen] = createSignal(false);
  return (
    <>
      <button
        type="button"
        class={styles.more}
        aria-expanded={isOpen() ? "true" : "false"}
        onClick={() => setIsOpen((now) => !now)}
      >
        More about the beans
        <Icon name="more" size={18} />
      </button>
      <Show when={isOpen()}>
        <BeanFields beans={props.beans} onInput={props.onInput} />
      </Show>
    </>
  );
}

function BeanFields(props: BeansProps) {
  let fields!: HTMLDivElement;
  // They open below the edge of the sheet, where nobody would see that anything happened.
  onSettled(() => fields.scrollIntoView({ block: "nearest" }));
  const change = (part: Partial<BeanText>) => props.onInput({ ...props.beans, ...part });
  const shelf = useShelf();
  const knownFor = (about: About) => (typed: string) => suggested(typed, knownWords(shelf.all ?? [], about), "other");
  return (
    <div class={styles.beans} ref={fields}>
      <div class={styles.two}>
        <TextField
          label="Country"
          value={props.beans.country}
          suggest={knownFor("country")}
          isList
          onInput={(country) => change({ country })}
        />
        <TextField
          label="Region"
          value={props.beans.region}
          suggest={knownFor("region")}
          isList
          onInput={(region) => change({ region })}
        />
        <TextField
          label="Process"
          value={props.beans.processing}
          suggest={knownFor("processing")}
          isList
          onInput={(processing) => change({ processing })}
        />
        <TextField
          label="Variety"
          value={props.beans.variety}
          suggest={knownFor("variety")}
          isList
          onInput={(variety) => change({ variety })}
        />
      </div>
      <TextField label="Notes" kind="notes" value={props.beans.notes} onInput={(notes) => change({ notes })} />
    </div>
  );
}

/** What's typed about a bag. */
interface BagText {
  /** In the unit that somebody chose for coffee. */
  readonly amount: string;
  readonly date: string;
}
/** What most bags are sold as. */
const NEW_BAG = {
  g: { amount: "250", date: "" },
  oz: { amount: "12", date: "" },
} as const satisfies Record<UnitChoices["weight"], BagText>;
/** `null` if nobody said, and `undefined` if it isn't an amount. */
const gramsOf = ({ amount }: BagText, units: Units) => gramsIn(amount, units.now.weight);

function BagFields(props: { readonly label: string; readonly bag: BagText; readonly onInput: (bag: BagText) => void }) {
  const units = useUnits();
  return (
    <div class={styles.two}>
      <TextField
        label={`${props.label} (${units.name("weight")})`}
        kind="number"
        value={props.bag.amount}
        problem={gramsOf(props.bag, units) !== undefined ? undefined : "A number, please"}
        onInput={(amount) => props.onInput({ ...props.bag, amount })}
      />
      <TextField
        label="Roasted on, if you know"
        kind="date"
        value={props.bag.date}
        onInput={(date) => props.onInput({ ...props.bag, date })}
      />
    </div>
  );
}

export function AddCoffee(props: FormProps & { readonly onAdded?: (id: CoffeeId) => void }) {
  const units = useUnits();
  const shelf = useShelf();
  const [names, setNames] = createSignal<CoffeeNames>({ roaster: "", name: "" });
  const [bag, setBag] = createSignal<BagText>(untrack(() => NEW_BAG[units.now.weight]));
  const [isPicking, setIsPicking] = createSignal(false);
  const [like, setLike] = createSignal(untrack(() => shelf.chosen?.id));
  /** Without one, there's nothing to start from. */
  const hasRecipe = ({ id }: Coffee) => shelf.recipeOf(id) !== undefined;
  const likeIt = () => shelf.all?.find(({ id }) => id === like());
  const { coffees } = useStation();
  const drink = useDrink();
  const [question, setQuestion] = createSignal<SameQuestion>();
  let answers: SameAnswers = {};
  const plan = () =>
    untrack(() =>
      planFor(trimmed(names()), answers, { here: shelf.all ?? [], removed: coffees.removed, naming: shelf.naming }),
    );
  /** Asks what isn't clear yet, one after another, and adds it after that. */
  function goOn(): void {
    const next = plan();
    if (next.type === "ask") setQuestion(next.question);
    else saving.run();
  }
  const saving = createSaving(
    async () => {
      const now = plan();
      if (now.type === "ask") return { type: "refused", reason: "There's a question left" };
      const { date } = bag();
      const added = await addAs(shelf, now, {
        bag: { size: gramsOf(bag(), units) ?? null, roastedAt: dayIn(date) },
        like: like(),
        dose: drink.recipe.dose,
      });
      if (added.type !== "added") return added;
      props.onAdded?.(added.id);
      return { type: "done" };
    },
    () => props.onClose(),
  );
  return (
    <>
      <Sheet
        title="Add a coffee"
        onClose={() => props.onClose()}
        actions={
          <>
            <Problem text={saving.problem()} />
            <Pill onPress={() => props.onClose()}>Cancel</Pill>
            <Pill
              isMain
              isDisabled={!isNamed(names()) || gramsOf(bag(), units) === undefined || saving.isBusy()}
              onPress={() => {
                answers = {};
                goOn();
              }}
            >
              Add
            </Pill>
          </>
        }
      >
        <Form>
          <Names names={names()} onInput={setNames} isTaken={false} suggestsNames />
          <BagFields label="In the bag" bag={bag()} onInput={setBag} />
          <Show when={shelf.all?.some(hasRecipe)}>
            <div class={styles.like}>
              <FormCaption>Start with the recipe of</FormCaption>
              <ChoiceButton
                isField
                label="Start with the recipe of"
                name={likeIt() ? shelf.nameOf(likeIt()!) : "Choose a coffee"}
                detail={likeIt()?.roaster}
                icon="coffee"
                tone="coffee"
                onPress={() => setIsPicking(true)}
              />
            </div>
          </Show>
        </Form>
      </Sheet>
      <Show when={question()} keyed>
        {(asked) => (
          <SameSheet
            question={asked}
            problem={saving.problem()}
            isBusy={saving.isBusy()}
            onAnswer={(answer) => {
              answers = { ...answers, [asked.about]: answer };
              goOn();
            }}
            onBack={() => setQuestion(undefined)}
          />
        )}
      </Show>
      <Show when={isPicking()}>
        <CoffeePicker
          title="Start with the recipe of"
          chosen={like()}
          only={hasRecipe}
          onChoose={setLike}
          onClose={() => setIsPicking(false)}
        />
      </Show>
    </>
  );
}

/** Its names, how it's made, and what else is known about the beans. Save changes all of it. */
export function EditCoffee(props: FormProps & { readonly coffee: Coffee }) {
  const shelf = useShelf();
  const drink = useDrink();
  const { drinks } = useKitchen();
  const [names, setNames] = createSignal<CoffeeNames>(
    untrack(() => ({ roaster: props.coffee.roaster, name: props.coffee.name })),
  );
  const known = untrack(() => beanText(props.coffee));
  const [beans, setBeans] = createSignal(known);
  const drinksOwn = () => profileOf(drinks.now, drink.kind);
  const { id } = untrack(() => props.coffee);
  const its = untrack(() => shelf.ownProfileOf(id));
  const [own, setOwn] = createSignal<OwnProfile | undefined>(its && asOwn(its));
  /** One that was never brewed begins as what's set now, but the grind is another coffee's. */
  const savedWith = (using: OwnProfile | undefined): CoffeeRecipe =>
    shelf.recipeOf(id, using) ?? {
      ...shelf.current,
      grind: undefined,
      ...(using ? { profile: using.profile, temperature: using.temperature } : {}),
    };
  const [before, setBefore] = createSignal(untrack(() => savedWith(own() ?? drinksOwn())));
  const [recipe, setRecipe] = createSignal<CoffeeRecipe>(untrack(before));
  const [isChanged, setIsChanged] = createSignal(false);
  function change(part: Partial<CoffeeRecipe>): void {
    setIsChanged(true);
    setRecipe((now) => ({ ...now, ...part }));
  }
  /** What it needs with that one comes along. */
  function changeProfile(next: OwnProfile | undefined): void {
    const saved = savedWith(next ?? drinksOwn());
    setIsChanged(true);
    setOwn(next);
    setBefore(saved);
    setRecipe(saved);
  }
  const isTaken = () => shelf.isTaken(names(), props.coffee.id);
  const close = () => props.onClose();
  const [question, setQuestion] = createSignal<CascadeQuestion>();
  let forWhich: CascadeAnswer = "one";
  function save(): void {
    const cascade = untrack(() => cascadeFor(props.coffee, trimmed(names()), shelf.all ?? []));
    if (typeof cascade === "object") {
      setQuestion(cascade);
      return;
    }
    forWhich = cascade;
    saving.run();
  }
  const saving = createSaving(async () => {
    const now = trimmed(names());
    if (forWhich === "all") {
      const renamed = await shelf.renameRoaster(props.coffee.roaster, now.roaster);
      if (renamed.type !== "done") return renamed;
    }
    const result = await shelf.correct(props.coffee.id, { ...now, ...beanChange(known, beans()) });
    // Otherwise a coffee that nobody has brewed would have a recipe because its name was corrected.
    if (result.type === "done" && untrack(isChanged)) {
      shelf.changeRecipe(id, untrack(recipe), untrack(own) ? "coffee" : "drink");
    }
    return result;
  }, close);
  const removing = createSaving(() => shelf.remove(props.coffee), close);
  const isBusy = () => saving.isBusy() || removing.isBusy();
  return (
    <>
      <Sheet
        title={`Edit ${props.coffee.name}`}
        onClose={close}
        actions={
          <>
            <div class={styles.first}>
              <Pill isDisabled={isBusy()} onPress={removing.run}>
                Remove
              </Pill>
              <span class={styles.about}>Its shots stay in the history.</span>
            </div>
            <Problem text={saving.problem() ?? removing.problem()} />
            <Pill onPress={close}>Cancel</Pill>
            <Pill isMain isDisabled={!isNamed(names()) || isTaken() || isBusy()} onPress={save}>
              Save
            </Pill>
          </>
        }
      >
        <Form>
          <Names names={names()} onInput={setNames} isTaken={isTaken()} />
          <ProfileField
            value={own()}
            otherwise={{ same: "Same as the drink", use: "Use drink's profile", profile: drinksOwn() }}
            onChange={changeProfile}
          />
          <Values>
            <NumberValue
              name="Dose"
              value={recipe().dose}
              was={before().dose}
              kind="weight"
              range={DOSES}
              onChange={(dose) => change({ dose, targetYield: yieldFor(recipe(), dose) })}
            />
            <GrindValue value={recipe().grind} was={before().grind} onChange={(grind) => change({ grind })} />
            <NumberValue
              name="Yield"
              value={recipe().targetYield}
              was={yieldFor(before(), recipe().dose)}
              kind="weight"
              range={YIELDS}
              onChange={(targetYield) => change({ targetYield })}
            />
            <Show when={recipe().temperature !== undefined}>
              <NumberValue
                name="Temp"
                value={recipe().temperature ?? 0}
                was={before().temperature ?? recipe().temperature ?? 0}
                kind="temperature"
                range={TEMPERATURES}
                onChange={(temperature) => change({ temperature })}
              />
            </Show>
          </Values>
          <MoreAboutBeans beans={beans()} onInput={setBeans} />
        </Form>
      </Sheet>
      <Show when={question()} keyed>
        {(asked) => (
          <CascadeSheet
            question={asked}
            problem={saving.problem()}
            isBusy={saving.isBusy()}
            onAnswer={(answer) => {
              forWhich = answer;
              saving.run();
            }}
            onBack={() => setQuestion(undefined)}
          />
        )}
      </Show>
    </>
  );
}

type OldBag = "finished" | "open";

export function NewBag(props: FormProps & { readonly coffee: Coffee }) {
  const units = useUnits();
  const shelf = useShelf();
  const drink = useDrink();
  const old = () => shelf.bagsOf(props.coffee)[0];
  const left = () => (shelf.countsBags ? old()?.left : undefined);
  const [bag, setBag] = createSignal<BagText>(untrack(() => NEW_BAG[units.now.weight]));
  /** With a dose in it, it isn't finished unless somebody says so. */
  const [oldBag, setOldBag] = createSignal<OldBag>(
    untrack(() => ((left() ?? 0) >= drink.recipe.dose ? "open" : "finished")),
  );
  const saving = createSaving(
    () => {
      const { date } = bag();
      const change = { size: gramsOf(bag(), units) ?? null, roastedAt: dayIn(date) };
      return shelf.addBag(props.coffee, change, oldBag() === "finished" ? old() : undefined);
    },
    () => props.onClose(),
  );
  return (
    <Sheet
      title={`New bag of ${props.coffee.name}`}
      onClose={() => props.onClose()}
      actions={
        <>
          <Problem text={saving.problem()} />
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Pill isMain isDisabled={gramsOf(bag(), units) === undefined || saving.isBusy()} onPress={saving.run}>
            Add
          </Pill>
        </>
      }
    >
      <Form>
        <BagFields label="In the bag" bag={bag()} onInput={setBag} />
        <Show when={old()}>
          <FormLine>
            {left() === undefined ? "The old bag" : `The old bag, ${units.written("heap", left() ?? 0)} left`}
            <Segments<OldBag>
              label="The old bag"
              choices={[
                { value: "finished", name: "Finished" },
                { value: "open", name: "Keep it open" },
              ]}
              chosen={oldBag()}
              onChoose={setOldBag}
            />
          </FormLine>
        </Show>
      </Form>
    </Sheet>
  );
}

export function CorrectBag(props: FormProps & { readonly coffee: Coffee; readonly bag: Bag }) {
  const units = useUnits();
  const shelf = useShelf();
  const before: BagText = untrack(() => {
    const { left, roastedAt } = props.bag;
    return {
      amount: left === undefined ? "" : units.number("weight", left),
      date: roastedAt ? dateText(roastedAt) : "",
    };
  });
  const [bag, setBag] = createSignal(before);
  const [roastLevel, setRoastLevel] = createSignal(untrack(() => props.bag.roastLevel ?? ""));
  const close = () => props.onClose();
  const saving = createSaving(() => {
    const { date } = bag();
    return shelf.correctBag(props.bag.id, {
      // What wasn't typed stays as exact as it was.
      left: bag().amount === before.amount ? (props.bag.left ?? null) : (gramsOf(bag(), units) ?? null),
      roastedAt: dayIn(date),
      roastLevel: roastLevel().trim() || null,
    });
  }, close);
  const levels = createMemo(() => {
    const written = (shelf.all ?? []).flatMap(({ bags }) => bags.map((bag) => bag.roastLevel));
    return mostWritten([...ROAST_LEVELS, ...written]).filter(
      (level) => !ROAST_LEVELS.some((one) => isSameName(one, level)),
    );
  });
  /** The five are always there, and what somebody calls it themselves comes with the first letters. */
  const suggestLevel = (typed: string) =>
    typed === "" ? ROAST_LEVELS : suggested(typed, [...ROAST_LEVELS, ...levels()], "other");
  const finishing = createSaving(() => shelf.finishBag(props.coffee, props.bag), close);
  const isBusy = () => saving.isBusy() || finishing.isBusy();
  return (
    <Sheet
      title="Correct this bag"
      onClose={close}
      actions={
        <>
          <Problem text={saving.problem() ?? finishing.problem()} />
          <Pill onPress={close}>Cancel</Pill>
          <Pill isMain isDisabled={gramsOf(bag(), units) === undefined || isBusy()} onPress={saving.run}>
            Save
          </Pill>
        </>
      }
    >
      <Form>
        <BagFields label="Left in the bag" bag={bag()} onInput={setBag} />
        <TextField
          label="Roast level"
          value={roastLevel()}
          suggest={suggestLevel}
          suggestsAtOnce
          onInput={setRoastLevel}
        />
        <div class={styles.pills}>
          <Pill isDisabled={isBusy()} onPress={finishing.run}>
            Finished
          </Pill>
          <span class={styles.about}>Nothing is left in it, or you threw it out.</span>
        </div>
      </Form>
    </Sheet>
  );
}
