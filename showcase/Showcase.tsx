// Every component in every state that matters, to look at and to test. Add a new component here when you make it:
// showcase.test.ts fails if one is missing.

import { createSignal, For, Show, type ParentProps } from "solid-js";
import { LOOKS } from "../test/bag-looks.ts";
import { BagPicture } from "../src/components/BagPicture.tsx";
import { Band } from "../src/components/Band.tsx";
import { Battery } from "../src/components/Battery.tsx";
import { ChoiceButton, ChoiceList } from "../src/components/ChoiceButton.tsx";
import { ChoiceRow } from "../src/components/ChoiceRow.tsx";
import { Dial } from "../src/components/Dial.tsx";
import { Figure } from "../src/components/Figure.tsx";
import { GrindDial } from "../src/components/GrindDial.tsx";
import { GrindField } from "../src/components/GrindField.tsx";
import { Icon, ICON_NAMES } from "../src/components/Icon.tsx";
import { InTheWay, MainButton, StopButton, TapPrompt } from "../src/components/NextThing.tsx";
import { Comparison } from "../src/components/Comparison.tsx";
import { CupPicture } from "../src/components/CupPicture.tsx";
import { aboutDrink, FIRST_DRINKS, STANDARD_DRINKS } from "../src/kitchen/drinks.ts";
import { MugPicture } from "../src/components/MugPicture.tsx";
import { Typable } from "../src/components/Typable.tsx";
import { Pitcher } from "../src/components/Pitcher.tsx";
import { settledNumber } from "../src/components/quantity.ts";
import { Part } from "../src/components/Part.tsx";
import { Pill } from "../src/components/Pill.tsx";
import { Ring } from "../src/components/Ring.tsx";
import { Dropdown } from "../src/components/Dropdown.tsx";
import { Segments } from "../src/components/Segments.tsx";
import { Sheet, SheetRow } from "../src/components/Sheet.tsx";
import { ShotChart } from "../src/components/ShotChart.tsx";
import { Stars } from "../src/components/Stars.tsx";
import type { StarCount } from "../src/station/history.ts";
import { Stat } from "../src/components/Stat.tsx";
import { Slider } from "../src/components/Slider.tsx";
import { Stepper } from "../src/components/Stepper.tsx";
import { QuietLink } from "../src/components/QuietLink.tsx";
import { Tip } from "../src/components/Tip.tsx";
import { ValueButton, ValueRow } from "../src/components/ValueButton.tsx";
import { UnsavedDot } from "../src/components/UnsavedDot.tsx";
import { Steps } from "../src/components/Steps.tsx";
import { Scrolls } from "../src/components/Scrolls.tsx";
import { Strip } from "../src/components/Strip.tsx";
import { Swatches } from "../src/components/Swatches.tsx";
import { Switch } from "../src/components/Switch.tsx";
import { QrCode } from "../src/components/QrCode.tsx";
import { TextField } from "../src/components/TextField.tsx";
import { WheelNumber } from "../src/components/WheelNumber.tsx";
import { Wheels } from "../src/components/Wheels.tsx";
import { WavyFill } from "../src/components/WavyFill.tsx";
import { createOpenWater } from "../src/components/waves.ts";
import { TimerRing } from "../src/components/TimerRing.tsx";
import { MUG_SHAPES } from "../src/kitchen/mugs.ts";
import { readLook } from "../src/station/bag-look.ts";
import type { CommandResult } from "../src/station/command.ts";
import type { ThemeSwitch } from "../src/theme/theme.ts";
import { toned, type Tone } from "../src/theme/tone.ts";

const nothing = () => {};

