import { createSignal, For, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TextField } from "../components/TextField.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { WeatherPlace } from "../kitchen/screensaver.ts";
import { useWeather, type FoundPlace } from "../shell/weather.ts";
import styles from "./WeatherPlaceSheet.module.css";

/** `unreachable` is without an answer, and not without a place. */
type Found = readonly FoundPlace[] | "searching" | "unreachable";

/** Many places have the same name, so somebody chooses from what's found. Nothing is sent before they search. */
export function WeatherPlaceSheet(props: { readonly onClose: () => void }) {
  const { screensaver } = useKitchen();
  const weather = useWeather();
  const [typed, setTyped] = createSignal("");
  const [found, setFound] = createSignal<Found>();
  const places = () => {
    const now = found();
    return typeof now === "object" ? now : [];
  };
  async function search() {
    setFound("searching");
    setFound((await weather.find(typed().trim())) ?? "unreachable");
  }
  const news = () => {
    const now = found();
    if (now === "searching") return "Searching…";
    if (now === "unreachable") return "No answer. Is the tablet on the internet?";
    return now?.length === 0 ? "Nothing found. Try only the name of the city." : "";
  };
  function choose({ name, latitude, longitude }: WeatherPlace) {
    screensaver.change((now) => ({ ...now, weatherPlace: { name, latitude, longitude } }));
    props.onClose();
  }
  return (
    <Sheet title="Weather for" onClose={() => props.onClose()}>
      <form
        class={styles.search}
        onSubmit={(event) => {
          event.preventDefault();
          if (typed().trim()) void search();
        }}
      >
        <TextField label="City" value={typed()} onInput={setTyped} />
        <Pill isDisabled={typed().trim() === "" || found() === "searching"} onPress={() => void search()}>
          Search
        </Pill>
      </form>
      <div class={styles.places}>
        <For each={places()}>
          {(place) => (
            <button type="button" onClick={() => choose(place)}>
              <b>{place.name}</b>
              <small>{place.where}</small>
            </button>
          )}
        </For>
      </div>
      <Show when={news()}>{(text) => <p role="status">{text()}</p>}</Show>
    </Sheet>
  );
}
