import { createSignal, Match, Show, Switch } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { useDrink } from "../drink/drink.ts";
import { useUnsaved } from "../drink/unsaved.ts";
import { WATER_IN_DRINK, type AddedWater } from "../kitchen/drinks.ts";
import { WATER_FLOWS, WATER_TEMPERATURES } from "../kitchen/teas.ts";
import { useUnits } from "../components/units.ts";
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
  const [isInSettings, setIsInSettings] = createSignal(false);
  const units = useUnits();
  const water = () => drink.turned.settings.water;
  const change = (water: Partial<AddedWater>) => drink.turned.turnDrink({ water });
  const Amount = (props: { readonly size: number }) => (
    <Dial
      label="Amount"
      size={props.size}
      value={water().amount}
      kind="water"
      range={WATER_IN_DRINK}
      {...unsaved.about("waterAmount")}
      onChange={(value) => change({ amount: milliliters(value) })}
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
                <h1>{units.written("water", Math.max(0, water().amount - drink.added))} to go</h1>
              </Show>
              <p>
                At {units.written("temperature", water().temperature)}, {units.written("ml/s", water().flow)}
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
          number={units.live("water", drink.added)}
          kind="water"
          below={`of ${units.written("water", water().amount)}`}
          part={drink.added / water().amount}
          facts={[
            { label: "Water", value: water().temperature, kind: "temperature" },
            { label: "Flow", value: water().flow, kind: "ml/s" },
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
              kind="temperature"
              range={WATER_TEMPERATURES}
              {...unsaved.about("waterTemperature")}
              onChange={(temperature) => change({ temperature })}
            />
            <Dial
              label="Flow"
              size={206}
              value={water().flow}
              kind="ml/s"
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