export function Showcase(props: { readonly theme: ThemeSwitch }) {
  return (
    <main class="showcase">
      <header>
        <h1>Components</h1>
        <Pill onPress={() => props.theme.toggle()}>{props.theme.theme === "dark" ? "Light" : "Dark"}</Pill>
      </header>
      <Dials />
      <Rings />
      <Bands />
      <Steppers />
      <Times />
      <Values />
      <Charts />
      <NextThings />
      <Choices />
      <StepRows />
      <Small />
      <Fields />
      <Words />
      <Parts />
      <Sheets />
      <Shown name="What scrolls">
        <Scrolls class="scrolling">
          <For each={ICON_NAMES}>{(name) => <div>{name}</div>}</For>
        </Scrolls>
      </Shown>
      <Shown name="A code for a phone">
        <QrCode text="http://192.0.2.1:24800/phone.html" label="A code" />
      </Shown>
      <Shown name="Pictures of bags">
        <Beside>
          <For each={Object.values(LOOKS)}>
            {({ brand, name, ...look }) => (
              <Show when={readLook({ ...look, brand, name })}>
                {(read) => (
                  <For each={[120, 44]}>
                    {(width) => <BagPicture look={read()} brand={brand.text} name={name.text} width={width} />}
                  </For>
                )}
              </Show>
            )}
          </For>
        </Beside>
      </Shown>
      <Shown name="Icons">
        <Beside>
          <For each={ICON_NAMES}>{(name) => <Icon name={name} />}</For>
        </Beside>
        <Beside>
          <For each={MUG_SHAPES}>{(shape) => <MugPicture shape={shape} size={40} />}</For>
        </Beside>
        <Beside>
          <For each={STANDARD_DRINKS}>{(kind) => <CupPicture cup={aboutDrink(FIRST_DRINKS, kind).cup} />}</For>
        </Beside>
      </Shown>
    </main>
  );
}

function Shown(props: ParentProps<{ readonly name: string; readonly tone?: Tone }>) {
  return (
    <section class="shown" aria-label={props.name} style={toned(props.tone ?? "home")}>
      <h2>{props.name}</h2>
      {props.children}
    </section>
  );
}

function Beside(props: ParentProps) {
  return <div class="beside">{props.children}</div>;
}

/** As a shot goes: water at a low pressure, then up to 9 bar, and slowly down again. */
function shotOf(length: number, upTo = length) {
  const samples = Array.from({ length: Math.floor(upTo * 4) + 1 }, (_, index) => {
    const seconds = index / 4;
    const pressure =
      seconds < 7 ? Math.min(3, seconds * 3) : seconds < 10 ? 3 + (seconds - 7) * 2 : 9 - (seconds - 10) * 0.16;
    const flow = seconds < 7 ? Math.min(4, seconds * 4) : seconds < 10 ? 4 - (seconds - 7) : 1 + (seconds - 10) * 0.06;
    return { seconds, pressure, flow, weight: Math.max(0, ((seconds - 7) / (length - 7)) * 36) };
  });
  return { samples, targetYield: 36 };
}

function Fields() {
  const [name, setName] = createSignal("");
  const [tea, setTea] = createSignal("");
  return (
    <Shown name="Text field">
      <TextField label="Name" placeholder="Sencha" value={name()} onInput={setName} />
      <TextField
        label="Suggests teas"
        value={tea()}
        suggest={(typed) => ["Sencha", "Senna", "Assam"].filter((each) => typed !== "" && each.startsWith(typed))}
        onInput={setTea}
      />
    </Shown>
  );
}

function Charts() {
  const sizes = { width: 860, height: 250 };
  return (
    <Shown name="Shot chart" tone="brew">
      <ShotChart
        {...sizes}
        shot={shotOf(26, 18)}
        behind={{ ...shotOf(29), seconds: 27 }}
        caption="Faint: previous shot, grind 2.4"
        target={36}
        canBeRead
      />
      <ShotChart {...sizes} shot={shotOf(28)} caption="This shot, grind 2.4" />
      <ShotChart {...sizes} shot={undefined} />
    </Shown>
  );
}

function Dials() {
  const [amount, setAmount] = createSignal(36);
  const [temperature, setTemperature] = createSignal(93.5);
  const [time, setTime] = createSignal(29);
  return (
    <Shown name="Dial">
      <Beside>
        <Dial
          label="Yield"
          title={`Yield, 1:${Number((amount() / 18).toFixed(1))}`}
          value={amount()}
          kind="weight"
          range={{ min: 10, max: 80, step: 1 }}
          size={200}
          onChange={setAmount}
          was={36}
        />
        <Dial
          label="Temperature"
          value={temperature()}
          kind="temperature"
          range={{ min: 80, max: 98, step: 0.5 }}
          size={126}
          steps="beside"
          onChange={setTemperature}
        />
        <div style={toned("steam")}>
          <Dial
            label="Steam time"
            value={time()}
            kind="s"
            range={{ min: 0, max: 60, step: 1 }}
            size={160}
            onChange={setTime}
          />
        </div>
      </Beside>
    </Shown>
  );
}

