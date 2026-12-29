import { Scrolls } from "../components/Scrolls.tsx";
import { createEffect, createSignal, For, Match, Show, Switch, type ParentProps } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { settledNumber, unitText, type Unit } from "../components/quantity.ts";
import { Segments } from "../components/Segments.tsx";
import { aboutDrink } from "../kitchen/drinks.ts";
import { useDrink } from "../drink/drink.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTasting } from "../drink/tasting.ts";
import { useUnsaved, type Change, type ChangeKey, type Source, type UnsavedRow } from "../drink/unsaved.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { milliliters } from "../kitchen/units.ts";
import { writtenVolume } from "../kitchen/volume.ts";
import { DrinkForm } from "./DrinkForm.tsx";
import { StyleForm } from "./StyleForm.tsx";
import { tweakInWords } from "./style-words.ts";
import styles from "./SummaryBox.module.css";

type Tab = "unsaved" | "summary";
/** Something that's being made of what's checked, and that needs a name. */
interface Naming {
  readonly what: "style" | "drink";
  readonly keys: readonly ChangeKey[];
}

interface Props extends ParentProps {
  readonly name: string;
  /** Such as its coffee. */
  readonly detail?: string | undefined;
}

/** What came of the drink, and in a tab of its own, what was changed for it and isn't saved. */
export function SummaryBox(props: Props) {
  const unsaved = useUnsaved();
  // It opens first, or nobody would know that there's something to save.
  const [tab, setTab] = createSignal<Tab>("unsaved");
  const [naming, setNaming] = createSignal<Naming>();
  const named = (what: Naming["what"]) => (naming()?.what === what ? naming()?.keys : undefined);
  const close = () => setNaming(undefined);
  const newDrink = () => {
    const keys = named("drink");
    const drink = keys && unsaved.asDrink(keys);
    return drink && { keys, drink };
  };
  const hasTabs = () => unsaved.rows.length > 0;
  const isUnsaved = () => hasTabs() && tab() === "unsaved";
  const choices = () => [
    { value: "summary" as const, name: "Summary" },
    { value: "unsaved" as const, name: unsaved.count > 0 ? `Unsaved ${unsaved.count}` : "Saved" },
  ];
  return (
    <>
      <section class={styles.box} aria-label={props.name} data-tabs={hasTabs()}>
        <header>
          <h1>
            {props.name} <small>{props.detail}</small>
          </h1>
          <Show when={hasTabs()}>
            <Segments label="What to show" isFilled choices={choices()} chosen={tab()} onChoose={setTab} />
          </Show>
        </header>
        {/* Both have the same place, so the box is as large as the summary whichever is open. */}
        <div class={styles.body}>
          <div class={styles.summary} data-hidden={isUnsaved()}>
            {props.children}
          </div>
          <Show when={isUnsaved()}>
            <UnsavedList onName={setNaming} />
          </Show>
        </div>
      </section>
      {/* Not in the box, or it would only cover that. */}
      <Show when={named("style")}>
        {(keys) => (
          <StyleForm
            style={undefined}
            changes={unsaved.asStyle(keys())}
            onBack={close}
            onSave={(style) => {
              unsaved.saveAsStyle(keys(), style);
              close();
            }}
          />
        )}
      </Show>
      <Show when={newDrink()}>
        {(now) => (
          <DrinkForm
            kind={undefined}
            made={{
              drink: now().drink,
              onAdd(drink) {
                unsaved.saveAsDrink(now().keys, drink);
                close();
              },
            }}
            onBack={close}
            onDone={close}
          />
        )}
      </Show>
    </>
  );
}

/** How high a row is, in px. */
const ROW = 44;

function UnsavedList(props: { readonly onName: (naming: Naming) => void }) {
  const unsaved = useUnsaved();
  const nameOf = useSourceName();
  const [checked, setChecked] = createSignal<readonly ChangeKey[]>([]);
  /** With only one there's nothing to choose. */
  const only = () => (unsaved.rows.length === 1 ? unsaved.rows[0] : undefined);
  const toSave = (): readonly ChangeKey[] => {
    const one = only();
    if (one) return one.isSaved ? [] : [one.key];
    return unsaved.rows.filter(({ key, isSaved }) => !isSaved && checked().includes(key)).map(({ key }) => key);
  };
  const toggle = (key: ChangeKey) =>
    setChecked((now) => (now.includes(key) ? now.filter((each) => each !== key) : [...now, key]));
  /** What's checked, as somebody could have it in any drink. */
  const asStyle = () => unsaved.asStyle(toSave());
  const asDrink = () => unsaved.asDrink(toSave());
  const name = (what: Naming["what"]) => props.onName({ what, keys: toSave() });
  /** How many rows are below what fits. Nothing else would say that the list goes on. */
  const [below, setBelow] = createSignal(0);
  let list!: HTMLDivElement;
  const look = () => {
    setBelow(Math.round((list.scrollHeight - list.clientHeight - list.scrollTop) / ROW));
  };
  createEffect(() => unsaved.rows.length, look);
  function save(): void {
    unsaved.save(toSave());
    setChecked([]);
  }
  return (
    <div class={styles.unsaved}>
      <Show when={!only()}>
        <div class={styles.heading} aria-hidden="true">
          Save to
        </div>
      </Show>
      <Scrolls class={styles.rows} ref={(element) => (list = element)} onScroll={look}>
        <For each={unsaved.rows} keyed={({ key }) => key}>
          {(row) => (
            <Row
              row={row()}
              isAlone={only() !== undefined}
              isChecked={checked().includes(row().key)}
              onToggle={() => toggle(row().key)}
            />
          )}
        </For>
      </Scrolls>
      <div class={styles.buttons}>
        <Pill isDisabled={toSave().length === 0} onPress={save}>
          <Show when={only()} fallback="Save">
            {(one) => <>Save to {nameOf(one().source)}</>}
          </Show>
        </Pill>
        <Show when={asStyle()}>
          <Pill onPress={() => name("style")}>+ New style</Pill>
        </Show>
        <Show when={asDrink()}>
          <Pill onPress={() => name("drink")}>+ New drink</Pill>
        </Show>
        <Show when={unsaved.undo}>{(undo) => <Pill onPress={() => undo()()}>Undo</Pill>}</Show>
        <Show when={below() > 0}>
          <span class={styles.below}>{below()} more</span>
        </Show>
      </div>
    </div>
  );
}

