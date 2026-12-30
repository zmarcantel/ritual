import { createSignal, For, Show } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { useShelf } from "../drink/shelf.ts";
import { WITHOUT_GRINDER, type GrindKey } from "../kitchen/shelf-notes.ts";
import type { SavedShot, ShotId } from "../station/history.ts";
import styles from "./ShotList.module.css";
import { useUnits, type Kind } from "../components/units.ts";
import { exactDaysAgo, secondsOf, tasteName } from "./words.ts";

const HOW_MANY = 5;

/** The last shots of a coffee. What was changed since the one before is bold, so a dial-in can be read from the bottom up. */
export function ShotList(props: { readonly shots: readonly SavedShot[] }) {
  const shelf = useShelf();
  const units = useUnits();
  const amount = (kind: Kind, value: number | undefined) => (value === undefined ? "–" : units.written(kind, value));
  /** The one whose note is shown in full. */
  const [open, setOpen] = createSignal<ShotId>();
  const rows = () => props.shots.slice(0, HOW_MANY).map((shot, index) => ({ shot, before: props.shots[index + 1] }));
  return (
    <Show when={props.shots.length > 0} fallback={<p class={styles.none}>No shots with this coffee yet.</p>}>
      <table class={styles.shots}>
        <thead>
          <tr>
            <th aria-label="When" />
            <th>Grind</th>
            <th>Dose</th>
            <th>Temp</th>
            <th>Out</th>
            <th>Time</th>
            <th aria-label="Rating" />
            <th aria-label="Notes" />
          </tr>
        </thead>
        <tbody>
          <For each={rows()} keyed={({ shot }) => shot.id}>
            {(row) => {
              const shot = () => row().shot;
              const isChanged = (field: "grind" | "dose" | "temperature") => {
                const { before } = row();
                // A number on another grinder says nothing about this one.
                if (field === "grind" && before?.grinder?.burrs !== shot().grinder?.burrs) return false;
                return before !== undefined && before.recipe[field] !== shot().recipe[field];
              };
              return (
                <tr>
                  <td>{capital(exactDaysAgo(shot().madeAt, Date.now()))}</td>
                  <td data-changed={isChanged("grind")}>{shot().recipe.grind ?? "–"}</td>
                  <td data-changed={isChanged("dose")}>{amount("weight", shot().recipe.dose)}</td>
                  <td data-changed={isChanged("temperature")}>{amount("temperature", shot().recipe.temperature)}</td>
                  <td class={styles.result}>{amount("weight", shot().weight)}</td>
                  <td class={styles.result}>{shot().seconds === undefined ? "–" : secondsOf(shot().seconds ?? 0)}</td>
                  <td>
                    <Show when={shot().rating.stars}>
                      {(stars) => (
                        <span class={styles.stars} data-stars={stars()} aria-label={`${stars()} stars`}>
                          {stars()}
                          <Icon name="star" size={16} isFilled />
                        </span>
                      )}
                    </Show>
                  </td>
                  <td class={styles.said}>
                    <Show when={saidAbout(shot(), shelf.grindKey)}>
                      {(words) => (
                        <button
                          type="button"
                          aria-expanded={open() === shot().id ? "true" : "false"}
                          onClick={() => setOpen((now) => (now === shot().id ? undefined : shot().id))}
                        >
                          {words()}
                        </button>
                      )}
                    </Show>
                  </td>
                </tr>
              );
            }}
          </For>
        </tbody>
      </table>
    </Show>
  );
}

const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1);

/** The grinder if it isn't the one in use, the tastes, and then the note in quotes. */
function saidAbout({ rating, grinder }: SavedShot, grindKey: GrindKey): string {
  const isOther = grinder?.burrs !== undefined && grindKey !== WITHOUT_GRINDER && grinder.burrs !== grindKey;
  const tastes = rating.tastes.map(tasteName).join(", ");
  const note = rating.notes === "" ? "" : `“${rating.notes}”`;
  return [isOther ? grinder.name : "", tastes, note].filter((part) => part !== "").join(". ");
}
