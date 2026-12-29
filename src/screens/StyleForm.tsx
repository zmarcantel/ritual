import { createSignal, For, Show, untrack } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import type { Unit } from "../components/quantity.ts";
import type { Range } from "../components/range.ts";
import { within } from "../components/range.ts";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { TextField } from "../components/TextField.tsx";
import { useDrink } from "../drink/drink.ts";
import { DOSES, TEMPERATURES } from "../drink/recipe.ts";
import { useShelf } from "../drink/shelf.ts";
import { isInPercent, RATIOS, tweaked, tweakFor } from "../drink/styled.ts";
import { MILK_AMOUNTS, settingsOf, WATER_IN_DRINK } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { chosenMilk, MILK_TARGETS } from "../kitchen/milks.ts";
import { newId } from "../kitchen/new-id.ts";
import {
  STYLE_KEYS,
  type Style,
  type StyleChanges,
  type StyleId,
  type StyleKey,
  type Tweak,
} from "../kitchen/tweaks.ts";
import { WATER_TEMPERATURES } from "../kitchen/teas.ts";
import { milliliters } from "../kitchen/units.ts";
import { toMl, volumeOf, volumeRange } from "../kitchen/volume.ts";
import { Form } from "./Form.tsx";
import styles from "./StyleForm.module.css";
import { tweakInWords } from "./style-words.ts";

/** Milk first, because that's what most styles are about. */
const ROWS: readonly StyleKey[] = [
  "milkTemperature",
  "milk",
  "ratio",
  "dose",
  "brewTemperature",
  "waterTemperature",
  "water",
];

interface About {
  readonly name: string;
  /** What "Set" starts with, which is what fits most often. Without a number, it's what it usually is. */
  readonly starts: { readonly type: "to" } | { readonly type: "by"; readonly value: number };
  readonly to: Range;
  /** The ratio is only ever set. */
  readonly by: Range | undefined;
}
const PERCENT: Range = { min: -90, max: 200, step: 5 };
const ABOUT: Readonly<Record<StyleKey, About>> = {
  milkTemperature: {
    name: "Milk temperature",
    starts: { type: "by", value: 5 },
    to: MILK_TARGETS,
    by: { min: -20, max: 20, step: 1 },
  },
  milk: { name: "Amount of milk", starts: { type: "by", value: -25 }, to: MILK_AMOUNTS, by: PERCENT },
  ratio: { name: "Ratio", starts: { type: "to" }, to: RATIOS, by: undefined },
  dose: { name: "Dose", starts: { type: "to" }, to: DOSES, by: { min: -10, max: 10, step: 0.5 } },
  brewTemperature: {
    name: "Brew temperature",
    starts: { type: "by", value: 1 },
    to: TEMPERATURES,
    by: { min: -10, max: 10, step: 0.5 },
  },
  waterTemperature: {
    name: "Water temperature",
    starts: { type: "to" },
    to: WATER_TEMPERATURES,
    by: { min: -30, max: 30, step: 1 },
  },
  water: {
    name: "Amount of water",
    starts: { type: "by", value: -25 },
    to: { ...WATER_IN_DRINK, step: 10 },
    by: PERCENT,
  },
};
const KINDS = [
  { value: "by", name: "Change by" },
  { value: "to", name: "Set to" },
] as const satisfies readonly { readonly value: Tweak["type"]; readonly name: string }[];
/** For whoever never brewed anything. */
const USUAL_TEMPERATURE = 93;

interface Props {
  /** Left out for a new one. */
  readonly style: Style | undefined;
  /** What it has to begin with. */
  readonly changes: StyleChanges | undefined;
  readonly onBack: () => void;
  readonly onSave: (style: Style) => void;
  readonly onRemove?: (id: StyleId) => void;
}

