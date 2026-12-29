import { Segments } from "../components/Segments.tsx";
import { createMemo, For, Show } from "solid-js";
import { Part } from "../components/Part.tsx";
import { settledNumber, written } from "../components/quantity.ts";
import { Stepper } from "../components/Stepper.tsx";
import { useCleaning } from "../drink/cleaning.ts";
import { createDraft } from "../drink/draft.ts";
import { useTea } from "../drink/hot-water.ts";
import { useShelf } from "../drink/shelf.ts";
import { useTank } from "../drink/tank.ts";
import { aboutDrink, allDrinks, type DrinkKind } from "../kitchen/drinks.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { chosenMilk } from "../kitchen/milks.ts";
import { milliliters } from "../kitchen/units.ts";
import { writtenVolume } from "../kitchen/volume.ts";
import { BLOCK_LEVELS, WARN_LEVELS, waterFor } from "../kitchen/water.ts";
import { useStation } from "../station/context.ts";
import { secondsOf } from "./words.ts";
import styles from "./WaterSettings.module.css";
import { Option } from "./Settings.tsx";

export function WaterSettings() {
  const { preferences } = useKitchen();
  return (
    <>
      <Levels />
      <Option name="Sizes in" about="Mugs, water, and the lines on a pitcher">
        <Segments
          label="Sizes in"
          choices={[
            { value: "oz", name: "oz" },
            { value: "ml", name: "ml" },
          ]}
          chosen={preferences.now.volumeUnit}
          onChoose={(volumeUnit) => preferences.change((now) => ({ ...now, volumeUnit }))}
        />
      </Option>
      <Estimates />
    </>
  );
}

function Levels() {
  const station = useStation();
  const { water } = useKitchen();
  const tank = useTank();
  const block = createDraft<{ level: number }>(
    async ({ level }) =>
      (level === undefined ? undefined : await station.machine?.refillAt(level)) ?? { type: "unreachable" },
  );
  const blockAt = () => block.shown.level ?? tank.blockAt;
  const warnAt = () => Math.max(tank.warnAt, blockAt() ?? 0);
  return (
    <>
      <Option name="Warn at" about="The water turns yellow. You can still make drinks.">
        <Stepper
          label="Warn at"
          value={warnAt()}
          unit="mm"
          range={{ ...WARN_LEVELS, min: blockAt() ?? WARN_LEVELS.min }}
          showsValue
          onChange={(level) => water.change((now) => ({ ...now, warnAt: level }))}
        />
      </Option>
      {/* The machine has this one, so there's nothing to show before it has answered. */}
      <Show when={blockAt()} fallback={<Option name="Block at" about="Waiting for the machine" />}>
        {(level) => (
          <Option
            name="Block at"
            about={block.problem ?? "No drinks below this, so the pump never runs dry. For every skin."}
          >
            <Stepper
              label="Block at"
              value={level()}
              unit="mm"
              range={BLOCK_LEVELS}
              showsValue
              onChange={(next) => block.change({ level: next })}
            />
          </Option>
        )}
      </Show>
    </>
  );
}

interface Row {
  readonly name: string;
  /** What it was worked out for. */
  readonly of: string;
  readonly mm: number | undefined;
}

/** Everything that takes water, to help with choosing the two levels. */
function Estimates() {
  const station = useStation();
  const kitchen = useKitchen();
  const tank = useTank();
  const shelf = useShelf();
  const { hotWater } = useTea();
  const cleaning = useCleaning();
  const unit = () => kitchen.preferences.now.volumeUnit;
  const gramsOf = (value: number) => written({ value, unit: "g" });
  function ofDrink(kind: DrinkKind): Row {
    const { dose, targetYield, milk, added, mm } = tank.ofDrink(kind);
    const parts = [
      dose !== undefined && `${gramsOf(dose)} in`,
      targetYield !== undefined && `${gramsOf(targetYield)} out`,
      milk && `${gramsOf(milk.grams)} milk`,
      milk && secondsOf(milk.seconds),
      added !== undefined && `${writtenVolume(milliliters(added), unit())} water`,
    ];
    return { name: aboutDrink(kitchen.drinks.now, kind).name, of: parts.filter(Boolean).join(", "), mm };
  }
  const rows = createMemo((): readonly Row[] => {
    const use = kitchen.waterUse.now;
    const flush = station.machine?.settings?.flush;
    return [
      ...allDrinks(kitchen.drinks.now).map(ofDrink),
      {
        name: "Hot Water",
        of: `Each ${writtenVolume(hotWater.full, unit())}`,
        mm: waterFor(use.hotWater, hotWater.full),
      },
      {
        name: "Flush",
        of: flush ? `${secondsOf(flush.seconds)} at ${written({ value: flush.flow, unit: "ml/s" })}` : "",
        mm: waterFor(use.flush, 1),
      },
      ...(cleaning.jobs ?? []).map(({ name, title }) => ({
        name,
        of: "A cleaning",
        mm: waterFor(use.cleanings[title], 1),
      })),
    ];
  });
  const madeWith = () => {
    const names = [shelf.chosen?.name, `${chosenMilk(kitchen.milks.now).name} Milk`].filter(Boolean);
    return `From what you've made, with ${names.join(" and ")} as they're set now`;
  };
  return (
    <div class={styles.estimates}>
      <Part title="What drinks take, estimated">
        <p class={styles.about}>{madeWith()}</p>
        <ul class={styles.rows}>
          <For each={rows()} keyed={({ name }) => name}>
            {(row) => (
              <li>
                <span>
                  <b>{row().name}</b>
                  <small>{row().of}</small>
                </span>
                <Show when={row().mm} fallback={<small class={styles.takes}>Not measured yet</small>}>
                  {(mm) => <span class={styles.takes}>about {settledNumber(mm())}mm</span>}
                </Show>
              </li>
            )}
          </For>
        </ul>
      </Part>
    </div>
  );
}
