import { createMemo, createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet, SheetLine, SheetRow } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { TextField } from "../components/TextField.tsx";
import { within } from "../components/range.ts";
import { useUnits } from "../components/units.ts";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink } from "../drink/drink.ts";
import { withoutMilk } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { MILK_TARGETS, secondsPerGram, withMilk, type Milk } from "../kitchen/milks.ts";
import { newId } from "../kitchen/new-id.ts";
import { STEAM_FLOWS, STEAM_TEMPERATURES, STEAM_TIMES } from "../kitchen/steaming.ts";
import { Form, FormCaption, FormLine, FormPanel } from "./Form.tsx";
import styles from "./MilkSheet.module.css";
import { NumberValue, Values } from "./Values.tsx";
import { calibratedElsewhere, secondsOf } from "./words.ts";
import { density, DENSITIES } from "../kitchen/units.ts";

/** Which milk, and the way to another. */
export function MilkButton(props: { readonly isLow?: boolean }) {
  const drink = useDrink();
  const [isOpen, setIsOpen] = createSignal(false);
  return (
    <>
      <ChoiceButton
        label="Milk"
        name={drink.milk.milk.name}
        detail={props.isLow ? undefined : "Milk"}
        icon={props.isLow ? undefined : "pitcher"}
        tone="steam"
        isLow={props.isLow}
        onPress={() => setIsOpen(true)}
      />
      <Show when={isOpen()}>
        <MilkSheet onClose={() => setIsOpen(false)} />
      </Show>
    </>
  );
}

type Open = { readonly type: "list" } | { readonly type: "new" } | { readonly type: "edit"; readonly milk: Milk };

function MilkSheet(props: { readonly onClose: () => void }) {
  const units = useUnits();
  const drink = useDrink();
  const { milks } = useKitchen();
  const [open, setOpen] = createSignal<Open>({ type: "list" });
  const back = () => setOpen({ type: "list" });
  const edited = () => {
    const now = open();
    return now.type === "edit" ? now.milk : undefined;
  };
  /** For this drink, as it's usually made. */
  const time = (milk: Milk) => {
    if (milk.id === drink.milk.milk.id) return drink.milk.usualTime;
    const { milk: grams, ownTimes } = drink.turned.settings;
    return within(STEAM_TIMES, (ownTimes[milk.id] ?? secondsPerGram(milk)) * grams);
  };
  return (
    <Switch>
      <Match when={open().type === "new"}>
        <AddMilk from="drink" onBack={back} onClose={() => props.onClose()} />
      </Match>
      <Match when={edited()}>
        {(milk) => <EditMilk from="drink" milk={milk()} onBack={back} onClose={() => props.onClose()} />}
      </Match>
      <Match when={open().type === "list"}>
        <Sheet
          title="Milk"
          onClose={() => props.onClose()}
          actions={
            <div class={styles.add}>
              <Pill onPress={() => setOpen({ type: "new" })}>Add a milk</Pill>
            </div>
          }
        >
          <For each={milks.now.all} keyed={({ id }) => id}>
            {(milk) => (
              <SheetLine>
                <SheetRow
                  name={milk().name}
                  caption={milk().id === milks.now.usual ? "Your usual" : undefined}
                  detail={`Steamed to ${units.written("temperature", milk().target)}`}
                  figure={secondsOf(time(milk()))}
                  isChosen={milk().id === drink.milk.milk.id}
                  onPress={() => {
                    const chosen = milk().id;
                    milks.change((now) => ({ ...now, chosen }));
                    props.onClose();
                  }}
                />
                <Pill onPress={() => setOpen({ type: "edit", milk: milk() })}>Edit</Pill>
              </SheetLine>
            )}
          </For>
        </Sheet>
      </Match>
    </Switch>
  );
}

interface FormProps {
  /** From a drink there's a list to go back to, and a new milk is for that drink. */
  readonly from: "drink" | "settings";
  readonly onBack: () => void;
  readonly onClose: () => void;
}

/** Nobody could tell two with the same name apart. */
function useIsTaken(besides?: () => string): (name: string) => boolean {
  const { milks } = useKitchen();
  const same = (name: string) => name.trim().toLowerCase();
  return (name) => milks.now.all.some((milk) => milk.id !== besides?.() && same(milk.name) === same(name));
}

const COMMON = ["Barista Oat", "Soy", "Coconut", "Lactose-Free"] as const;

export function AddMilk(props: FormProps) {
  const { milks } = useKitchen();
  const drink = useDrink();
  const [name, setName] = createSignal("");
  const [like, setLike] = createSignal(untrack(() => drink.milk.milk.id));
  const start = () => milks.now.all.find(({ id }) => id === like()) ?? drink.milk.milk;
  /** Follows the milk that it's like, until somebody changes it. */
  const [target, setTarget] = createSignal(() => start().target);
  const isTaken = useIsTaken();
  function add(): void {
    const { calibratedAt: _, stops: __, ...settings } = start();
    const isForDrink = props.from === "drink";
    const milk: Milk = { ...settings, id: newId(), name: name().trim(), target: target() };
    milks.change((now) => ({ ...now, chosen: isForDrink ? milk.id : now.chosen, all: [...now.all, milk] }));
    props.onClose();
  }
  return (
    <Sheet
      title="Add a milk"
      onClose={() => props.onClose()}
      actions={
        <>
          <Leave {...props} />
          <Pill isMain isDisabled={name().trim() === "" || isTaken(name())} onPress={add}>
            Add
          </Pill>
        </>
      }
    >
      <Form>
        <TextField
          label="Name"
          placeholder="Barista Oat"
          value={name()}
          onInput={setName}
          problem={isTaken(name()) ? "There's already one with this name." : undefined}
        />
        <div class={styles.names}>
          <For each={COMMON}>
            {(each) => (
              <Pill isDisabled={isTaken(each)} onPress={() => setName(each)}>
                {each}
              </Pill>
            )}
          </For>
        </div>
        <FormCaption>Start with the settings of</FormCaption>
        <div class={styles.scrolls}>
          <Segments
            label="Start with the settings of"
            choices={milks.now.all.map(({ id, name: called }) => ({ value: id, name: called }))}
            chosen={like()}
            onChoose={setLike}
          />
        </div>
        <Target value={target()} onChange={setTarget} />
      </Form>
    </Sheet>
  );
}

