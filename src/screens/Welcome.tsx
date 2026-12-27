import { createSignal, Show, type ParentProps } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Icon, type IconName } from "../components/Icon.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Pill } from "../components/Pill.tsx";
import { useStation } from "../station/context.ts";
import { toned } from "../theme/tone.ts";
import styles from "./Welcome.module.css";

/** What Ritual needs, the first time on a tablet. */
export function Welcome(props: { readonly onDone: () => void }) {
  const station = useStation();
  const scale = () =>
    station.devices.find((device) => device.type === "scale" && device.isShotScale && device.state === "connected");
  /** Narrowed to the kind that has a way out. */
  const wrongMode = () => (station.connection.type === "wrongMode" ? station.connection : undefined);
  const tracking = createCommand(async () => (await wrongMode()?.switchToTracking()) ?? { type: "done" });
  /** Only what's wanted. Decaid hears of it with the button at the bottom. */
  const [isWatching, setIsWatching] = createSignal(true);
  const finish = createCommand(async () => {
    if (station.safety.isOn !== isWatching()) {
      const result = await station.safety.turn(isWatching());
      if (result.type !== "done") return result;
    }
    props.onDone();
    return { type: "done" };
  });
  return (
    <main class={styles.welcome} style={toned("home")}>
      <header>
        <h1>Welcome to Ritual</h1>
        <p>Three things before your first coffee.</p>
      </header>
      <div class={styles.rows}>
        <Need icon="scale" name="A scale" why="Ritual weighs your beans, and stops each shot by weight.">
          <Show when={scale()} fallback={<span class={styles.missing}>Not connected</span>}>
            {(found) => <span class={styles.good}>{found().name}</span>}
          </Show>
        </Need>
        <Need
          icon="screen"
          name="Tracking mode"
          why={tracking.problem() ?? "Keeps Ritual on screen during a shot, and lets Decaid save it."}
        >
          <Show when={wrongMode()} fallback={<span class={styles.good}>On</span>}>
            <Pill isMain isDisabled={tracking.isBusy()} onPress={tracking.run}>
              Turn on
            </Pill>
          </Show>
        </Need>
        <Need
          icon="stop"
          name="Stop a shot that nothing is weighing"
          why={
            isWatching()
              ? "If the scale is lost, the shot stops instead of running on."
              : "If the scale is lost, the shot runs on until you stop it."
          }
        >
          <button
            type="button"
            class={styles.toggle}
            role="switch"
            aria-label="Stop a shot that nothing is weighing"
            aria-checked={isWatching() ? "true" : "false"}
            onClick={() => setIsWatching((is) => !is)}
          />
        </Need>
      </div>
      <p class={styles.later}>
        <Icon name="steam" size={24} />
        <span>
          <b>For later:</b> steam times start as estimates. The Milk step offers to measure them.
        </span>
      </p>
      <p class={styles.note}>The last two are settings of Decaid, so they count for every skin.</p>
      <Show when={finish.problem()}>
        {(problem) => (
          <p role="alert" class={styles.problem}>
            {problem()}
          </p>
        )}
      </Show>
      <Show when={!wrongMode()} fallback={<p class={styles.first}>Turn on tracking mode first</p>}>
        <MainButton onPress={finish.run}>{scale() ? "Make a coffee" : "Continue without a scale"}</MainButton>
      </Show>
    </main>
  );
}

function Need(props: ParentProps<{ readonly icon: IconName; readonly name: string; readonly why: string }>) {
  return (
    <section class={styles.need} aria-label={props.name}>
      <span class={styles.icon}>
        <Icon name={props.icon} size={30} />
      </span>
      <div>
        <h2>{props.name}</h2>
        <p>{props.why}</p>
      </div>
      {props.children}
    </section>
  );
}
