import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { large, writtenLarge, type LargeNumber } from "../components/large.ts";
import { Part } from "../components/Part.tsx";
import { Segments } from "../components/Segments.tsx";
import { inVolume, useUnits } from "../components/units.ts";
import { useCleaning } from "../drink/cleaning.ts";
import {
  periodsOf,
  pumpRan,
  shotsIn,
  shotsSince,
  steamRan,
  totalsOf,
  wornBurrs,
  type Period,
  type Ran,
  type Ranked,
  type Worn,
} from "../kitchen/totals.ts";
import { useStation } from "../station/context.ts";
import { burrsText } from "../station/grinder.ts";
import { withNamesNow } from "../drink/naming.ts";
import { useShelf } from "../drink/shelf.ts";
import type { CountedShot } from "../station/saved-shot.ts";
import styles from "./Totals.module.css";
import { capital, dayOf, exactDaysAgo, grinderName } from "./words.ts";

const PAGES = [
  { value: "drinks", name: "Drinks" },
  { value: "maintenance", name: "Maintenance" },
] as const;
type Page = (typeof PAGES)[number]["value"];

const SHOWN_COFFEES = 6;
/** Of any milk, so it's counted in ml. */
const MILK = inVolume({ density: 1 });

const counted = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
const nameOf = (period: Period) =>
  period === "lately" ? "30 days" : period === "all" ? "All time" : (String(period) as `${number}`);

/** What all the shots add up to: for fun, and to know when something at the machine needs care. */
export function Totals() {
  const station = useStation();
  const [page, setPage] = createSignal<Page>("drinks");
  const [period, setPeriod] = createSignal<Period>("all");
  onSettled(() => void station.history.askAll());
  const shelf = useShelf();
  const shots = createMemo(() => station.history.all && withNamesNow(station.history.all, shelf.naming));
  const periods = createMemo(() => periodsOf(shots() ?? []));
  return (
    <>
      <div class={styles.choices}>
        <Segments label="Totals of" choices={PAGES} chosen={page()} onChoose={setPage} />
        <Show when={page() === "drinks" && shots()?.length}>
          <Segments
            label="Time"
            choices={periods().map((each) => ({ value: nameOf(each), name: nameOf(each) }))}
            chosen={nameOf(period())}
            onChoose={(name) => setPeriod(periods().find((each) => nameOf(each) === name) ?? "all")}
          />
        </Show>
      </div>
      <Show when={shots()} fallback={<p class={styles.quiet}>Counting the shots…</p>}>
        {(all) => (
          <Show when={page() === "drinks"} fallback={<Maintenance shots={all()} />}>
            <Drinks shots={shotsIn(all(), period(), Date.now())} />
          </Show>
        )}
      </Show>
    </>
  );
}

function Drinks(props: { readonly shots: readonly CountedShot[] }) {
  const units = useUnits();
  const totals = createMemo(() => totalsOf(props.shots));
  const inDrinks = (drinks: number) => `in ${counted(drinks, "drink")}`;
  return (
    <Show when={totals().shots > 0} fallback={<p class={styles.quiet}>No shots yet</p>}>
      <Part title="Espresso">
        <div class={styles.numbers}>
          <Total
            name="Shots"
            is={{ number: totals().shots.toLocaleString("en-US"), unit: "" }}
            note={`on ${counted(totals().days, "day")}`}
          />
          <Total name="Coffee ground" is={large(units, "heap", totals().ground)} />
          <Total name="In the cup" is={large(units, "heap", totals().inCups)} />
          <Total
            name="Coffees"
            is={{ number: String(totals().coffees.length), unit: "" }}
            note={totals().roasters > 0 ? `from ${counted(totals().roasters, "roaster")}` : ""}
          />
        </div>
      </Part>
      <Show when={totals().noted > 0}>
        <Part title="Drinks" detail={`Noted with ${totals().noted} of ${counted(totals().shots, "shot")}`}>
          <Bars of={totals().drinks} />
        </Part>
      </Show>
      <Show when={totals().milk.drinks + totals().hotWater.drinks > 0}>
        <Part title="Milk and water">
          <div class={styles.numbers}>
            <Show when={totals().milk.drinks > 0}>
              <Total
                name="Milk steamed"
                is={large(units, MILK, totals().milk.ml)}
                note={inDrinks(totals().milk.drinks)}
              />
            </Show>
            <Show when={totals().leftOver.drinks > 0}>
              <Total
                name="Milk left over"
                is={large(units, MILK, totals().leftOver.ml)}
                note={`from ${counted(totals().leftOver.drinks, "pitcher")}`}
              />
            </Show>
            <Show when={totals().hotWater.drinks > 0}>
              <Total
                name="Hot water"
                is={large(units, "water", totals().hotWater.ml)}
                note={inDrinks(totals().hotWater.drinks)}
              />
            </Show>
          </div>
        </Part>
      </Show>
      <Show when={totals().coffees.length > 0}>
        <Part title="Most brewed">
          <Bars of={totals().coffees.slice(0, SHOWN_COFFEES)} />
        </Part>
      </Show>
    </Show>
  );
}

