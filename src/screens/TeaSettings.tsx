import { Match, Show, Switch as Either, type ParentProps } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { UnsavedDot } from "../components/UnsavedDot.tsx";
import { useTea } from "../drink/hot-water.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { LEAF_GRAMS, LEAF_NAMES, LEAVES, WATER_FLOWS } from "../kitchen/teas.ts";
import { toMl, volumeOf, volumeRange } from "../kitchen/volume.ts";
import { Frame } from "./Frame.tsx";
import { SaveAdjusted, UndoAdjusted } from "./SaveAdjusted.tsx";
import styles from "./TeaSettings.module.css";
import { milliliters, type Milliliters } from "../kitchen/units.ts";

/** What's rarely changed about a tea. */
export function TeaSettings(props: { readonly top: ParentProps["children"]; readonly onDone: () => void }) {
  const { hotWater } = useTea();
  const { teas, preferences } = useKitchen();
  const unit = () => preferences.now.volumeUnit;
  const tea = () => hotWater.tea.now;
  const shown = (ml: Milliliters | undefined) => ml && volumeOf(ml, unit()).value;
  function remove(): void {
    const { id } = tea();
    teas.change((now) => ({ ...now, all: now.all.filter((each) => each.id !== id) }));
    props.onDone();
  }
  return (
    <Frame
      top={props.top}
      next={
        <MainButton isQuiet onPress={() => props.onDone()}>
          Done
        </MainButton>
      }
      before={<UndoAdjusted of={hotWater.tea} />}
      skip={<SaveAdjusted tone="water" of={hotWater.tea} to={tea().name} />}
    >
      <div class={styles.settings}>
        <Dial
          label="Flow"
          size={206}
          value={tea().flow}
          unit="ml/s"
          range={WATER_FLOWS}
          {...hotWater.tea.about("flow")}
          onChange={(flow) => hotWater.tea.turn({ flow })}
        />
        <div class={styles.leaf}>
          <div class={styles.kind}>
            <Segments
              label="Leaf"
              choices={LEAVES.map((value) => ({ value, name: LEAF_NAMES[value] }))}
              chosen={tea().leaf}
              onChoose={(leaf) => hotWater.tea.turn({ leaf })}
            />
            <Show when={hotWater.tea.about("leaf").isUnsaved}>
              <UnsavedDot />
            </Show>
          </div>
          <div class={styles.amount}>
            <Either>
              <Match when={tea().leaf === "bag"}>
                <span>One bag makes up to</span>
                <Stepper
                  label="One bag makes up to"
                  value={volumeOf(tea().bagMakes, unit()).value}
                  unit={unit()}
                  range={volumeRange(milliliters(150), milliliters(700), unit())}
                  showsValue
                  was={shown(hotWater.tea.about("bagMakes").was)}
                  isUnsaved={hotWater.tea.about("bagMakes").isUnsaved}
                  onChange={(value) => hotWater.tea.turn({ bagMakes: toMl(value, unit()) })}
                />
              </Match>
              <Match when={tea().leaf !== "none"}>
                <span>For every 100ml</span>
                <Stepper
                  label="For every 100ml"
                  value={tea().grams}
                  unit="g"
                  range={LEAF_GRAMS}
                  showsValue
                  {...hotWater.tea.about("grams")}
                  onChange={(grams) => hotWater.tea.turn({ grams })}
                />
              </Match>
            </Either>
          </div>
          <Switch
            label={`Leave room for milk (${unit() === "oz" ? "1oz" : "30ml"})`}
            isOn={hotWater.hasRoomForMilk}
            onChange={(leaves) => hotWater.leaveRoom(leaves)}
          />
          <Show when={tea().isOwn}>
            <Pill onPress={remove}>Remove {tea().name}</Pill>
          </Show>
        </div>
      </div>
    </Frame>
  );
}
