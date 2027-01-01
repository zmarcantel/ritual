import { createSignal, Show, type ParentProps } from "solid-js";
import { within } from "../components/range.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { ML_IN_OUNCE, useUnits } from "../components/units.ts";
import { useCalibrating } from "../drink/calibrating.ts";
import { useDrink } from "../drink/drink.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { LEAST_MILKS, STEAM_FLOWS, STEAM_TEMPERATURES } from "../kitchen/steaming.ts";
import { grams, volumeOfWeight } from "../kitchen/units.ts";
import styles from "./FineTuning.module.css";
import { calibratedElsewhere } from "./words.ts";

/** What's set once for this milk, or this pitcher, and then left alone. So it isn't in the way of anybody who only makes a drink. */
export function FineTuning(props: { readonly onClose: () => void }) {
  const [isAtSteam, setIsAtSteam] = createSignal(false);
  return (
    <Show when={isAtSteam()} fallback={<Lines {...props} onSteam={() => setIsAtSteam(true)} />}>
      <SteamOfMilk {...props} onBack={() => setIsAtSteam(false)} />
    </Show>
  );
}

/** What it is, what that means, and what can be done about it. */
function Line(props: ParentProps<{ readonly name: string; readonly about?: string | undefined }>) {
  return (
    <div class={styles.line}>
      <span>
        {props.name}
        <Show when={props.about}>
          <small>{props.about}</small>
        </Show>
      </span>
      <div class={styles.action}>{props.children}</div>
    </div>
  );
}

function Lines(props: { readonly onClose: () => void; readonly onSteam: () => void }) {
  const units = useUnits();
  const unsaved = useUnsaved();
  const { steamOptions } = useKitchen();
  const calibrating = useCalibrating();
  const step = useDrink().milk;
  return (
    <Sheet title="Fine-tuning" onClose={() => props.onClose()}>
      <div class={styles.lines}>
        <Show when={step.was}>{(was) => <ChangedTime was={was()} />}</Show>
        <Show when={steamOptions.now.weighsMilk}>
          <Line name="More milk, more time" about="And less for less">
            <Switch
              label="More milk, more time"
              hidesLabel
              isOn={steamOptions.now.fitsTime}
              onChange={(fitsTime) => steamOptions.change((now) => ({ ...now, fitsTime }))}
            />
          </Line>
        </Show>
        <Line {...aboutTime()}>
          <Pill
            onPress={() => {
              const { id } = step.milk;
              props.onClose();
              calibrating.begin(id);
            }}
          >
            Calibrate
          </Pill>
        </Line>
        <Line name="Least that the pitcher needs" about={otherwise()}>
          <Stepper
            label="Least that the pitcher needs"
            value={step.least}
            kind={step.milk}
            range={LEAST_MILKS}
            showsValue
            {...unsaved.about("leastMilk")}
            onChange={(value) => step.changeLeast(grams(value))}
          />
        </Line>
        <MakeItTheLeast />
        <Line
          name={`${units.written("ml/s", step.steam.flow)} at ${units.written("temperature", step.steam.temperature)}`}
          about={`Steam for ${step.milk.name} Milk`}
        >
          <Pill onPress={() => props.onSteam()}>Change</Pill>
        </Line>
      </div>
    </Sheet>
  );

  function aboutTime() {
    const elsewhere = calibratedElsewhere(units, step.milk);
    if (elsewhere) return { name: "The time may be off", about: `Calibrated at ${elsewhere}` };
    if (step.isEstimate) return { name: "The time is an estimate", about: "Measure once with a thermometer" };
    if (step.milk.calibratedAt) return { name: "The time is calibrated", about: "Measured on your machine" };
    return { name: "The time was set by hand", about: "Or measure it with a thermometer" };
  }
  /** A scale has grams, and a pitcher has lines for ml or ounces. */
  function otherwise(): string {
    if (units.now.milk !== "g") return `That's ${units.written("heap", step.least)} on the scale`;
    const ml = volumeOfWeight(step.least, step.milk.density);
    return `That's ${Math.round(ml)}ml, or ${(ml / ML_IN_OUNCE).toFixed(1)} fl oz`;
  }
}

/** Somebody has just changed it. They can take it back, or say for which drinks it is. */
function ChangedTime(props: { readonly was: number }) {
  const drink = useDrink();
  const step = drink.milk;
  return (
    <Line
      name={`${step.time}s ${step.hasOwnTime ? `only for ${drink.about.name}` : `for all drinks with ${step.milk.name} Milk`}`}
      about={`Was ${props.was}s`}
    >
      <Pill onPress={() => step.changeTime(props.was)}>Undo</Pill>
      <Pill onPress={() => step.setOwnTime(!step.hasOwnTime)}>
        {step.hasOwnTime ? "Use for all drinks" : `Only for ${drink.about.name}`}
      </Pill>
    </Line>
  );
}

/** Somebody who has just weighed what steams well doesn't have to type it. */
function MakeItTheLeast() {
  const units = useUnits();
  const step = useDrink().milk;
  /** Less than the drink takes is a short pour, and not what the pitcher needs. */
  const offered = () => {
    const now = step.weighing;
    if (now.type !== "weighed" && now.type !== "lifted") return undefined;
    const weight = within(LEAST_MILKS, now.grams);
    return weight >= step.inDrink && weight !== step.least ? weight : undefined;
  };
  return (
    <Show when={offered()}>
      {(weight) => (
        <div class={styles.offer}>
          <Pill onPress={() => step.makeLeast(grams(weight()))}>
            Make {units.written(step.milk, weight())} the minimum
          </Pill>
        </div>
      )}
    </Show>
  );
}

function SteamOfMilk(props: { readonly onClose: () => void; readonly onBack: () => void }) {
  const unsaved = useUnsaved();
  const step = useDrink().milk;
  return (
    <Sheet
      title={`Steam for ${step.milk.name} Milk`}
      onClose={() => props.onClose()}
      actions={<Pill onPress={() => props.onBack()}>Back</Pill>}
    >
      <div class={styles.lines}>
        <Line name="Flow" about="More of it is faster, and makes larger bubbles">
          <Stepper
            label="Steam flow"
            value={step.steam.flow}
            kind="ml/s"
            range={STEAM_FLOWS}
            showsValue
            {...unsaved.about("steamFlow")}
            onChange={(flow) => step.changeSteam({ flow })}
          />
        </Line>
        <Line name="Temperature" about="Hotter steam is drier">
          <Stepper
            label="Steam temperature"
            value={step.steam.temperature}
            kind="temperature"
            range={STEAM_TEMPERATURES}
            showsValue
            {...unsaved.about("steamTemperature")}
            onChange={(temperature) => step.changeSteam({ temperature })}
          />
        </Line>
      </div>
    </Sheet>
  );
}