/** A name, and only what's different. */
export function StyleForm(props: Props) {
  const { drinkStyles } = useKitchen();
  const usual = useUsual();
  const old = untrack(() => props.style);
  const [name, setName] = createSignal(old?.name ?? "");
  const [changes, setChanges] = createSignal<StyleChanges>(untrack(() => props.changes) ?? {});
  const change = (key: StyleKey, tweak: Tweak | undefined) => setChanges((now) => ({ ...now, [key]: tweak }));
  const isTaken = () => {
    const same = (text: string) => text.trim().toLowerCase();
    return drinkStyles.now.all.some((other) => other.id !== old?.id && same(other.name) === same(name()));
  };
  /** Without those that change something by nothing. */
  const real = () =>
    Object.fromEntries(
      STYLE_KEYS.flatMap((key) => {
        const tweak = changes()[key];
        return tweak && (tweak.type === "to" || tweak.value !== 0) ? [[key, tweak]] : [];
      }),
    ) as StyleChanges;
  const isReady = () => name().trim() !== "" && !isTaken() && Object.keys(real()).length > 0;
  function start(key: StyleKey): void {
    const { starts, to } = ABOUT[key];
    change(key, starts.type === "by" ? starts : { type: "to", value: within(to, usual(key)) });
  }
  return (
    <Sheet
      title={old ? `Edit ${old.name}` : "Add a style"}
      onClose={() => props.onBack()}
      actions={
        <>
          <Show when={old && props.onRemove}>
            {(remove) => <Pill onPress={() => old && remove()(old.id)}>Remove</Pill>}
          </Show>
          <Pill onPress={() => props.onBack()}>Cancel</Pill>
          <Pill
            isMain
            isDisabled={!isReady()}
            onPress={() => props.onSave({ id: old?.id ?? (newId() as StyleId), name: name().trim(), changes: real() })}
          >
            {old ? "Save" : "Add"}
          </Pill>
        </>
      }
    >
      <Form>
        <TextField
          label="Name"
          placeholder="Extra Hot"
          value={name()}
          problem={isTaken() ? "There's one with this name." : undefined}
          onInput={setName}
        />
        <div class={styles.rows}>
          <For each={ROWS}>
            {(key) => (
              <Row
                of={key}
                tweak={changes()[key]}
                usual={usual(key)}
                onStart={() => start(key)}
                onChange={(tweak) => change(key, tweak)}
              />
            )}
          </For>
        </div>
      </Form>
    </Sheet>
  );
}

interface RowProps {
  readonly of: StyleKey;
  readonly tweak: Tweak | undefined;
  readonly usual: number;
  readonly onStart: () => void;
  readonly onChange: (tweak: Tweak | undefined) => void;
}

function Row(props: RowProps) {
  const about = () => ABOUT[props.of];
  /** The same as before, said in the other way. */
  function turnInto(type: Tweak["type"]): void {
    const { by, to } = about();
    const { tweak } = props;
    const range = type === "to" ? to : by;
    if (!tweak || !range || tweak.type === type) return;
    const next = tweakFor(props.of, type, props.usual, tweaked(props.of, props.usual, tweak));
    props.onChange({ type, value: within(range, next.value) });
  }
  return (
    <div class={styles.row} role="group" aria-label={about().name}>
      <span>{about().name}</span>
      <Show
        when={props.tweak}
        fallback={
          <>
            <span class={styles.usual}>As usual</span>
            <Pill label={`Set ${about().name.toLowerCase()}`} onPress={() => props.onStart()}>
              Set
            </Pill>
          </>
        }
      >
        {(tweak) => (
          <>
            <Show when={about().by}>
              <Segments label="How" choices={KINDS} chosen={tweak().type} onChoose={turnInto} />
            </Show>
            <Value of={props.of} tweak={tweak()} onChange={(value) => props.onChange({ ...tweak(), value })} />
            <button
              type="button"
              class={styles.clear}
              aria-label={`${about().name} as usual`}
              onClick={() => props.onChange(undefined)}
            >
              <Icon name="close" size={18} />
            </button>
          </>
        )}
      </Show>
    </div>
  );
}

function Value(props: { readonly of: StyleKey; readonly tweak: Tweak; readonly onChange: (value: number) => void }) {
  const { preferences } = useKitchen();
  const unit = () => preferences.now.volumeUnit;
  /** Volumes are kept in ml, and shown as this tablet shows them. */
  const isVolume = () => props.of === "water" && props.tweak.type === "to";
  const range = (): Range => {
    const { to, by } = ABOUT[props.of];
    if (isVolume()) return volumeRange(WATER_IN_DRINK.min, WATER_IN_DRINK.max, unit());
    return props.tweak.type === "by" ? (by ?? to) : to;
  };
  const inWords = (): Unit => (isVolume() ? unit() : isInPercent(props.of) ? "%" : "none");
  return (
    <Stepper
      label={ABOUT[props.of].name}
      value={isVolume() ? volumeOf(milliliters(props.tweak.value), unit()).value : props.tweak.value}
      unit={inWords()}
      write={() => tweakInWords(props.of, props.tweak, unit())}
      range={range()}
      showsValue
      onChange={(value) => props.onChange(isVolume() ? toMl(value, unit()) : value)}
    />
  );
}

/** What each is in this drink, without any style. That's where a value starts, and what an amount is compared with. */
function useUsual(): (key: StyleKey) => number {
  const drink = useDrink();
  const shelf = useShelf();
  const { drinks, milks } = useKitchen();
  const shot = () => (shelf.chosen && shelf.recipeFor(shelf.chosen.id, drink.kind, undefined)) ?? shelf.current;
  const settings = () => settingsOf(drinks.now, drink.kind);
  return (key) => {
    switch (key) {
      case "ratio":
        return shot().targetYield / shot().dose;
      case "dose":
        return shot().dose;
      case "brewTemperature":
        return shot().temperature ?? USUAL_TEMPERATURE;
      case "milkTemperature":
        return chosenMilk(milks.now).target;
      case "milk":
        return settings().milk;
      case "waterTemperature":
        return settings().water.temperature;
      case "water":
        return settings().water.amount;
    }
  };
}
