import { Match, Show, Switch } from "solid-js";
import type { Sky } from "../weather.ts";
import styles from "./SkyPicture.module.css";

/** What the sky looks like, drawn to stand on a line. */
export function SkyPicture(props: { readonly sky: Sky; readonly isNight?: boolean }) {
  const hasLight = () => props.sky === "clear" || props.sky === "partly";
  /** What falls needs room below the cloud. */
  const cloud = () =>
    hasLight() ? "M30 54h58M12 71h58" : props.sky === "cloudy" ? "M30 44h58M12 61h58M34 78h44" : "M20 26h58M2 43h58";
  return (
    <svg class={styles.sky} viewBox="0 0 96 96" aria-hidden="true">
      <Show when={hasLight()}>
        <Show when={props.isNight} fallback={<circle class={styles.sun} cx="34" cy="44" r="32" />}>
          <path class={styles.moon} d="M44 14A30 30 0 1 0 62 55A24 24 0 0 1 44 14Z" />
        </Show>
      </Show>
      <Show when={props.sky !== "clear"}>
        <path class={styles.cloud} d={cloud()} />
      </Show>
      <Switch>
        <Match when={props.sky === "rain"}>
          <path class={styles.rain} d="M26 62l-5 15M50 62l-5 15M74 62l-5 15" />
        </Match>
        <Match when={props.sky === "snow"}>
          <path class={styles.snow} d="M22 64v.01M46 64v.01M70 64v.01M34 80v.01M58 80v.01" />
        </Match>
        <Match when={props.sky === "storm"}>
          <path class={styles.lightning} d="M46 56L34 72H50L40 88" />
        </Match>
      </Switch>
    </svg>
  );
}
