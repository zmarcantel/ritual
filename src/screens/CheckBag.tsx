import { createSignal, flush, For, Match, Show, Switch, untrack } from "solid-js";
import type { BagFacts, BagField, ReadBag } from "../bag/answer.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import type { Suggest } from "../components/Suggesting.tsx";
import { TextField } from "../components/TextField.tsx";
import { useUnits } from "../components/units.ts";
import type { SameQuestion } from "../drink/same-coffee.ts";
import { useShelf } from "../drink/shelf.ts";
import { isSameName } from "../kitchen/renames.ts";
import type { CoffeeId } from "../station/coffees.ts";
import { createAdding } from "./adding.ts";
import styles from "./CheckBag.module.css";
import { isNamed, partsOf } from "./coffee-text.ts";
import { FormCaption } from "./Form.tsx";
import { dayIn, gramsIn } from "./grams.ts";
import { Problem } from "./Problem.tsx";
import { AddingQuestion } from "./SameSheet.tsx";
import { createSuggests } from "./suggests.ts";
import { dateOf, exactDaysAgo } from "./words.ts";

interface Props {
  readonly bag: ReadBag;
  readonly like: CoffeeId | undefined;
  readonly onAdded: (id: CoffeeId) => void;
  readonly onClose: () => void;
}

/** What's typed, and empty for what nobody knows. */
type BagText = Readonly<Record<BagField, string>>;

/** In the order that somebody looks at a bag. */
const ROWS: readonly { readonly field: BagField; readonly label: string; readonly isList?: true }[] = [
  { field: "roaster", label: "Roaster" },
  { field: "name", label: "Name" },
  { field: "roastedOn", label: "Roasted on" },
  { field: "size", label: "In the bag" },
  { field: "country", label: "Country", isList: true },
  { field: "processing", label: "Process", isList: true },
  { field: "roastLevel", label: "Roast level" },
  { field: "notes", label: "Notes" },
  { field: "region", label: "Region", isList: true },
  { field: "variety", label: "Variety", isList: true },
];