function Maintenance(props: { readonly shots: readonly CountedShot[] }) {
  const station = useStation();
  const cleaning = useCleaning();
  const units = useUnits();
  onSettled(() => void station.profiles.ask());
  const worn = createMemo(() => wornBurrs(props.shots, station.grinder.records));
  const nameOfWorn = ({ grinder, burrs }: Worn) => {
    const record = station.grinder.records.find((each) => each.burrs.some(({ id }) => id === burrs));
    return record ? grinderName(record) : (grinder ?? "Grinder not noted");
  };
  const burrsOfWorn = ({ burrs }: Worn) => {
    const set = station.grinder.records.flatMap((each) => each.burrs).find(({ id }) => id === burrs);
    return set ? burrsText(set) : "";
  };
  const now = Date.now();
  return (
    <>
      <Show when={cleaning.jobs?.length}>
        <Part title="Cleaning">
          <For each={cleaning.jobs}>
            {(job) => (
              <Line
                name={job.name}
                is={job.countedFrom === undefined ? "Not yet" : capital(exactDaysAgo(job.countedFrom!, now))}
                note={
                  job.countedFrom === undefined
                    ? ""
                    : `${counted(shotsSince(props.shots, job.countedFrom!), "shot")} since`
                }
              />
            )}
          </For>
        </Part>
      </Show>
      <Show when={worn().length > 0}>
        <Part title="Ground with">
          <For each={worn()}>
            {(each) => (
              <Line
                name={nameOfWorn(each)}
                more={burrsOfWorn(each)}
                is={writtenLarge(units, "heap", each.ground)}
                note={`${counted(each.shots, "shot")} since ${dayOf(each.since, now)}`}
              />
            )}
          </For>
        </Part>
      </Show>
      <Show when={pumpRan(props.shots).times + steamRan(props.shots).times > 0}>
        <Part title="Running">
          <div class={styles.numbers}>
            <RanFor name="Espresso" ran={pumpRan(props.shots)} of="shot" />
            <RanFor name="Steam" ran={steamRan(props.shots)} of="drink" />
          </div>
        </Part>
      </Show>
    </>
  );
}

function RanFor(props: { readonly name: string; readonly ran: Ran; readonly of: string }) {
  return (
    <Show when={props.ran.times > 0}>
      <Total name={props.name} is={timeOf(props.ran.seconds)} note={`in ${counted(props.ran.times, props.of)}`} />
    </Show>
  );
}
function timeOf(seconds: number): LargeNumber {
  if (seconds < 60) return { number: String(Math.round(seconds)), unit: "s" };
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? { number: String(minutes), unit: "min" } : { number: (seconds / 3600).toFixed(1), unit: "h" };
}

function Total(props: { readonly name: string; readonly is: LargeNumber; readonly note?: string }) {
  return (
    <div class={styles.total}>
      <small>{props.name}</small>
      <b>
        {props.is.number}
        <span>{props.is.unit}</span>
      </b>
      <small>{props.note}</small>
    </div>
  );
}

/** Longer for more. The number is there too, so the bar itself says nothing to a screen reader. */
function Bars(props: { readonly of: readonly Ranked[] }) {
  const most = () => Math.max(...props.of.map(({ count }) => count));
  return (
    <ul class={styles.bars}>
      <For each={props.of}>
        {(each) => (
          <li>
            <span class={styles.name}>
              {each.name} <small>{each.more}</small>
            </span>
            <span class={styles.bar} style={{ "--share": each.count / most() }} aria-hidden="true" />
            <b>{each.count}</b>
          </li>
        )}
      </For>
    </ul>
  );
}

function Line(props: { readonly name: string; readonly more?: string; readonly is: string; readonly note: string }) {
  return (
    <div class={styles.line}>
      <span>
        {props.name} <small>{props.more}</small>
      </span>
      <span>
        <b>{props.is}</b> <small>{props.note}</small>
      </span>
    </div>
  );
}
