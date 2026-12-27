// Which grinder, the list of them, and the form for one.

import { createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { createCommand } from "../components/command.ts";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet, SheetLine, SheetRow } from "../components/Sheet.tsx";
import { TextField } from "../components/TextField.tsx";
import { useShelf } from "../drink/shelf.ts";
import { newId } from "../kitchen/new-id.ts";
import type { CommandResult } from "../station/command.ts";
import { useStation } from "../station/context.ts";
import {
  BURR_SHAPES,
  burrsText,
  makeOf,
  USUAL_STEP,
  type Burrs,
  type BurrShape,
  type BurrsId,
  type GrinderRecord,
  type RitualGrinder,
} from "../station/grinder.ts";
import { Form, FormCaption, FormLine } from "./Form.tsx";
import styles from "./GrinderSheet.module.css";
import { grinderName } from "./words.ts";

/** Which grinder, and its burrs. It's only a button if there's another to choose. */
export function GrinderButton() {
  const station = useStation();
  const shelf = useShelf();
  const [isOpen, setIsOpen] = createSignal(false);
  const hasOther = () => {
    const { records } = station.grinder;
    return shelf.grinder === undefined || records.length > 1 || records.some(({ burrs }) => burrs.length > 1);
  };
  const name = () => (shelf.grinder ? grinderName(shelf.grinder.grinder) : "Choose a grinder");
  const burrs = () => shelf.grinder && burrsText(shelf.grinder.burrs);
  return (
    <Show when={station.grinder.records.length > 0}>
      <Show
        when={hasOther()}
        fallback={
          <p class={styles.only}>
            <b>{name()}</b>
            <small>{burrs()}</small>
          </p>
        }
      >
        <ChoiceButton label="Grinder" name={name()} detail={burrs()} onPress={() => setIsOpen(true)} />
      </Show>
      <Show when={isOpen()}>
        <GrinderSheet onClose={() => setIsOpen(false)} />
      </Show>
    </Show>
  );
}

type Open =
  { readonly type: "list" } | { readonly type: "new" } | { readonly type: "edit"; readonly grinder: GrinderRecord };

interface FormProps {
  readonly onBack: () => void;
  readonly onClose: () => void;
}

export function GrinderSheet(props: { readonly onClose: () => void }) {
  const station = useStation();
  const [open, setOpen] = createSignal<Open>(
    untrack(() => (station.grinder.records.length === 0 ? { type: "new" } : { type: "list" })),
  );
  /** Until the sheet is closed. */
  const [removed, setRemoved] = createSignal<GrinderRecord>();
  const back = () => setOpen({ type: "list" });
  const edited = () => {
    const now = open();
    return now.type === "edit" ? now.grinder : undefined;
  };
  return (
    <Switch>
      <Match when={open().type === "new"}>
        <AddGrinder onBack={back} onClose={() => props.onClose()} />
      </Match>
      <Match when={edited()}>
        {(grinder) => (
          <EditGrinder grinder={grinder()} onRemoved={setRemoved} onBack={back} onClose={() => props.onClose()} />
        )}
      </Match>
      <Match when={open().type === "list"}>
        <List removed={removed()} onRestored={() => setRemoved(undefined)} onOpen={setOpen} onClose={props.onClose} />
      </Match>
    </Switch>
  );
}

interface ListProps {
  readonly removed: GrinderRecord | undefined;
  readonly onRestored: () => void;
  readonly onOpen: (what: Open) => void;
  readonly onClose: () => void;
}

function List(props: ListProps) {
  const station = useStation();
  const shelf = useShelf();
  /** A row for each set of burrs, because they're chosen in the same way. */
  const rows = () =>
    station.grinder.records.flatMap((grinder) =>
      grinder.burrs.map((burrs, index) => ({ grinder, burrs, isFirst: index === 0 })),
    );
  let wanted: { readonly grinder: GrinderRecord; readonly burrs: Burrs } | undefined;
  const choosing = createCommand(async () => {
    if (!wanted) return { type: "done" };
    const result = await shelf.useGrinder(wanted.grinder.id, wanted.burrs.id);
    if (result.type === "done") props.onClose();
    return result;
  });
  const restoring = createCommand(async () => {
    const id = untrack(() => props.removed?.id);
    const result: CommandResult = id ? await station.grinder.restore(id) : { type: "done" };
    if (result.type === "done") props.onRestored();
    return result;
  });
  return (
    <Sheet
      title="Grinder"
      onClose={() => props.onClose()}
      actions={
        <div class={styles.add}>
          <Pill onPress={() => props.onOpen({ type: "new" })}>Add a grinder</Pill>
        </div>
      }
    >
      <For each={rows()} keyed={({ burrs }) => burrs.id}>
        {(row) => (
          <SheetLine>
            <SheetRow
              name={grinderName(row().grinder)}
              detail={row().grinder.nickname ? makeOf(row().grinder) : ""}
              figure={burrsText(row().burrs)}
              isChosen={row().burrs.id === shelf.grinder?.burrs.id}
              onPress={() => {
                wanted = row();
                choosing.run();
              }}
            />
            <Show when={row().isFirst}>
              <Pill onPress={() => props.onOpen({ type: "edit", grinder: row().grinder })}>Edit</Pill>
            </Show>
          </SheetLine>
        )}
      </For>
      <Show when={props.removed}>
        {(removed) => (
          <FormLine>
            <span role="status">Removed {grinderName(removed())}.</span>
            <Pill isDisabled={restoring.isBusy()} onPress={restoring.run}>
              Undo
            </Pill>
          </FormLine>
        )}
      </Show>
      <p class={styles.about}>
        {choosing.problem() ?? restoring.problem() ?? "Each grinder keeps its own setting for each coffee."}
      </p>
    </Sheet>
  );
}