function Rings() {
  return (
    <Shown name="Ring" tone="steam">
      <Beside>
        <Ring size={190} part={0.6} below="of 18g">
          <Figure number="10.8" kind="weight" size={54} />
        </Ring>
        <Ring size={190} part={0} />
        <Ring size={190} part={1}>
          <Figure number="65" kind="temperature" size={51} />
        </Ring>
      </Beside>
      <Beside>
        <TimerRing size={240} number="12" kind="s" below="of 25s" part={12 / 29} />
      </Beside>
      <Beside>
        <Pitcher steamed={160} inDrink={130} density={1.03} growsTo={1.25} />
        <Pitcher steamed={160} inDrink={120} density={1.03} growsTo={1.5} />
        <Pitcher steamed={180} inDrink={180} density={1.03} growsTo={1.33} />
        <Pitcher steamed={300} inDrink={150} density={1.03} growsTo={1.5} />
      </Beside>
    </Shown>
  );
}

/** Each fills up to its right end. */
function Bands() {
  const [grams, setGrams] = createSignal(77);
  const low = { width: 457, height: 140, filling: "beans", kind: "weight" } as const;
  const tall = { width: 736, height: 240 } as const;
  return (
    <Shown name="Band" tone="steam">
      <div class="wide">
        <Band {...low} number="12.4" below="5.6g to go" part={0.57} />
        <Band {...low} number="18.0" below="On target" part={1} state="right" />

        <Band {...low} number="18.5" below="0.5g over" part={1} over={0.4} />
        <Band
          {...tall}
          filling="milk"
          number={String(grams())}
          kind="weight"
          below={`${160 - grams()}g to go`}
          part={grams() / 160}
        />
        <Band {...tall} filling="milk" number="190" kind="weight" below="30g over" part={1} over={1} />
        <Band {...tall} filling="steam" number="14" kind="s" below="16s to go" part={14 / 30} />
        <Band {...tall} filling="steam" number="35" kind="s" below="30s and 5s extra" part={1} state="done" />
        <div style={{ position: "relative", width: "300px", height: "60px", "--fill": "var(--steam)" }}>
          <WavyFill width={300} height={60} to={200} waves={createOpenWater(60)} fastest={160} />
        </div>
      </div>{" "}
      <Pill onPress={() => setGrams((now) => (now + 20) % 160)}>Pour 20g</Pill>
    </Shown>
  );
}

function Steppers() {
  const [dose, setDose] = createSignal(18);
  const [grind, setGrind] = createSignal(2.6);
  const [typed, setTyped] = createSignal<string>();
  return (
    <Shown name="Minus and plus">
      <Beside>
        <Stepper
          label="Dose"
          value={dose()}
          kind="weight"
          range={{ min: 5, max: 30, step: 0.1 }}
          onChange={setDose}
          showsValue
        />
        <Stepper
          label="Grind"
          value={grind()}
          kind="none"
          range={{ min: 0, max: 10, step: 0.1 }}
          onChange={setGrind}
          was={2.4}
        />
        <span>
          Not saved <UnsavedDot />
        </span>
        <Slider
          label="Speed"
          value={dose() * 5}
          range={{ min: 25, max: 200, step: 5 }}
          middle={100}
          text={`${dose() * 5}%`}
          onChange={(value) => setDose(value / 5)}
        />
        <GrindField value={typed()} range={{ min: 0, max: 99, step: 0.1 }} onChange={setTyped} />
        <Typable label="Typed" value={dose()} range={{ min: 0, max: 40, step: 0.1 }} size={38} onChange={setDose}>
          <Figure number={settledNumber(dose())} kind="weight" size={38} />
        </Typable>
      </Beside>
    </Shown>
  );
}

function Times() {
  const [steep, setSteep] = createSignal(150);
  const [at, setAt] = createSignal(6 * 60 + 30);
  const clock = (value: number) => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
  return (
    <Shown name="Times" tone="water">
      <Beside>
        <Wheels
          kind="duration"
          label="Steep"
          value={steep()}
          range={{ min: 0, max: 900, step: 15 }}
          onChange={setSteep}
        />
        <Wheels kind="timeOfDay" label="Time" value={at()} range={{ min: 0, max: 1_435, step: 5 }} onChange={setAt} />
        <WheelNumber
          label="Steep"
          wheels="duration"
          value={steep()}
          kind="none"
          range={{ min: 0, max: 900, step: 15 }}
          write={clock}
          was={120}
          onChange={setSteep}
        >
          <Figure number={clock(steep())} kind="none" size={38} />
        </WheelNumber>
      </Beside>
    </Shown>
  );
}

