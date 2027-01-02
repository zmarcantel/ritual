import { createMemo, createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { ChoiceRow } from "../components/ChoiceRow.tsx";
import { createCommand } from "../components/command.ts";
import { Dial } from "../components/Dial.tsx";
import { MugPicture } from "../components/MugPicture.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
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
import { useUnits } from "../components/units.ts";
import type { Range } from "../components/range.ts";
import { useStation } from "../station/context.ts";
import { AddTea } from "./AddTea.tsx";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import styles from "./HotWaterTab.module.css";
import { MugForm, MugSheet } from "./MugSheet.tsx";
import { Problem } from "./Problem.tsx";
import { Running } from "./Running.tsx";
import { SaveAdjusted, UndoAdjusted } from "./SaveAdjusted.tsx";
import { TeaSettings } from "./TeaSettings.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { milliliters } from "../kitchen/units.ts";

/** What to make and in which mug. The water, the leaf and the timer follow from that. */
export function HotWaterTab() {
  const { hotWater, steeping } = useTea();
  const [isInSettings, setIsInSettings] = createSignal(false);
  /** The timers have the page until somebody goes on with another tea, and then again after the next pour. */
  const newest = () => Math.max(0, ...steeping.running.map(({ id }) => id));
  const [putAway, setPutAway] = createSignal(0);
  const makeAnother = () => setPutAway(untrack(newest));
  const tea = () => hotWater.tea.now;
  const units = useUnits();
  const facts = () => [
    { label: "Water", value: tea().temperature, kind: "temperature" as const },
    { label: "Flow", value: tea().flow, kind: "ml/s" as const },
  ];
  const live = () => units.live("water", hotWater.poured);
  const below = () => `of ${units.written("water", hotWater.full)}`;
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
        <Running top={top(true)} number={live()} kind="water" below={below()} part={part()} facts={facts()} />
      </Match>
      <Match when={hotWater.isPartlyPoured}>
        <Frame top={top()} next={<WhatsNext what="hotWater" />}>
          <div class={styles.part}>
            <TimerRing size={300} number={live()} kind="water" below={below()} part={part()} />
            <div class={styles.toGo}>
              <h1>{units.written("water", hotWater.full - hotWater.poured)} to go</h1>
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
              kind="none"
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
  const { teas, mugs } = useKitchen();
  const [open, setOpen] = createSignal<"tea" | "mugs">();
  const mug = createMemo(() => chosenMug(mugs.now));
  const units = useUnits();
  const detail = () => {
    const now = mug();
    return now.type === "own" && now.name ? units.written("water", now.pours) : MUG_NAMES[now.shape];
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
          name={mugName(mug(), units)}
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

const IN_MUG: Range = { min: 60, max: 700, step: 10 };

function Making(props: { readonly tea: Tea; readonly onSettings: () => void }) {
  const station = useStation();
  const { hotWater } = useTea();
  const { mugs } = useKitchen();
  const [isSaving, setIsSaving] = createSignal(false);
  return (
    <div class={styles.making}>
      <Dials>
        <Dial
          label="Temperature"
          size={206}
          value={props.tea.temperature}
          kind="temperature"
          range={WATER_TEMPERATURES}
          {...hotWater.tea.about("temperature")}
          onChange={(temperature) => hotWater.tea.turn({ temperature })}
        />
        <Dial
          label="Water"
          size={206}
          value={hotWater.amount}
          kind="water"
          range={IN_MUG}
          was={hotWater.was}
          isUnsaved={hotWater.was !== undefined}
          onChange={(value) => hotWater.changeAmount(value === hotWater.was ? undefined : milliliters(value))}
        />
        <Show when={canSteep(props.tea)}>
          <Dial
            label="Steep"
            size={206}
            value={props.tea.steeps}
            kind="none"
            write={clockTime}
            wheels="duration"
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
  const units = useUnits();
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
                {units.written("weight", target())} of {what()}
              </b>
            }
          >
            {(scale) => (
              <>
                <b class={styles.weight}>{units.writtenLive("weight", scale().weight)}</b>
                <span>
                  of {units.written("weight", target())} of {what()}
                </span>
                <Pill isDisabled={zero.isBusy()} onPress={zero.run}>
                  Zero
                </Pill>
                <Problem text={zero.problem()} />
              </>
            )}
          </Show>
        )}
      </Match>
    </Switch>
  );
}