/** What's typed about a grinder. */
interface GrinderText {
  readonly nickname: string;
  readonly brand: string;
  readonly model: string;
  readonly catchCup: string;
  readonly step: number;
  readonly burrs: readonly BurrsText[];
}
interface BurrsText {
  readonly id: BurrsId;
  readonly name: string;
  readonly size: string;
  readonly shape: BurrShape | undefined;
}
const newBurrs = (): BurrsText => ({ id: newId() as BurrsId, name: "", size: "", shape: undefined });
const newGrinder = (): GrinderText => ({
  nickname: "",
  brand: "",
  model: "",
  catchCup: "",
  step: USUAL_STEP,
  burrs: [newBurrs()],
});

const textOf = ({ nickname, brand, model, catchCup, step, burrs }: RitualGrinder): GrinderText => ({
  nickname: nickname ?? "",
  brand: brand ?? "",
  model,
  catchCup: catchCup ?? "",
  step,
  burrs: burrs.map(({ id, name, size, shape }) => ({
    id,
    name: name ?? "",
    size: size === undefined ? "" : String(size),
    shape,
  })),
});

const LARGEST_BURRS_MM = 200;
/** "63", "63mm" or "38,5". `null` if it's empty, and `undefined` if it isn't a size. */
function sizeIn(text: string): number | null | undefined {
  const typed = text
    .trim()
    .replace(/\s*mm$/i, "")
    .replace(",", ".");
  if (typed === "") return null;
  const size = Number(typed);
  return size > 0 && size <= LARGEST_BURRS_MM ? size : undefined;
}

/** `undefined` while something is missing or can't be. */
function grinderIn(text: GrinderText, burrsIn: BurrsId | undefined): RitualGrinder | undefined {
  const typed = (value: string) => value.trim() || undefined;
  const model = typed(text.model);
  const burrs = text.burrs.map(({ id, name, size, shape }) => ({
    id,
    name: typed(name),
    size: sizeIn(size) ?? undefined,
    shape,
  }));
  const [first, ...others] = burrs;
  if (!model || !first || text.burrs.some(({ size }) => sizeIn(size) === undefined)) return undefined;
  return {
    nickname: typed(text.nickname),
    brand: typed(text.brand),
    model,
    burrs: [first, ...others],
    burrsIn: burrs.some(({ id }) => id === burrsIn) && burrsIn ? burrsIn : first.id,
    step: text.step,
    catchCup: typed(text.catchCup),
  };
}

/** No dial that we know of can be set to hundredths. */
const STEPS = [1, 0.5, 0.1];

