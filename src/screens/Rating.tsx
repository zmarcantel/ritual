import { createSignal, For, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Stars } from "../components/Stars.tsx";
import { Strip } from "../components/Strip.tsx";
import { TextField } from "../components/TextField.tsx";
import { useUnits } from "../components/units.ts";
import { useTasting } from "../drink/tasting.ts";
import { TASTES, type Rating as Said, type Taste } from "../station/history.ts";
import styles from "./Rating.module.css";
import { resultOf, tasteName, whatMayHelp } from "./words.ts";

/** How this drink's shot was. Each tap is kept at once, so there's nothing to save. */
export function Rating(props: { readonly rating: Said }) {
  const tasting = useTasting();
  // What's typed is ahead of what's kept.
  const [notes, setNotes] = createSignal(() => props.rating.notes);
  const toggle = (taste: Taste) => {
    const { tastes } = props.rating;
    tasting.rate({ tastes: TASTES.filter((each) => (each === taste) !== tastes.includes(each)) });
  };
  return (
    <section class={styles.rating} aria-label="How was it?">
      <h2>How was it?</h2>
      <Stars stars={props.rating.stars} onRate={(stars) => tasting.rate({ stars })} />
      <div class={styles.tastes} role="group" aria-label="Tastes">
        <For each={TASTES}>
          {(taste) => (
            <button
              type="button"
              aria-pressed={props.rating.tastes.includes(taste) ? "true" : "false"}
              onClick={() => toggle(taste)}
            >
              {tasteName(taste)}
            </button>
          )}
        </For>
      </div>
      <TextField
        label="Notes"
        isLabelHidden
        value={notes()}
        onInput={(text) => {
          setNotes(text);
          tasting.rate({ notes: text });
        }}
      />
      <div class={styles.after} role="status">
        {whatMayHelp(props.rating.tastes)}
      </div>
    </section>
  );
}

/** Asks once more about a drink that wasn't rated. */
export function RateLast(props: { readonly canWait: boolean }) {
  const units = useUnits();
  const tasting = useTasting();
  return (
    <Show when={tasting.unrated}>
      {(unrated) => (
        <Strip
          onClose={() => tasting.dismiss()}
          actions={
            <>
              <Stars stars={undefined} onRate={(stars) => tasting.rateLast({ stars })} />
              <Show when={props.canWait}>
                <Pill onPress={() => tasting.askLater()}>Later</Pill>
              </Show>
            </>
          }
        >
          Rate the last {unrated().name}?{" "}
          <small class={styles.which}>
            {[unrated().coffee, resultOf(units, unrated().shot)].filter((part) => part !== undefined).join(", ")}
          </small>
        </Strip>
      )}
    </Show>
  );
}
