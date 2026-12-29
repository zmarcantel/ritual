import { createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet, SheetLine, SheetRow } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { TextField } from "../components/TextField.tsx";
import { within } from "../components/range.ts";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink } from "../drink/drink.ts";
import { withoutMilk } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { MILK_TARGETS, secondsPerGram, withMilk, type Milk } from "../kitchen/milks.ts";
import { newId } from "../kitchen/new-id.ts";
import { STEAM_TIMES } from "../kitchen/steaming.ts";
import { Form, FormCaption, FormLine, FormPanel } from "./Form.tsx";
import styles from "./MilkSheet.module.css";
import { secondsOf } from "./words.ts";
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
        <AddMilk onBack={back} onClose={() => props.onClose()} />
      </Match>
      <Match when={edited()}>
        {(milk) => <EditMilk milk={milk()} onBack={back} onClose={() => props.onClose()} />}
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
                  detail={`Steamed to ${milk().target}°`}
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

function AddMilk(props: FormProps) {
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
    const milk: Milk = { ...settings, id: newId(), name: name().trim(), target: target() };
    milks.change((now) => ({ ...now, chosen: milk.id, all: [...now.all, milk] }));
    props.onClose();
  }
  return (
    <Sheet
      title="Add a milk"
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onBack()}>Back</Pill>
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

function EditMilk(props: FormProps & { readonly milk: Milk }) {
  const { milks, drinks } = useKitchen();
  const [name, setName] = createSignal(() => props.milk.name);
  const [target, setTarget] = createSignal(() => props.milk.target);
  const [weighs, setWeighs] = createSignal(() => props.milk.density);
  const isTaken = useIsTaken(() => props.milk.id);
  const calibrating = useCalibrating();
  const isUsual = () => props.milk.id === milks.now.usual;
  function save(): void {
    const { id } = props.milk;
    const part = { name: name().trim(), target: target(), density: weighs() };
    milks.change((now) => withMilk(now, id, part));
    props.onBack();
  }
  function remove(): void {
    const { id } = props.milk;
    milks.change((now) => ({
      ...now,
      chosen: now.chosen === id ? now.usual : now.chosen,
      all: now.all.filter((milk) => milk.id !== id),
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
          <Pill onPress={() => props.onBack()}>Back</Pill>
          <Pill isMain isDisabled={name().trim() === "" || isTaken(name())} onPress={save}>
            Save
          </Pill>
        </>
      }
    >
      <Form>
        <TextField
          label="Name"
          value={name()}
          onInput={setName}
          problem={isTaken(name()) ? "There's already one with this name." : undefined}
        />
        <Target value={target()} onChange={setTarget} />
        <FormLine>
          1ml weighs
          <Stepper
            label="Weight of 1ml"
            value={weighs()}
            unit="g"
            write={(value) => `${value.toFixed(2)}g`}
            range={DENSITIES}
            showsValue
            onChange={(value) => setWeighs(density(value))}
          />
        </FormLine>
        <FormPanel>
          <span class={styles.calibration}>
            <b>{props.milk.calibratedAt ? "Calibrated" : "Not calibrated"}</b>
            <small>
              {props.milk.calibratedAt
                ? "The steam time was measured on your machine."
                : "The steam time is an estimate for your machine."}
            </small>
          </span>
          <Pill
            onPress={() => {
              props.onClose();
              calibrating.begin(props.milk.id);
            }}
          >
            Calibrate
          </Pill>
        </FormPanel>
        <Show when={!isUsual()}>
          <div class={styles.names}>
            <Pill
              onPress={() => {
                const usual = props.milk.id;
                milks.change((now) => ({ ...now, usual }));
              }}
            >
              Make it my usual
            </Pill>
            <Pill onPress={remove}>Remove</Pill>
          </div>
        </Show>
      </Form>
    </Sheet>
  );
}

function Target(props: { readonly value: number; readonly onChange: (value: number) => void }) {
  return (
    <FormLine>
      Steam it to about
      <Stepper
        label="Steam it to about"
        value={props.value}
        unit="°"
        range={MILK_TARGETS}
        showsValue
        onChange={(value) => props.onChange(value)}
      />
    </FormLine>
  );
}