function Fields(props: { readonly text: GrinderText; readonly onInput: (change: Partial<GrinderText>) => void }) {
  const changeBurrs = (id: BurrsId, change: Partial<BurrsText>) =>
    props.onInput({ burrs: props.text.burrs.map((each) => (each.id === id ? { ...each, ...change } : each)) });
  /** One from another skin can have its own. */
  const steps = () => [...new Set([...STEPS, props.text.step])].sort((a, b) => b - a);
  return (
    <Form>
      <div class={styles.two}>
        <TextField label="Brand" value={props.text.brand} onInput={(brand) => props.onInput({ brand })} />
        <TextField label="Model" value={props.text.model} onInput={(model) => props.onInput({ model })} />
        <TextField
          label="What you call it, if you do"
          value={props.text.nickname}
          onInput={(nickname) => props.onInput({ nickname })}
        />
        <TextField label="Catch cup" value={props.text.catchCup} onInput={(catchCup) => props.onInput({ catchCup })} />
      </div>
      <For each={props.text.burrs} keyed={({ id }) => id}>
        {(burrs) => (
          <div class={styles.burrs} role="group" aria-label="Burrs">
            <TextField
              label="Burrs, if they have a name"
              value={burrs().name}
              onInput={(name) => changeBurrs(burrs().id, { name })}
            />
            <TextField
              label="Size (mm)"
              kind="number"
              value={burrs().size}
              problem={sizeIn(burrs().size) === undefined ? "?" : undefined}
              onInput={(size) => changeBurrs(burrs().id, { size })}
            />
            <Segments<BurrShape>
              label="Shape"
              choices={BURR_SHAPES.map((shape) => ({ value: shape, name: SHAPE_NAMES[shape] }))}
              chosen={burrs().shape}
              onChoose={(shape) => changeBurrs(burrs().id, { shape })}
            />
            <Show when={props.text.burrs.length > 1}>
              <button
                type="button"
                class={styles.remove}
                aria-label="Remove these burrs"
                onClick={() => {
                  const { id } = burrs();
                  props.onInput({ burrs: props.text.burrs.filter((each) => each.id !== id) });
                }}
              >
                <Icon name="close" size={20} />
              </button>
            </Show>
          </div>
        )}
      </For>
      <div class={styles.add}>
        <Pill onPress={() => props.onInput({ burrs: [...props.text.burrs, newBurrs()] })}>Add other burrs for it</Pill>
      </div>
      <FormCaption>One step on its dial</FormCaption>
      <Segments
        label="One step on its dial"
        choices={steps().map((step) => ({ value: String(step), name: String(step) }))}
        chosen={String(props.text.step)}
        onChoose={(step) => props.onInput({ step: Number(step) })}
      />
    </Form>
  );
}
const SHAPE_NAMES: Readonly<Record<BurrShape, string>> = { conical: "Conical", flat: "Flat" };

function AddGrinder(props: FormProps) {
  const station = useStation();
  const shelf = useShelf();
  const [text, setText] = createSignal(newGrinder());
  const saving = createCommand(async () => {
    const { grinder, isFirst } = untrack(() => ({
      grinder: grinderIn(text(), undefined),
      isFirst: shelf.grinder === undefined,
    }));
    if (!grinder) return { type: "done" };
    const added = await station.grinder.add(grinder);
    if (added.type !== "added") return added;
    // There's nothing else to grind with. Another one is chosen by whoever is going to use it.
    const result: CommandResult = isFirst ? await shelf.useGrinder(added.id, grinder.burrsIn) : { type: "done" };
    if (result.type === "done") props.onBack();
    return result;
  });
  return (
    <Sheet
      title="Add a grinder"
      onClose={() => props.onClose()}
      actions={
        <>
          <Problem text={saving.problem()} />
          <Pill onPress={() => props.onBack()}>Back</Pill>
          <Pill isMain isDisabled={!grinderIn(text(), undefined) || saving.isBusy()} onPress={saving.run}>
            Add
          </Pill>
        </>
      }
    >
      <Fields text={text()} onInput={(change) => setText((now) => ({ ...now, ...change }))} />
    </Sheet>
  );
}

function EditGrinder(
  props: FormProps & { readonly grinder: GrinderRecord; readonly onRemoved: (grinder: GrinderRecord) => void },
) {
  const station = useStation();
  const shelf = useShelf();
  const [text, setText] = createSignal(untrack(() => textOf(props.grinder)));
  const whole = () => grinderIn(text(), props.grinder.burrsIn);
  const saving = createCommand(async () => {
    const { id, grinder } = untrack(() => ({ id: props.grinder.id, grinder: whole() }));
    if (!grinder) return { type: "done" };
    const result = await station.grinder.change(id, grinder);
    if (result.type === "done") props.onBack();
    return result;
  });
  const removing = createCommand(async () => {
    const grinder = untrack(() => props.grinder);
    const result = await shelf.removeGrinder(grinder.id);
    if (result.type !== "done") return result;
    props.onRemoved(grinder);
    props.onBack();
    return result;
  });
  const isBusy = () => saving.isBusy() || removing.isBusy();
  return (
    <Sheet
      title={`Edit ${grinderName(props.grinder)}`}
      onClose={() => props.onClose()}
      actions={
        <>
          <div class={styles.add}>
            <Pill isDisabled={isBusy()} onPress={removing.run}>
              Remove
            </Pill>
          </div>
          <Problem text={saving.problem() ?? removing.problem()} />
          <Pill onPress={() => props.onBack()}>Back</Pill>
          <Pill isMain isDisabled={!whole() || isBusy()} onPress={saving.run}>
            Save
          </Pill>
        </>
      }
    >
      <Fields text={text()} onInput={(change) => setText((now) => ({ ...now, ...change }))} />
    </Sheet>
  );
}

function Problem(props: { readonly text: string | undefined }) {
  return (
    <Show when={props.text}>
      {(text) => (
        <span class={styles.problem} role="alert">
          {text()}
        </span>
      )}
    </Show>
  );
}