function Values() {
  const [dose, setDose] = createSignal(18);
  const [grind, setGrind] = createSignal("2.2");
  const [clicks, setClicks] = createSignal<string>();
  return (
    <Shown name="Values and the grind">
      <ValueRow>
        <ValueButton
          label="Dose"
          value={dose()}
          kind="weight"
          range={{ min: 7, max: 25, step: 0.1 }}
          onChange={setDose}
        />
        <ValueButton
          label="Yield"
          value={36}
          note="1:2"
          kind="weight"
          range={{ min: 15, max: 120, step: 1 }}
          was={40}
          isUnsaved
          onChange={nothing}
        />
      </ValueRow>
      <Beside>
        <GrindDial value={grind()} range={{ min: 0, max: 999, step: 0.1 }} was="2.4" width={457} onChange={setGrind} />
        <GrindDial value={clicks()} range={{ min: 0, max: 999, step: 1 }} width={457} onChange={setClicks}>
          <span>Mazzer Philos</span>
        </GrindDial>
      </Beside>
    </Shown>
  );
}

function NextThings() {
  const refuse = async (): Promise<CommandResult> => ({ type: "unconfirmed" });
  return (
    <Shown name="The next thing">
      <Beside>
        <MainButton onPress={nothing}>Next: Brew</MainButton>
        <MainButton isQuiet onPress={nothing}>
          Done
        </MainButton>
      </Beside>
      <MainButton isWide icon="brew" onPress={nothing}>
        Start espresso
      </MainButton>
      <MainButton isWide tone="steam" secondsLeft={10} onPress={nothing}>
        Finish
      </MainButton>
      <TapPrompt what="espresso" />
      <InTheWay
        action={
          <>
            <Pill isUrgent onPress={nothing}>
              Rinse
            </Pill>
            <Pill isRisky onPress={nothing}>
              Ignore
            </Pill>
          </>
        }
      >
        Detergent inside: rinse first
      </InTheWay>
      <StopButton command={refuse} />
    </Shown>
  );
}

type Drink = "espresso" | "flatWhite" | "cappuccino" | "latte" | "americano" | "tea";
type Clean = "flush" | "backflush" | "descale";

function Choices() {
  const [drink, setDrink] = createSignal<Drink>("flatWhite");
  const [clean, setClean] = createSignal<Clean>("flush");
  return (
    <Shown name="Choices">
      <Beside>
        <ChoiceButton
          label="Coffee"
          name="Huila"
          detail="Roasted 9 days ago"
          icon="coffee"
          tone="coffee"
          onPress={nothing}
        />
        <ChoiceButton label="Milk" name="Whole Milk" icon="pitcher" tone="steam" onPress={nothing} />
        <ChoiceButton label="Milk" name="Whole Milk" icon="pitcher" tone="steam" isLocked onPress={nothing} />
      </Beside>
      <ChoiceList>
        <ChoiceButton label="Coffee" name="Huila" detail="Coffee" icon="coffee" tone="coffee" onPress={nothing} />
        <ChoiceButton label="Profile" name="Simple" detail="Profile" icon="brew" isQuiet onPress={nothing} />
      </ChoiceList>
      <ChoiceRow
        label="Drink"
        choices={[
          { value: "espresso", name: "Espresso" },
          { value: "flatWhite", name: "Flat White" },
          { value: "cappuccino", name: "Cappuccino" },
          { value: "latte", name: "Latte" },
          { value: "americano", name: "Americano" },
          { value: "tea", name: "Tea" },
        ]}
        chosen={drink()}
        onChoose={setDrink}
      />
      <ChoiceRow
        label="Cleaning"
        height="tall"
        choices={[
          { value: "flush", name: "Flush", detail: "Today" },
          { value: "backflush", name: "Backflush", detail: "3 days ago" },
          { value: "descale", name: "Descale", detail: "2 months ago" },
        ]}
        chosen={clean()}
        onChoose={setClean}
      />
      <ChoiceRow
        label="Locked"
        height="low"
        isLocked
        choices={[
          { value: "oz", name: "Espresso" },
          { value: "ml", name: "Flat White" },
        ]}
        chosen="ml"
        onChoose={nothing}
      />
    </Shown>
  );
}

type StepName = "setup" | "brew" | "milk" | "pour";

function StepRows() {
  const [open, setOpen] = createSignal<StepName>("setup");
  return (
    <Shown name="Steps">
      <Steps
        open={open()}
        onOpen={setOpen}
        steps={[
          { value: "setup", name: "Setup", state: "untouched", result: "", canOpen: true },
          { value: "brew", name: "Brew", state: "done", result: "36.3g in 28s", canOpen: true },
          { value: "milk", name: "Milk", state: "now", result: "150g", canOpen: true },
          { value: "pour", name: "Pour", state: "ahead", result: "", canOpen: false },
        ]}
      />
    </Shown>
  );
}