/** All that's kept about a milk. */
export function EditMilk(props: FormProps & { readonly milk: Milk }) {
  const { milks, drinks } = useKitchen();
  const calibrating = useCalibrating();
  const [part, setPart] = createSignal<Partial<Milk>>({});
  const change = (more: Partial<Milk>) => setPart((now) => ({ ...now, ...more }));
  const milk = createMemo(() => ({ ...props.milk, ...part() }));
  const isTaken = useIsTaken(() => props.milk.id);
  const isUsual = () => props.milk.id === milks.now.usual;
  const canSave = () => milk().name.trim() !== "" && !isTaken(milk().name);
  const isChanged = () => (Object.keys(part()) as (keyof Milk)[]).some((key) => part()[key] !== props.milk[key]);
  function save(): void {
    const { id } = props.milk;
    const saved = { ...part(), name: milk().name.trim() };
    milks.change((now) => withMilk(now, id, saved));
  }
  function remove(): void {
    const { id } = props.milk;
    milks.change((now) => ({
      ...now,
      chosen: now.chosen === id ? now.usual : now.chosen,
      all: now.all.filter((each) => each.id !== id),
    }));
    drinks.change((now) => withoutMilk(now, id));
    props.onBack();
  }
  return (
    <Sheet
      title={`Edit ${props.milk.name}`}
      onClose={() => props.onClose()}
      actions={
        <>
          <Show when={!isUsual()}>
            <div class={styles.add}>
              <Pill isRisky onPress={remove}>
                Remove
              </Pill>
            </div>
          </Show>
          <Leave {...props} />
          <Pill
            isMain
            isDisabled={!canSave()}
            onPress={() => {
              save();
              props.onBack();
            }}
          >
            Save
          </Pill>
        </>
      }
    >
      <Form>
        <div class={styles.first}>
          <TextField
            label="Name"
            value={milk().name}
            onInput={(name) => change({ name })}
            problem={isTaken(milk().name) ? "There's already one with this name." : undefined}
          />
          <Show when={!isUsual()} fallback={<small>Your usual</small>}>
            <Pill
              onPress={() => {
                const usual = props.milk.id;
                milks.change((now) => ({ ...now, usual }));
              }}
            >
              Make it my usual
            </Pill>
          </Show>
        </div>
        <Values>
          <NumberValue
            name="Milk"
            label="Milk temperature"
            value={milk().target}
            was={props.milk.target}
            kind="temperature"
            range={MILK_TARGETS}
            onChange={(target) => change({ target })}
          />
          <NumberValue
            name="1ml is"
            label="Weight of 1ml"
            value={milk().density}
            was={props.milk.density}
            kind="none"
            write={(value) => `${value.toFixed(2)}g`}
            range={DENSITIES}
            onChange={(value) => change({ density: density(value) })}
          />
          <NumberValue
            name="Steam"
            label="Steam temperature"
            value={milk().temperature}
            was={props.milk.temperature}
            kind="temperature"
            range={STEAM_TEMPERATURES}
            onChange={(temperature) => change({ temperature })}
          />
          <NumberValue
            name="Flow"
            label="Steam flow"
            value={milk().flow}
            was={props.milk.flow}
            kind="ml/s"
            range={STEAM_FLOWS}
            onChange={(flow) => change({ flow })}
          />
        </Values>
        <FormPanel>
          <Calibration of={milk()} />
          {/* It's measured with what's saved, so what was just changed has to be. */}
          <Pill
            isDisabled={!canSave()}
            onPress={() => {
              if (isChanged()) save();
              props.onClose();
              calibrating.begin(props.milk.id);
            }}
          >
            {isChanged() ? "Save and calibrate" : "Calibrate"}
          </Pill>
        </FormPanel>
      </Form>
    </Sheet>
  );
}

function Calibration(props: { readonly of: Milk }) {
  const units = useUnits();
  const about = () => {
    if (!props.of.calibratedAt) return "The steam time is an estimate.";
    const elsewhere = calibratedElsewhere(units, props.of);
    return elsewhere ? `At ${elsewhere}. The time may be off.` : "Measured on your machine.";
  };
  return (
    <span class={styles.calibration}>
      <b>{props.of.calibratedAt ? "Calibrated" : "Not calibrated"}</b>
      <small>{about()}</small>
    </span>
  );
}

function Leave(props: FormProps) {
  return <Pill onPress={() => props.onBack()}>{props.from === "drink" ? "Back" : "Cancel"}</Pill>;
}

function Target(props: { readonly value: number; readonly onChange: (value: number) => void }) {
  return (
    <FormLine>
      Steam it to about
      <Stepper
        label="Steam it to about"
        value={props.value}
        kind="temperature"
        range={MILK_TARGETS}
        showsValue
        onChange={(value) => props.onChange(value)}
      />
    </FormLine>
  );
}
