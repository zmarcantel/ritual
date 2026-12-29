import { createMemo, createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { ChoiceRow } from "../components/ChoiceRow.tsx";
import { createCommand } from "../components/command.ts";
import { Dial } from "../components/Dial.tsx";
import { MugPicture } from "../components/MugPicture.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { liveNumber, settledNumber } from "../components/quantity.ts";
import { TimerRing } from "../components/TimerRing.tsx";
import { useTea } from "../drink/hot-water.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { chosenMug, MUG_NAMES, mugName } from "../kitchen/mugs.ts";
import {
  canSteep,
  chosenTea,
  clockTime,
  leafFor,
  STEEP_TIMES,
  WATER_TEMPERATURES,
  writtenBags,
  type Tea,
} from "../kitchen/teas.ts";
import { toMl, volumeOf, volumeRange, writtenVolume } from "../kitchen/volume.ts";
import { useStation } from "../station/context.ts";
import { AddTea } from "./AddTea.tsx";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import styles from "./HotWaterTab.module.css";
import { MugForm, MugSheet } from "./MugSheet.tsx";
import { Running } from "./Running.tsx";
import { SaveAdjusted, UndoAdjusted } from "./SaveAdjusted.tsx";
import { TeaSettings } from "./TeaSettings.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { milliliters, type Milliliters } from "../kitchen/units.ts";

/** What to make and in which mug. The water, the leaf and the timer follow from that. */
export function HotWaterTab() {
  const { hotWater, steeping } = useTea();
  const { preferences } = useKitchen();
  const [isInSettings, setIsInSettings] = createSignal(false);
  /** The timers have the page until somebody goes on with another tea, and then again after the next pour. */
  const newest = () => Math.max(0, ...steeping.running.map(({ id }) => id));
  const [putAway, setPutAway] = createSignal(0);
  const makeAnother = () => setPutAway(untrack(newest));
  const tea = () => hotWater.tea.now;
  const unit = () => preferences.now.volumeUnit;
  const facts = () => [
    { label: "Water", value: tea().temperature, unit: "°" as const },
    { label: "Flow", value: tea().flow, unit: "ml/s" as const },
  ];
  const live = () => {
    const { value } = volumeOf(hotWater.poured, unit());
    return unit() === "oz" ? liveNumber(value) : String(value);
  };
  const below = () => `of ${writtenVolume(hotWater.full, unit())}`;
  const part = () => hotWater.poured / hotWater.full;
  const top = (isLocked = false) => <WhatAndWhere isLocked={isLocked} onChoose={makeAnother} />;
  return (
    <Switch
      fallback={
        <Frame
          top={top()}
          before={<UndoAdjusted of={hotWater.tea} />}
          next={<WhatsNext what="hotWater" />}
          skip={<SaveAdjusted tone="water" of={hotWater.tea} to={tea().name} />}
        >
          <Making tea={tea()} onSettings={() => setIsInSettings(true)} />
        </Frame>
      }
    >
      <Match when={hotWater.run}>
        <Running top={top(true)} number={live()} unit={unit()} below={below()} part={part()} facts={facts()} />
      </Match>
      <Match when={hotWater.isPartlyPoured}>
        <Frame top={top()} next={<WhatsNext what="hotWater" />}>
          <div class={styles.part}>
            <TimerRing size={300} number={live()} unit={unit()} below={below()} part={part()} />
            <div class={styles.toGo}>
              <h1>{writtenVolume(milliliters(hotWater.full - hotWater.poured), unit())} to go</h1>
              <p>
                <Pill onPress={() => hotWater.finish()}>That's enough</Pill>
                <Pill onPress={() => hotWater.startOver()}>New mug</Pill>
              </p>
            </div>
          </div>
        </Frame>
      </Match>
      <Match when={newest() > putAway()}>
        <Frame
          top={top()}
          next={
            <MainButton isQuiet onPress={makeAnother}>
              Make another
            </MainButton>
          }
        >
          <Timers />
        </Frame>
      </Match>
      <Match when={isInSettings()}>
        <TeaSettings top={top()} onDone={() => setIsInSettings(false)} />
      </Match>
    </Switch>
  );
}

const MOST_TIMERS = 3;

function Timers() {
  const { steeping } = useTea();
  const shown = () => steeping.running.slice(0, MOST_TIMERS);
  const size = () => (shown().length === 1 ? 300 : 236);
  return (
    <div class={styles.timers}>
      <For each={shown()} keyed={({ id }) => id}>
        {(tea) => (
          <div class={styles.timer}>
            <TimerRing
              size={size()}
              number={clockTime(tea().left)}
              unit="none"
              below={tea().name}
              part={tea().left / tea().seconds}
            />
            <Pill onPress={() => steeping.takeOut(tea().id)}>Take it out now</Pill>
          </div>
        )}
      </For>
    </div>
  );
}

/** The teas, and the mug below them. */
function WhatAndWhere(props: { readonly isLocked: boolean; readonly onChoose: () => void }) {
  const { teas, mugs, preferences } = useKitchen();
  const [open, setOpen] = createSignal<"tea" | "mugs">();
  const mug = createMemo(() => chosenMug(mugs.now));
  const unit = () => preferences.now.volumeUnit;
  const detail = () => {
    const now = mug();
    return now.type === "own" && now.name ? writtenVolume(now.pours, unit()) : MUG_NAMES[now.shape];
  };
  return (
    <>
      <ChoiceRow
        label="Tea"
        choices={teas.now.all.map(({ id, name }) => ({ value: id, name }))}
        chosen={chosenTea(teas.now).id}
        isLocked={props.isLocked}
        onChoose={(chosen) => {
          teas.change((now) => ({ ...now, chosen }));
          props.onChoose();
        }}
        add={{ label: "Add a tea", onPress: () => setOpen("tea") }}
      />
      <div class={styles.mug}>
        <ChoiceButton
          label="Mug"
          name={mugName(mug(), unit())}
          detail={detail()}
          picture={<MugPicture shape={mug().shape} />}
          isLow
          isLocked={props.isLocked}
          onPress={() => setOpen("mugs")}
        />
      </div>
      <Show when={open() === "tea"}>
        <AddTea
          onClose={() => {
            setOpen(undefined);
            props.onChoose();
          }}
        />
      </Show>
      <Show when={open() === "mugs"}>
        <MugSheet onClose={() => setOpen(undefined)} />
      </Show>
    </>
  );
}

function Making(props: { readonly tea: Tea; readonly onSettings: () => void }) {
  const station = useStation();
  const { hotWater } = useTea();
  const { mugs, preferences } = useKitchen();
  const [isSaving, setIsSaving] = createSignal(false);
  const unit = () => preferences.now.volumeUnit;
  const shownAmount = (ml: Milliliters) => volumeOf(ml, unit()).value;
  return (
    <div class={styles.making}>
      <Dials>
        <Dial
          label="Temperature"
          size={206}
          value={props.tea.temperature}
          unit="°"
          range={WATER_TEMPERATURES}
          {...hotWater.tea.about("temperature")}
          onChange={(temperature) => hotWater.tea.turn({ temperature })}
        />
        <Dial
          label="Water"
          size={206}
          value={shownAmount(hotWater.amount)}
          unit={unit()}
          range={volumeRange(milliliters(60), milliliters(700), unit())}
          was={hotWater.was === undefined ? undefined : shownAmount(hotWater.was)}
          isUnsaved={hotWater.was !== undefined}
          onChange={(value) => {
            const isUnchanged = hotWater.was !== undefined && value === shownAmount(hotWater.was);
            hotWater.changeAmount(isUnchanged ? undefined : toMl(value, unit()));
          }}
        />
        <Show when={canSteep(props.tea)}>
          <Dial
            label="Steep"
            size={206}
            value={props.tea.steeps}
            unit="none"
            write={clockTime}
            typedAs="minutes"
            range={STEEP_TIMES}
            {...hotWater.tea.about("steeps")}
            onChange={(steeps) => hotWater.tea.turn({ steeps })}
          />
        </Show>
      </Dials>
      <div class={styles.line}>
        <p>
          <Show when={station.scale?.readings} fallback={<span class={styles.noScale}>No scale</span>}>
            Mug on the scale
          </Show>
          <Show when={hotWater.pours > 1}>
            <span class={styles.pours}>{hotWater.pours} pours</span>
          </Show>
        </p>
        <p class={styles.leaf}>
          <Leaf tea={props.tea} />
          <Show when={hotWater.was !== undefined}>
            <Pill onPress={() => setIsSaving(true)}>Save as a mug</Pill>
          </Show>
        </p>
        <Pill onPress={() => props.onSettings()}>All settings</Pill>
      </div>
      <Show when={isSaving()}>
        <MugForm
          pours={hotWater.amount}
          shape={chosenMug(mugs.now).shape}
          onClose={() => setIsSaving(false)}
          onSaved={() => hotWater.changeAmount(undefined)}
        />
      </Show>
    </div>
  );
}

/** How much to put in. What's loose is weighed. */
function Leaf(props: { readonly tea: Tea }) {
  const station = useStation();
  const { hotWater } = useTea();
  const leaf = createMemo(() => leafFor(props.tea, hotWater.full));
  const bags = () => {
    const now = leaf();
    return now.type === "bags" ? now.count : undefined;
  };
  const grams = () => {
    const now = leaf();
    return now.type === "grams" ? now.grams : undefined;
  };
  const what = () => (props.tea.leaf === "powder" ? "powder" : "leaf");
  const zero = createCommand(async () => (await station.scale?.tare()) ?? { type: "unreachable" });
  return (
    <Switch>
      <Match when={bags()}>{(count) => <b>{writtenBags(count())}</b>}</Match>
      <Match when={grams()}>
        {(target) => (
          <Show
            when={station.scale?.readings}
            fallback={
              <b>
                {settledNumber(target())}g of {what()}
              </b>
            }
          >
            {(scale) => (
              <>
                <b class={styles.weight}>{liveNumber(scale().weight)}g</b>
                <span>
                  of {settledNumber(target())}g of {what()}
                </span>
                <Pill isDisabled={zero.isBusy()} onPress={zero.run}>
                  Zero
                </Pill>
              </>
            )}
          </Show>
        )}
      </Match>
    </Switch>
  );
}