interface RowProps {
  readonly row: UnsavedRow;
  readonly isAlone: boolean;
  readonly isChecked: boolean;
  readonly onToggle: () => void;
}

function Row(props: RowProps) {
  const nameOf = useSourceName();
  const write = useWritten();
  const name = () => NAMES[props.row.key].name;
  const from = () => write(props.row, props.row.from);
  const to = () => write(props.row, props.row.to);
  const words = () => `${name()}, ${from()} to ${to()}, ${nameOf(props.row.source)}`;
  const Cells = () => (
    <>
      <span class={styles.name}>{name()}</span>
      <span class={styles.values}>
        {from()} → <b>{to()}</b>
      </span>
      <Show when={!props.isAlone}>
        <span class={styles.source}>{nameOf(props.row.source)}</span>
      </Show>
    </>
  );
  return (
    <Switch>
      <Match when={props.row.isSaved}>
        <div class={styles.row} role="group" aria-label={`Saved: ${words()}`}>
          <span class={styles.saved}>
            <Icon name="check" size={24} />
          </span>
          <Cells />
        </div>
      </Match>
      <Match when={props.isAlone}>
        <div class={styles.row}>
          <Cells />
        </div>
      </Match>
      <Match when={!props.isAlone}>
        <button
          type="button"
          class={styles.row}
          role="checkbox"
          aria-checked={props.isChecked ? "true" : "false"}
          aria-label={words()}
          onClick={() => props.onToggle()}
        >
          <span class={styles.check}>
            <Show when={props.isChecked}>
              <Icon name="check" size={18} />
            </Show>
          </span>
          <Cells />
        </button>
      </Match>
    </Switch>
  );
}

/** `volume` is in ml, and shown as this tablet shows volumes. */
const NAMES: Readonly<Record<ChangeKey, { readonly name: string; readonly unit: Unit | "volume" }>> = {
  profile: { name: "Profile", unit: "none" },
  dose: { name: "Dose", unit: "g" },
  grind: { name: "Grind", unit: "none" },
  targetYield: { name: "Yield", unit: "g" },
  temperature: { name: "Brew temp", unit: "°" },
  chocolate: { name: "Chocolate", unit: "g" },
  milk: { name: "Milk", unit: "g" },
  milkTemperature: { name: "Milk temp", unit: "°" },
  steamTime: { name: "Steam time", unit: "s" },
  steamFlow: { name: "Steam flow", unit: "ml/s" },
  steamTemperature: { name: "Steam temp", unit: "°" },
  leastMilk: { name: "Minimum", unit: "g" },
  waterAmount: { name: "Water", unit: "volume" },
  waterTemperature: { name: "Water temp", unit: "°" },
  waterFlow: { name: "Water flow", unit: "ml/s" },
};

function useWritten(): (change: Change, value: number | string | undefined) => string {
  const { preferences } = useKitchen();
  return ({ key }, value) => {
    const { unit } = NAMES[key];
    if (typeof value !== "number") return value ?? "–";
    if (unit === "volume") return writtenVolume(milliliters(value), preferences.now.volumeUnit);
    return `${settledNumber(value)}${unitText(unit)}`;
  };
}

/** Where a value is saved, as somebody would say it. */
function useSourceName(): (source: Source) => string {
  const drink = useDrink();
  const shelf = useShelf();
  const tasting = useTasting();
  const { drinks, preferences } = useKitchen();
  const coffee = () => (shelf.chosen ? shelf.nameOf(shelf.chosen) : "this coffee");
  return (source) => {
    switch (source.type) {
      case "coffee":
        return coffee();
      case "coffeeInDrink":
        return `${coffee()} ${aboutDrink(drinks.now, tasting.shotFor).name}`;
      case "drink":
        return drink.about.name;
      case "milk":
        // "Whole" alone reads as the whole drink.
        return `${drink.milk.milk.name} Milk`;
      case "pitcher":
        return "Pitcher";
      case "style":
        return `${source.style.name}, now ${tweakInWords(source.key, source.now, preferences.now.volumeUnit)}`;
    }
  };
}