/** After a bag was read: everything that will be saved. Each row can be tapped to change it. */
export function CheckBag(props: Props) {
  const units = useUnits();
  const shelf = useShelf();
  const suggests = createSuggests(shelf);
  const { facts, fromWeb } = untrack(() => props.bag);
  const read: BagText = untrack(() => textOf(facts, (grams) => units.number("weight", grams)));
  /** Under the names that they have now, if somebody renamed them since the last bag. */
  const known = untrack(() => shelf.naming.now({ id: undefined, roaster: read.roaster, name: read.name }));
  const [text, setText] = createSignal<BagText>({ ...read, ...(isNamed(read) ? known : {}) });
  const [editing, setEditing] = createSignal<BagField>();
  const change = (field: BagField, now: string) => setText((before) => ({ ...before, [field]: now }));

  // What wasn't typed stays as exact as it was read.
  const size = () => (text().size === read.size ? (facts.size ?? null) : gramsIn(text().size, units.now.weight));
  const adding = createAdding(
    () => {
      const { roaster, name, roastedOn, roastLevel, country, region, processing, notes, variety } = text();
      const beans = { country, region, processing, notes };
      return {
        names: { roaster, name },
        bag: { size: size() ?? null, roastedAt: dayIn(roastedOn), roastLevel: roastLevel.trim() || null },
        beans: {
          ...Object.fromEntries(
            Object.entries(beans).flatMap(([key, value]) => (value.trim() ? [[key, value.trim()]] : [])),
          ),
          ...(partsOf(variety).length > 0 ? { variety: partsOf(variety) } : {}),
        },
        like: props.like,
      };
    },
    (id) => props.onAdded(id),
  );

  const suggestFor = (field: BagField): Suggest | undefined => {
    if (field === "name") return suggests.nameFrom(text().roaster);
    return field === "roastedOn" || field === "size" || field === "notes" ? undefined : suggests[field];
  };
  function shown(field: BagField): string {
    const now = text()[field].trim();
    if (field === "size") return size() ? units.written("weight", size()!) : now;
    const day = field === "roastedOn" ? dayIn(now) : null;
    return day === null ? now : dateOf(day);
  }
  /** At the right, quietly. */
  function aside(field: BagField): string | undefined {
    const now = text()[field];
    const day = field === "roastedOn" ? dayIn(now) : null;
    if (day !== null) return exactDaysAgo(day, Date.now());
    if (now !== read[field]) {
      const isRenamed = (field === "roaster" || field === "name") && now === known[field];
      return isRenamed && !isSameName(now, read[field]) ? `The bag says “${read[field]}”` : undefined;
    }
    return fromWeb.has(field) ? "From the web" : undefined;
  }
  const saidBy = ({ about, typed }: SameQuestion) =>
    typed === read[about === "roaster" ? "roaster" : "name"].trim() ? "bag" : "typed";

  return (
    <>
      <Sheet
        title="Is this right?"
        onClose={() => props.onClose()}
        actions={
          <>
            <Problem text={size() === undefined ? "In the bag has to be a number" : adding.problem()} />
            <Pill onPress={() => props.onClose()}>Cancel</Pill>
            <Pill
              isMain
              isDisabled={!isNamed(text()) || size() === undefined || adding.isBusy()}
              onPress={adding.start}
            >
              Save coffee
            </Pill>
          </>
        }
      >
        <FormCaption>Tap anything to change it.</FormCaption>
        <div class={styles.rows}>
          <For each={ROWS}>
            {({ field, label, isList }) => {
              let row!: HTMLDivElement;
              function edit(): void {
                setEditing(field);
                // An iPad only shows its keyboard for a field that gets the focus while the tap is still going on.
                flush();
                row.querySelector<HTMLElement>("input, textarea")?.focus();
              }
              const value = () => (
                <>
                  <span>{label}</span>
                  <b>{shown(field)}</b>
                  <Show when={shown(field) !== ""} fallback={<em>Add</em>}>
                    <small>{aside(field)}</small>
                  </Show>
                </>
              );
              return (
                <div class={styles.row} ref={row}>
                  <Switch
                    fallback={
                      <button type="button" class={styles.line} onClick={edit}>
                        {value()}
                      </button>
                    }
                  >
                    <Match when={field === "roastedOn"}>
                      <label class={styles.line}>
                        {value()}
                        {/* It's over all of the row, but can't be seen, so a tap opens the tablet's own calendar right there. */}
                        <input
                          type="date"
                          class={styles.date}
                          aria-label={label}
                          value={text().roastedOn}
                          onFocus={() => setEditing(undefined)}
                          onInput={(event) => change(field, event.currentTarget.value)}
                        />
                      </label>
                    </Match>
                    <Match when={editing() === field}>
                      <div
                        class={styles.line}
                        onKeyDown={(event) => {
                          const isLines = event.target instanceof HTMLTextAreaElement;
                          if (event.key === "Enter" && !event.defaultPrevented && !isLines) setEditing(undefined);
                        }}
                      >
                        <span>{label}</span>
                        <TextField
                          label={label}
                          isLabelHidden
                          kind={field === "size" ? "number" : field === "notes" ? "notes" : "text"}
                          value={text()[field]}
                          suggest={suggestFor(field)}
                          suggestsAtOnce={field === "roastLevel"}
                          isList={isList}
                          onInput={(now) => change(field, now)}
                        />
                      </div>
                    </Match>
                  </Switch>
                </div>
              );
            }}
          </For>
        </div>
      </Sheet>
      <AddingQuestion adding={adding} saidBy={saidBy} />
    </>
  );
}

function textOf({ size, ...facts }: BagFacts, inUnit: (grams: number) => string): BagText {
  return {
    roaster: facts.roaster ?? "",
    name: facts.name ?? "",
    roastedOn: facts.roastedOn ?? "",
    size: size === undefined ? "" : inUnit(size),
    country: facts.country ?? "",
    processing: facts.processing ?? "",
    roastLevel: facts.roastLevel ?? "",
    notes: facts.notes ?? "",
    region: facts.region ?? "",
    variety: facts.variety ?? "",
  };
}
