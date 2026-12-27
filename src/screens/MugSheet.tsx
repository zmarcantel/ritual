import { createSignal, For, Match, Show, Switch } from "solid-js";
import { createCommand } from "../components/command.ts";
import { MugPicture } from "../components/MugPicture.tsx";
import { Pill } from "../components/Pill.tsx";
import { liveNumber } from "../components/quantity.ts";
import { within } from "../components/range.ts";
import { Segments } from "../components/Segments.tsx";
import { Sheet, SheetLine, SheetRow } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { TextField } from "../components/TextField.tsx";
import { useTea } from "../drink/hot-water.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import {
  allMugs,
  chosenMug,
  MUG_NAMES,
  MUG_SHAPES,
  mugName,
  pourFor,
  type Mug,
  type MugShape,
  type OwnMug,
} from "../kitchen/mugs.ts";
import { newId } from "../kitchen/new-id.ts";
import { inUnit, toMl, volumeOf, volumeRange, writtenVolume } from "../kitchen/volume.ts";
import { useStation } from "../station/context.ts";
import { Form, FormLine, FormPanel } from "./Form.tsx";
import styles from "./MugSheet.module.css";
import { grams, milliliters, volumeOfWeight, WATER, type Milliliters } from "../kitchen/units.ts";

/** Which mug it is, so how much water goes in. */
export function MugSheet(props: { readonly onClose: () => void }) {
  const { mugs, preferences } = useKitchen();
  const { hotWater } = useTea();
  const [form, setForm] = createSignal<{ readonly mug: OwnMug | undefined }>();
  const unit = () => preferences.now.volumeUnit;
  function choose({ id }: Mug): void {
    mugs.change((now) => ({ ...now, chosen: id }));
    hotWater.changeAmount(undefined);
    props.onClose();
  }
  return (
    <Switch>
      <Match when={form()}>
        {(now) => (
          <MugForm
            mug={now().mug}
            pours={now().mug?.pours ?? toMl(unit() === "oz" ? 12 : 350, unit())}
            shape={now().mug?.shape ?? "travel"}
            onClose={() => setForm(undefined)}
            onSaved={() => {
              hotWater.changeAmount(undefined);
              props.onClose();
            }}
          />
        )}
      </Match>
      <Match when={!form()}>
        <Sheet
          title="Mug"
          onClose={() => props.onClose()}
          actions={
            <div class={styles.actions}>
              <Pill onPress={() => setForm({ mug: undefined })}>Add a mug</Pill>
              <span class={styles.unit}>
                Sizes in
                <Segments
                  label="Sizes in"
                  choices={[
                    { value: "oz", name: "oz" },
                    { value: "ml", name: "ml" },
                  ]}
                  chosen={unit()}
                  onChoose={(volumeUnit) => preferences.change((now) => ({ ...now, volumeUnit }))}
                />
              </span>
            </div>
          }
        >
          <For each={allMugs(mugs.now)} keyed={({ id }) => id}>
            {(mug) => (
              <SheetLine>
                <SheetRow
                  picture={<MugPicture shape={mug().shape} size={34} />}
                  name={nameOf(mug())}
                  detail={mug().type === "standard" ? `${mugName(mug(), unit())} to the brim` : "Your own"}
                  figure={`${writtenVolume(pourFor(mug(), unit()), unit())} of water`}
                  isChosen={mug().id === chosenMug(mugs.now).id}
                  onPress={() => choose(mug())}
                />
                <Show when={ownOf(mug())}>{(own) => <Pill onPress={() => setForm({ mug: own() })}>Edit</Pill>}</Show>
              </SheetLine>
            )}
          </For>
        </Sheet>
      </Match>
    </Switch>
  );
}

const ownOf = (mug: Mug) => (mug.type === "own" ? mug : undefined);
const nameOf = (mug: Mug) => (mug.type === "own" && mug.name ? mug.name : MUG_NAMES[mug.shape]);

interface FormProps {
  /** Left out for a new one. */
  readonly mug?: OwnMug | undefined;
  readonly pours: Milliliters;
  readonly shape: MugShape;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}

/** Somebody's own mug: how it looks, and how much to pour. */
export function MugForm(props: FormProps) {
  const station = useStation();
  const { mugs, preferences } = useKitchen();
  const [name, setName] = createSignal(() => props.mug?.name ?? "");
  const [shape, setShape] = createSignal(() => props.shape);
  const [pours, setPours] = createSignal(() => props.pours);
  const unit = () => preferences.now.volumeUnit;
  const range = () => volumeRange(milliliters(60), milliliters(700), unit());
  /** What's on the scale, as an amount that can be poured. */
  const measured = () => {
    const weight = station.scale?.readings?.weight;
    if (weight === undefined || weight < 60) return undefined;
    return within(range(), inUnit(volumeOfWeight(grams(weight), WATER), unit()));
  };
  const zero = createCommand(async () => (await station.scale?.tare()) ?? { type: "unreachable" });
  function save(): void {
    const mug: OwnMug = {
      type: "own",
      id: props.mug?.id ?? newId(),
      shape: shape(),
      name: name().trim(),
      pours: pours(),
    };
    mugs.change((now) => ({ chosen: mug.id, own: [...now.own.filter(({ id }) => id !== mug.id), mug] }));
    props.onSaved();
    props.onClose();
  }
  function remove(gone: OwnMug): void {
    mugs.change((now) => ({ ...now, own: now.own.filter(({ id }) => id !== gone.id) }));
    props.onClose();
  }
  return (
    <Sheet
      title={props.mug ? "Edit the mug" : "Add a mug"}
      onClose={() => props.onClose()}
      actions={
        <>
          <Show when={props.mug}>{(mug) => <Pill onPress={() => remove(mug())}>Remove</Pill>}</Show>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Pill isMain onPress={save}>
            {props.mug ? "Save" : "Add"}
          </Pill>
        </>
      }
    >
      <Form>
        <TextField label="Name, if you like" placeholder="Travel Mug" value={name()} onInput={setName} />
        <div class={styles.shapes} role="group" aria-label="Shape">
          <For each={MUG_SHAPES}>
            {(each) => (
              <button
                type="button"
                aria-label={MUG_NAMES[each]}
                aria-pressed={each === shape() ? "true" : "false"}
                onClick={() => setShape(each)}
              >
                <MugPicture shape={each} size={32} />
              </button>
            )}
          </For>
        </div>
        <FormLine>
          Water to pour
          <Stepper
            label="Water to pour"
            value={volumeOf(pours(), unit()).value}
            unit={unit()}
            range={range()}
            showsValue
            onChange={(value) => setPours(toMl(value, unit()))}
          />
        </FormLine>
        <Show when={station.scale?.readings}>
          {(scale) => (
            <FormPanel>
              <span>
                On the scale: <b>{liveNumber(scale().weight, 0)}g</b>
              </span>
              <Pill isDisabled={zero.isBusy()} onPress={zero.run}>
                Zero
              </Pill>
              <Show when={measured()}>
                {(value) => (
                  <Pill onPress={() => setPours(toMl(value(), unit()))}>
                    Use {writtenVolume(toMl(value(), unit()), unit())}
                  </Pill>
                )}
              </Show>
            </FormPanel>
          )}
        </Show>
      </Form>
    </Sheet>
  );
}
