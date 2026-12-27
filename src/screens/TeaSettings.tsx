import { createMemo, Match, Show, Switch as Either, type ParentProps } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { useTea } from "../drink/hot-water.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { chosenTea, LEAF_GRAMS, LEAF_NAMES, LEAVES, WATER_FLOWS, type Tea } from "../kitchen/teas.ts";
import { toMl, volumeOf, volumeRange } from "../kitchen/volume.ts";
import { Frame } from "./Frame.tsx";
import styles from "./TeaSettings.module.css";
import { milliliters } from "../kitchen/units.ts";

/** What's rarely changed about a tea. */
export function TeaSettings(props: { readonly top: ParentProps["children"]; readonly onDone: () => void }) {
  const { hotWater } = useTea();
  const { teas, preferences } = useKitchen();
  const unit = () => preferences.now.volumeUnit;
  const tea = createMemo(() => chosenTea(teas.now));
  const change = (part: Partial<Tea>) => {
    const { id } = tea();
    teas.change((now) => ({ ...now, all: now.all.map((each) => (each.id === id ? { ...each, ...part } : each)) }));
  };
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
    >
      <div class={styles.settings}>
        <Dial
          label="Flow"
          size={206}
          value={tea().flow}
          unit="ml/s"
          range={WATER_FLOWS}
          onChange={(flow) => change({ flow })}
        />
        <div class={styles.leaf}>
          <Segments
            label="Leaf"
            choices={LEAVES.map((value) => ({ value, name: LEAF_NAMES[value] }))}
            chosen={tea().leaf}
            onChoose={(leaf) => change({ leaf })}
          />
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
                  onChange={(value) => change({ bagMakes: toMl(value, unit()) })}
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
                  onChange={(grams) => change({ grams })}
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
