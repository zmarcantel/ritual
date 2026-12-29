import { createSignal, Match, Show, Switch } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { liveNumber } from "../components/quantity.ts";
import { useDrink } from "../drink/drink.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { WATER_IN_DRINK, type AddedWater } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { WATER_FLOWS, WATER_TEMPERATURES } from "../kitchen/teas.ts";
import { toMl, volumeOf, volumeRange, writtenVolume } from "../kitchen/volume.ts";
import { Dials } from "./Dials.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { Running } from "./Running.tsx";
import styles from "./WaterPage.module.css";
import { WhatsNext } from "./WhatsNext.tsx";
import { milliliters } from "../kitchen/units.ts";

/** The Water step of an americano. */
export function WaterPage() {
  const drink = useDrink();
  const unsaved = useUnsaved();
  const { preferences } = useKitchen();
  const [isInSettings, setIsInSettings] = createSignal(false);
  const unit = () => preferences.now.volumeUnit;
  const water = () => drink.turned.settings.water;
  const change = (water: Partial<AddedWater>) => drink.turned.turnDrink({ water });
  const live = () => {
    const { value } = volumeOf(milliliters(drink.added), unit());
    return unit() === "oz" ? liveNumber(value) : String(value);
  };
  const Amount = (props: { readonly size: number }) => (
    <Dial
      label="Amount"
      size={props.size}
      value={volumeOf(water().amount, unit()).value}
      unit={unit()}
      range={volumeRange(WATER_IN_DRINK.min, WATER_IN_DRINK.max, unit())}
      {...unsaved.about("waterAmount", (amount) => volumeOf(milliliters(amount), unit()).value)}
      onChange={(value) => change({ amount: toMl(value, unit()) })}
    />
  );
  return (
    <Switch
      fallback={
        <Frame
          tone="water"
          top={<DrinkSteps />}
          next={<WhatsNext what="hotWater" />}
          skip={<Pill onPress={() => drink.finish()}>{drink.added > 0 ? "That's enough" : "Skip Water"}</Pill>}
        >
          <div class={styles.water}>
            <Amount size={220} />
            <div class={styles.about}>
              <Show when={drink.added > 0}>
                <h1>{writtenVolume(milliliters(Math.max(0, water().amount - drink.added)), unit())} to go</h1>
              </Show>
              <p>
                At {water().temperature}°, {water().flow}ml/s
              </p>
              <Pill onPress={() => setIsInSettings(true)}>All settings</Pill>
            </div>
          </div>
        </Frame>
      }
    >
      <Match when={drink.run}>
        <Running
          tone="water"
          top={<DrinkSteps />}
          number={live()}
          unit={unit()}
          below={`of ${writtenVolume(water().amount, unit())}`}
          part={drink.added / water().amount}
          facts={[
            { label: "Water", value: water().temperature, unit: "°" },
            { label: "Flow", value: water().flow, unit: "ml/s" },
          ]}
        />
      </Match>
      <Match when={isInSettings()}>
        <Frame
          tone="water"
          top={<DrinkSteps />}
          next={
            <MainButton isQuiet onPress={() => setIsInSettings(false)}>
              Done
            </MainButton>
          }
        >
          <Dials>
            <Amount size={206} />
            <Dial
              label="Temperature"
              size={206}
              value={water().temperature}
              unit="°"
              range={WATER_TEMPERATURES}
              {...unsaved.about("waterTemperature")}
              onChange={(temperature) => change({ temperature })}
            />
            <Dial
              label="Flow"
              size={206}
              value={water().flow}
              unit="ml/s"
              range={WATER_FLOWS}
              {...unsaved.about("waterFlow")}
              onChange={(flow) => change({ flow })}
            />
          </Dials>
        </Frame>
      </Match>
    </Switch>
  );
}