function Small() {
  const [isOn, setIsOn] = createSignal(true);
  const [unit, setUnit] = createSignal<"ml" | "oz">("ml");
  const [stars, setStars] = createSignal<StarCount | undefined>(3);
  const [color, setColor] = createSignal("#3e8e5a");
  return (
    <Shown name="Small controls" tone="steam">
      <Beside>
        <Pill onPress={nothing}>All settings</Pill>
        <Pill isMain onPress={nothing}>
          Use 27s
        </Pill>
        <Pill tone="steam" onPress={nothing}>
          Convert last shot
        </Pill>
        <Pill isDisabled onPress={nothing}>
          Looking…
        </Pill>
        <Switch label="Stop automatically" isOn={isOn()} onChange={setIsOn} />
        <Switch label="Dim at night" hidesLabel isOn={isOn()} onChange={setIsOn} />
        <Segments
          label="Unit"
          choices={[
            { value: "ml", name: "ml" },
            { value: "oz", name: "oz" },
          ]}
          chosen={unit()}
          onChoose={setUnit}
        />
        <Dropdown
          label="Unit"
          choices={[
            { value: "ml", name: "Milliliters" },
            { value: "oz", name: "Ounces" },
          ]}
          chosen={unit()}
          onChoose={setUnit}
        />
        <Swatches
          label="Color"
          choices={[
            { color: "#c0392b", name: "Red" },
            { color: "#3e8e5a", name: "Green" },
            { color: "#f3eee4", name: "Cream" },
            { color: "#232326", name: "Black" },
          ]}
          chosen={color()}
          onChoose={setColor}
        />
        <Stars stars={stars()} onRate={setStars} />
        <QuietLink onPress={() => {}}>Start over</QuietLink>
        <Tip label="Tips!" text="Finer, hotter or more yield can help." />
        <Battery percent={64} isLow={false} />
        <Battery percent={18} isLow />
      </Beside>
      <Beside>
        <Stat label="In the cup" number="36.3" kind="weight" note="last 36g" />
        <Stat label="Time" number="28" kind="s" note="same as last" />
        <Stat label="Grind" number="2.6" kind="none" />
      </Beside>
    </Shown>
  );
}

function Words() {
  const [isThere, setIsThere] = createSignal(true);
  return (
    <Shown name="Words">
      <Show when={isThere()}>
        <Strip actions={<Pill onPress={nothing}>Later</Pill>} onClose={() => setIsThere(false)}>
          Rate the last Flat White
        </Strip>
      </Show>
    </Shown>
  );
}

type Milk = "whole" | "oat";

function Parts() {
  return (
    <Shown name="Sections">
      <div>
        <Part title="Picture">
          <p>What's shown</p>
          <p>And how often it changes</p>
        </Part>
        <Part title="Widgets">
          <p>A clock</p>
        </Part>
      </div>
    </Shown>
  );
}

function Sheets() {
  const [isOpen, setIsOpen] = createSignal(false);
  const [isComparing, setIsComparing] = createSignal(false);
  const [milk, setMilk] = createSignal<Milk>("whole");
  const choose = (value: Milk) => {
    setMilk(value);
    setIsOpen(false);
  };
  return (
    <Shown name="Sheet" tone="steam">
      <Pill onPress={() => setIsOpen(true)}>Choose a milk</Pill>
      <Show when={isOpen()}>
        <div class="sheet-place">
          <Sheet title="Milk" onClose={() => setIsOpen(false)} actions={<Pill onPress={nothing}>Add a milk</Pill>}>
            <SheetRow
              name="Whole Milk"
              caption="Your usual"
              detail="Steams to 65°"
              figure="150g"
              isChosen={milk() === "whole"}
              onPress={() => choose("whole")}
            />
            <SheetRow
              name="Oat Milk"
              detail="Steams to 60°"
              isChosen={milk() === "oat"}
              onPress={() => choose("oat")}
            />
          </Sheet>
        </div>
      </Show>
      <Pill onPress={() => setIsComparing(true)}>See changes</Pill>
      <Show when={isComparing()}>
        <div class="sheet-place">
          <Comparison
            title="Morning Flat White"
            differences={[
              { name: "Dose", ritual: "18g", other: "20g" },
              { name: "Grind", ritual: "29", other: "27" },
            ]}
            use={() => Promise.resolve({ type: "done" })}
            onClose={() => setIsComparing(false)}
          />
        </div>
      </Show>
    </Shown>
  );
}
